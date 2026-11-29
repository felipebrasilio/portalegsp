"""
Coletor Real da Câmara Municipal de Embu-Guaçu/SP via API Oficial SAPL (Interlegis).
Coleta:
  1. Parlamentares, Legislaturas (últimos 8+ anos: 2017-2028), Mandatos e Filiações -> `council_mandates`
  2. Leis e Normas Jurídicas Aprovadas (2024-2026) com link do PDF integral -> `municipal_laws`
  3. Projetos de Lei, Requerimentos, Indicações e Matérias Legislativas (2025-2026) -> `legislative_matters`
"""

from __future__ import annotations

import json
import sqlite3
import ssl
import urllib.request
from typing import Any

from collectors.http_client import RateLimiter, save_raw_cache
from config import SAPL_CAMARA_API_BASE
from provenance_audit import (
    ensure_source_and_parse,
    now_utc_iso,
    register_audit_manifest,
    sha256_bytes,
)


def _sapl_ctx() -> ssl.SSLContext:
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    return ctx


def _fetch_sapl_all(
    endpoint: str,
    limiter: RateLimiter,
    *,
    max_pages: int = 20,
    cache_prefix: str | None = None,
) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    ctx = _sapl_ctx()
    url: str | None = endpoint
    page = 1

    while url and page <= max_pages:
        limiter.wait()
        # Garante HTTPS caso a paginação do Django DRF retorne http://
        if url.startswith("http://"):
            url = "https://" + url[len("http://") :]
        req = urllib.request.Request(
            url,
            headers={"User-Agent": "Mozilla/5.0 PortalTransparenciaEG/2.0", "Accept": "application/json"},
        )
        with urllib.request.urlopen(req, context=ctx, timeout=20) as resp:
            raw = resp.read()
        if cache_prefix and page == 1:
            save_raw_cache(cache_prefix, raw)
        data = json.loads(raw.decode("utf-8"))
        batch = data.get("results") or []
        results.extend(batch)
        next_link = (data.get("pagination") or {}).get("links", {}).get("next")
        url = next_link
        page += 1

    return results


def _to_https(url: str | None) -> str | None:
    if not url:
        return None
    if url.startswith("http://"):
        return "https://" + url[len("http://") :]
    return url


def run(
    con: sqlite3.Connection,
    *,
    base_url: str = SAPL_CAMARA_API_BASE,
    law_years: list[int] | None = None,
    matter_years: list[int] | None = None,
) -> dict[str, Any]:
    """Coleta Vereadores (Mandatos), Leis Aprovadas e Projetos de Lei da Câmara Municipal de Embu-Guaçu."""
    ts = now_utc_iso()
    limiter = RateLimiter(requests_per_second=3.0)
    law_years = law_years or [2026, 2025, 2024]
    matter_years = matter_years or [2026, 2025]

    ensure_source_and_parse(
        con,
        source_name="Câmara Municipal de Embu-Guaçu - SAPL",
        agency="Câmara Municipal de Embu-Guaçu",
        source_type="api",
        base_url=base_url,
        legal_basis="Constituição Federal Art. 5º XXXIII; Lei Federal nº 12.527/2011 (LAI)",
        parser_name="eg.camara.sapl",
        parser_version="1.0.0",
        notes="Coleta de vereadores, mandatos, leis aprovadas e matérias legislativas.",
    )

    # 1. Dicionários auxiliares (Legislaturas, Partidos, Tipos de Norma, Tipos de Matéria)
    legislaturas_raw = _fetch_sapl_all(
        f"{base_url}/parlamentares/legislatura/?format=json&page_size=50", limiter, max_pages=3
    )
    leg_by_id = {int(l["id"]): l for l in legislaturas_raw}

    partidos_raw = _fetch_sapl_all(
        f"{base_url}/parlamentares/partido/?format=json&page_size=100", limiter, max_pages=3
    )
    partido_by_id = {int(p["id"]): p for p in partidos_raw}

    filiacoes_raw = _fetch_sapl_all(
        f"{base_url}/parlamentares/filiacao/?format=json&page_size=100", limiter, max_pages=5
    )
    party_by_parl: dict[int, str] = {}
    for f in filiacoes_raw:
        pid = f.get("parlamentar")
        part_id = f.get("partido")
        if pid and part_id and part_id in partido_by_id:
            party_by_parl[int(pid)] = str(partido_by_id[part_id].get("sigla") or "")

    parlamentares_raw = _fetch_sapl_all(
        f"{base_url}/parlamentares/parlamentar/?format=json&page_size=100",
        limiter,
        max_pages=5,
        cache_prefix="sapl_parlamentares",
    )
    parl_by_id = {int(p["id"]): p for p in parlamentares_raw}

    mandatos_raw = _fetch_sapl_all(
        f"{base_url}/parlamentares/mandato/?format=json&page_size=100",
        limiter,
        max_pages=5,
        cache_prefix="sapl_mandatos",
    )

    # Conta mandatos totais por parlamentar
    mandate_counts: dict[int, int] = {}
    for m in mandatos_raw:
        pid = m.get("parlamentar")
        if pid:
            mandate_counts[int(pid)] = mandate_counts.get(int(pid), 0) + 1

    mandates_saved = 0
    for m in mandatos_raw:
        pid = int(m["parlamentar"])
        lid = int(m["legislatura"])
        leg = leg_by_id.get(lid, {})
        parl = parl_by_id.get(pid, {})
        start_yr = int(str(leg.get("data_inicio") or m.get("data_inicio_mandato") or "2017")[:4])
        end_yr = int(str(leg.get("data_fim") or m.get("data_fim_mandato") or "2020")[:4])
        if end_yr < 2016:
            continue

        ballot_name = str(parl.get("nome_parlamentar") or parl.get("__str__") or f"Vereador #{pid}").strip()
        full_name = str(parl.get("nome_completo") or ballot_name).strip()
        leg_label = str(leg.get("__str__") or f"{start_yr} - {end_yr}").strip()
        party_abbr = party_by_parl.get(pid) or "S/P"
        verify_url = f"https://sapl.embuguacu.sp.leg.br/parlamentar/{pid}"
        m_key = f"SAPL-MANDATO-{m['id']}"

        aid, sha = register_audit_manifest(
            con,
            source_agency="Câmara Municipal de Embu-Guaçu",
            endpoint_or_url=verify_url,
            entity_type="mandato_vereador",
            external_record_id=m_key,
            payload={"mandato": m, "parlamentar": parl.get("nome_completo"), "legislatura": leg_label},
            is_seed_demo=0,
            collected_at_utc=ts,
        )

        con.execute(
            """
            INSERT INTO council_mandates (
                mandate_key, sapl_parlamentar_id, ballot_name, full_name, party_abbr,
                legislature_label, start_year, end_year, is_titular, total_mandates,
                audit_manifest_id, payload_sha256, official_verify_url, collected_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(mandate_key) DO UPDATE SET
                party_abbr = excluded.party_abbr,
                total_mandates = excluded.total_mandates,
                audit_manifest_id = excluded.audit_manifest_id,
                payload_sha256 = excluded.payload_sha256,
                collected_at = excluded.collected_at
            """,
            (
                m_key, pid, ballot_name, full_name, party_abbr, leg_label,
                start_yr, end_yr, 1 if m.get("titular", True) else 0,
                mandate_counts.get(pid, 1), aid, sha, verify_url, ts,
            ),
        )
        mandates_saved += 1

    # 2. Tipos de Norma e Normas Jurídicas Aprovadas
    norm_types_raw = _fetch_sapl_all(
        f"{base_url}/norma/tiponormajuridica/?format=json&page_size=50", limiter, max_pages=2
    )
    norm_type_map = {int(t["id"]): str(t.get("descricao") or t.get("sigla") or "NORMA") for t in norm_types_raw}

    laws_saved = 0
    for yr in law_years:
        norms = _fetch_sapl_all(
            f"{base_url}/norma/normajuridica/?format=json&ano={yr}&page_size=50",
            limiter,
            max_pages=5,
            cache_prefix=f"sapl_normas_{yr}",
        )
        for nm in norms:
            nid = int(nm["id"])
            ntype = norm_type_map.get(int(nm.get("tipo") or 0), "NORMA MUNICIPAL")
            num = str(nm.get("numero") or nid)
            title = str(nm.get("__str__") or f"{ntype} nº {num}/{yr}").strip()
            ementa = str(nm.get("ementa") or "Sem ementa cadastrada no sistema legislativo.").strip()
            pdf_url = _to_https(nm.get("texto_integral"))
            verify_url = f"https://sapl.embuguacu.sp.leg.br/norma/{nid}"

            aid, sha = register_audit_manifest(
                con,
                source_agency="Câmara Municipal de Embu-Guaçu",
                endpoint_or_url=verify_url,
                entity_type="norma_municipal",
                external_record_id=f"SAPL-NORMA-{nid}",
                payload=nm,
                is_seed_demo=0,
                collected_at_utc=ts,
            )

            con.execute(
                """
                INSERT INTO municipal_laws (
                    sapl_norma_id, norma_type, norma_number, year, title, summary,
                    law_date, publication_date, pdf_url, audit_manifest_id,
                    payload_sha256, official_verify_url, collected_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(sapl_norma_id) DO UPDATE SET
                    summary = excluded.summary,
                    pdf_url = excluded.pdf_url,
                    audit_manifest_id = excluded.audit_manifest_id,
                    payload_sha256 = excluded.payload_sha256,
                    collected_at = excluded.collected_at
                """,
                (
                    nid, ntype, num, int(nm.get("ano") or yr), title, ementa,
                    nm.get("data"), nm.get("data_publicacao"), pdf_url,
                    aid, sha, verify_url, ts,
                ),
            )
            laws_saved += 1

    # 3. Tipos de Matéria e Matérias Legislativas (Projetos de Lei, Requerimentos, Indicações)
    matter_types_raw = _fetch_sapl_all(
        f"{base_url}/materia/tipomaterialegislativa/?format=json&page_size=50", limiter, max_pages=2
    )
    matter_type_map = {int(t["id"]): str(t.get("descricao") or t.get("sigla") or "MATÉRIA") for t in matter_types_raw}

    matters_saved = 0
    for yr in matter_years:
        # Ordena pelos mais recentes; coleta até 5 páginas (250 registros) por ano para agilidade
        mats = _fetch_sapl_all(
            f"{base_url}/materia/materialegislativa/?format=json&ano={yr}&o=-id&page_size=50",
            limiter,
            max_pages=4,
            cache_prefix=f"sapl_materias_{yr}",
        )
        for mt in mats:
            mid = int(mt["id"])
            mtype = matter_type_map.get(int(mt.get("tipo") or 0), "PROPOSIÇÃO")
            num = str(mt.get("numero") or mid)
            title = str(mt.get("__str__") or f"{mtype} nº {num}/{yr}").strip()
            ementa = str(mt.get("ementa") or "Sem resumo cadastrado.").strip()
            pdf_url = _to_https(mt.get("texto_original"))
            verify_url = f"https://sapl.embuguacu.sp.leg.br/materia/{mid}"

            aid, sha = register_audit_manifest(
                con,
                source_agency="Câmara Municipal de Embu-Guaçu",
                endpoint_or_url=verify_url,
                entity_type="materia_legislativa",
                external_record_id=f"SAPL-MATERIA-{mid}",
                payload=mt,
                is_seed_demo=0,
                collected_at_utc=ts,
            )

            con.execute(
                """
                INSERT INTO legislative_matters (
                    sapl_materia_id, matter_type, matter_number, year, title, summary,
                    presentation_date, in_tramitation, author_name, pdf_url,
                    audit_manifest_id, payload_sha256, official_verify_url, collected_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)
                ON CONFLICT(sapl_materia_id) DO UPDATE SET
                    summary = excluded.summary,
                    in_tramitation = excluded.in_tramitation,
                    pdf_url = excluded.pdf_url,
                    audit_manifest_id = excluded.audit_manifest_id,
                    payload_sha256 = excluded.payload_sha256,
                    collected_at = excluded.collected_at
                """,
                (
                    mid, mtype, num, int(mt.get("ano") or yr), title, ementa,
                    mt.get("data_apresentacao"), 1 if mt.get("em_tramitacao") else 0,
                    pdf_url, aid, sha, verify_url, ts,
                ),
            )
            matters_saved += 1

    con.commit()
    return {
        "source": "Câmara Municipal de Embu-Guaçu (SAPL API)",
        "status": "success",
        "parlamentares_encontrados": len(parlamentares_raw),
        "mandatos_2017_2028_salvos": mandates_saved,
        "leis_e_normas_salvas": laws_saved,
        "projetos_e_materias_salvos": matters_saved,
    }

