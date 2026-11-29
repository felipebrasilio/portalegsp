"""
Coletor Oficial de Quadro Societário (QSA), Sócios/Donos e Cadastro CNPJ (Receita Federal)
para todas as empresas fornecedoras ou contratadas em Embu-Guaçu/SP.
Fontes públicas: Minha Receita (`minhareceita.org`) + fallback BrasilAPI (`brasilapi.com.br`).
"""

from __future__ import annotations

import datetime as dt
import json
import re
import sqlite3
from typing import Any

from collectors.http_client import RateLimiter, fetch_json_with_retry
from config import CAMARA_CNPJ, PREFEITURA_CNPJ, RAW_CACHE_DIR
from provenance_audit import ensure_source_and_parse, now_utc_iso, register_audit_manifest

MINHA_RECEITA_URL = "https://minhareceita.org/{cnpj}"
BRASIL_API_CNPJ_URL = "https://brasilapi.com.br/api/cnpj/v1/{cnpj}"
RFB_OFFICIAL_VERIFY_URL = "https://solucoes.receita.fazenda.gov.br/Servicos/cnpjreva/cnpjreva_solicitacao.asp"

_DEMO_SKIP_CNPJS = {
    "12345678000190",
    "23456789000181",
    "34567890000172",
    "45678901000163",
    "55100200000101",
    "55100200000102",
    "55100200000103",
    "55100200000104",
}

_TRAILING_CPF_RE = re.compile(r"\s+\d{11}$")


def _clean_legal_nature(raw_nat: Any) -> str:
    txt = str(raw_nat or "").strip()
    return txt


def _clean_me_titular(razao_social: str) -> str:
    cleaned = _TRAILING_CPF_RE.sub("", razao_social.strip()).strip()
    return cleaned or razao_social.strip()


def _fetch_cnpj_payload(cnpj: str, limiter: RateLimiter) -> dict[str, Any] | None:
    cache_key = f"qsa_{cnpj}"
    cached = RAW_CACHE_DIR / f"{cache_key}.json"
    if cached.exists():
        try:
            parsed = json.loads(cached.read_text(encoding="utf-8"))
            if isinstance(parsed, dict) and parsed.get("cnpj"):
                return parsed
        except Exception:
            pass

    for tpl in (MINHA_RECEITA_URL, BRASIL_API_CNPJ_URL):
        url = tpl.format(cnpj=cnpj)
        try:
            data, _, _, _ = fetch_json_with_retry(
                url,
                timeout=12,
                max_retries=1,
                cache_key=cache_key,
                rate_limiter=limiter,
                allow_legacy_reneg=False,
            )
            if isinstance(data, dict) and data.get("razao_social"):
                return data
        except Exception:
            continue
    return None


def _ensure_tcesp_companies(con: sqlite3.Connection, ts: str) -> None:
    """Garante que CNPJs presentes em `municipal_expenses_tcesp` também existam em `companies`."""
    rows = con.execute(
        """
        SELECT DISTINCT supplier_cpf_cnpj, MAX(supplier_name) AS nm
        FROM municipal_expenses_tcesp
        WHERE supplier_cpf_cnpj IS NOT NULL
          AND LENGTH(supplier_cpf_cnpj) = 14
        GROUP BY supplier_cpf_cnpj
        """
    ).fetchall()
    for cnpj, nm in rows:
        con.execute(
            """
            INSERT INTO companies (cnpj, legal_name, kind, created_at)
            VALUES (?, ?, 'supplier_municipal', ?)
            ON CONFLICT(cnpj) DO NOTHING
            """,
            (cnpj, nm or f"EMPRESA {cnpj}", ts),
        )
    con.execute(
        """
        UPDATE municipal_expenses_tcesp
        SET company_id = (
            SELECT c.id FROM companies c WHERE c.cnpj = municipal_expenses_tcesp.supplier_cpf_cnpj
        )
        WHERE company_id IS NULL
          AND supplier_cpf_cnpj IS NOT NULL
          AND LENGTH(supplier_cpf_cnpj) = 14
        """
    )


def run(con: sqlite3.Connection, *, refresh: bool = False) -> dict[str, Any]:
    """
    Consulta e materializa o Quadro de Sócios e Administradores (QSA / Donos)
    para todos os CNPJs de fornecedores e contratados de Embu-Guaçu/SP.
    """
    ts = now_utc_iso()
    _ensure_tcesp_companies(con, ts)

    parse_id = ensure_source_and_parse(
        con,
        source_name="Receita Federal - CNPJ & Quadro Societário (QSA)",
        agency="Receita Federal do Brasil (via Minha Receita / BrasilAPI)",
        source_type="api",
        base_url="https://minhareceita.org/",
        legal_basis="Instrução Normativa RFB nº 2.119/2022; Lei nº 12.527/2011 (LAI)",
        parser_name="eg.rfb.qsa.live",
        parser_version="1.0.0",
        notes="Enriquecimento automático de sócios, administradores, abertura e capital social.",
    )

    if refresh:
        cnpjs_rows = con.execute(
            "SELECT id, cnpj, legal_name FROM companies WHERE LENGTH(cnpj) = 14 ORDER BY id"
        ).fetchall()
    else:
        cnpjs_rows = con.execute(
            """
            SELECT c.id, c.cnpj, c.legal_name
            FROM companies c
            LEFT JOIN company_registry cr ON cr.company_id = c.id
            WHERE LENGTH(c.cnpj) = 14
              AND cr.id IS NULL
            ORDER BY c.id
            """
        ).fetchall()

    limiter = RateLimiter(requests_per_second=6.0)
    processed = 0
    enriched_companies = 0
    partners_saved = 0
    errors = 0

    for comp_id, cnpj, existing_name in cnpjs_rows:
        if cnpj in _DEMO_SKIP_CNPJS:
            continue
        # Ignora CNPJs inválidos de placeholder
        if cnpj == "00000000000000":
            continue

        processed += 1
        data = _fetch_cnpj_payload(cnpj, limiter)
        if not data:
            errors += 1
            continue

        razao = str(data.get("razao_social") or existing_name or f"EMPRESA {cnpj}").strip()
        fantasia = str(data.get("nome_fantasia") or "").strip() or None
        uf = str(data.get("uf") or "").strip() or None
        muni = str(data.get("municipio") or "").strip() or None
        nat = _clean_legal_nature(data.get("natureza_juridica"))
        cnae_code = str(data.get("cnae_fiscal") or "").strip()
        cnae_desc = str(data.get("cnae_fiscal_descricao") or "").strip()
        cnae = f"{cnae_code} - {cnae_desc}".strip(" -") if (cnae_code or cnae_desc) else None
        opened_at = str(data.get("data_inicio_atividade") or "").strip()[:10] or None
        sit = str(data.get("descricao_situacao_cadastral") or "").strip() or None
        sit_date = str(data.get("data_situacao_cadastral") or "").strip()[:10] or None
        porte = str(data.get("porte") or "").strip() or None

        cap_raw = data.get("capital_social")
        try:
            cap_cents = int(round(float(cap_raw) * 100)) if cap_raw is not None else None
        except (TypeError, ValueError):
            cap_cents = None

        aid, sha = register_audit_manifest(
            con,
            source_agency="RFB",
            endpoint_or_url=RFB_OFFICIAL_VERIFY_URL,
            entity_type="qsa_cnpj",
            external_record_id=cnpj,
            payload=data,
            http_status=200,
            is_seed_demo=0,
            collected_at_utc=ts,
        )

        con.execute(
            """
            UPDATE companies
            SET legal_name = ?
            WHERE id = ?
            """,
            (razao, comp_id),
        )

        con.execute(
            """
            INSERT INTO company_registry (
                company_id, cnpj, legal_name, trade_name, opened_at,
                registry_status, registry_status_date, legal_nature, primary_cnae,
                share_capital_cents, size, city, state,
                provenance_id, audit_manifest_id, payload_sha256, collected_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(company_id) DO UPDATE SET
                legal_name = excluded.legal_name,
                trade_name = COALESCE(excluded.trade_name, company_registry.trade_name),
                opened_at = COALESCE(excluded.opened_at, company_registry.opened_at),
                registry_status = COALESCE(excluded.registry_status, company_registry.registry_status),
                registry_status_date = COALESCE(excluded.registry_status_date, company_registry.registry_status_date),
                legal_nature = COALESCE(excluded.legal_nature, company_registry.legal_nature),
                primary_cnae = COALESCE(excluded.primary_cnae, company_registry.primary_cnae),
                share_capital_cents = COALESCE(excluded.share_capital_cents, company_registry.share_capital_cents),
                size = COALESCE(excluded.size, company_registry.size),
                city = COALESCE(excluded.city, company_registry.city),
                state = COALESCE(excluded.state, company_registry.state),
                provenance_id = excluded.provenance_id,
                audit_manifest_id = excluded.audit_manifest_id,
                payload_sha256 = excluded.payload_sha256,
                collected_at = excluded.collected_at
            """,
            (
                comp_id,
                cnpj,
                razao,
                fantasia,
                opened_at,
                sit,
                sit_date,
                nat,
                cnae,
                cap_cents,
                porte,
                muni,
                uf,
                parse_id,
                aid,
                sha,
                ts,
            ),
        )
        enriched_companies += 1

        qsa_list = data.get("qsa") or []
        if qsa_list:
            for member in qsa_list:
                pname = str(member.get("nome_socio") or "").strip()
                if not pname:
                    continue
                pdoc = str(member.get("cnpj_cpf_do_socio") or "").strip() or None
                role = str(member.get("qualificacao_socio") or "Sócio / Administrador").strip()
                entry_date = str(member.get("data_entrada_sociedade") or opened_at or "1900-01-01")[:10]

                con.execute(
                    """
                    INSERT INTO company_partner (
                        company_id, cnpj, partner_name, partner_doc_masked, partner_person_id,
                        role, entry_date, provenance_id, audit_manifest_id, payload_sha256, collected_at
                    )
                    VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(company_id, partner_name, entry_date) DO UPDATE SET
                        role = excluded.role,
                        partner_doc_masked = COALESCE(excluded.partner_doc_masked, company_partner.partner_doc_masked),
                        audit_manifest_id = excluded.audit_manifest_id,
                        payload_sha256 = excluded.payload_sha256,
                        collected_at = excluded.collected_at
                    """,
                    (comp_id, cnpj, pname, pdoc, role, entry_date, parse_id, aid, sha, ts),
                )
                partners_saved += 1
        elif (
            cnpj not in (PREFEITURA_CNPJ, CAMARA_CNPJ)
            and ("EMPRESÁRIO" in nat.upper() or "INDIVIDUAL" in nat.upper() or "EIRELI" in nat.upper())
        ):
            # Empresário Individual / MEI tem titular único identificado na razão social
            titular = _clean_me_titular(razao)
            entry_date = opened_at or "1900-01-01"
            con.execute(
                """
                INSERT INTO company_partner (
                    company_id, cnpj, partner_name, partner_doc_masked, partner_person_id,
                    role, entry_date, provenance_id, audit_manifest_id, payload_sha256, collected_at
                )
                VALUES (?, ?, ?, NULL, NULL, 'Titular / Empresário Individual (RFB)', ?, ?, ?, ?, ?)
                ON CONFLICT(company_id, partner_name, entry_date) DO UPDATE SET
                    audit_manifest_id = excluded.audit_manifest_id,
                    payload_sha256 = excluded.payload_sha256,
                    collected_at = excluded.collected_at
                """,
                (comp_id, cnpj, titular, entry_date, parse_id, aid, sha, ts),
            )
            partners_saved += 1

    # Tenta vincular automaticamente sócios cujo nome exato coincide com alguma pessoa cadastrada
    con.execute(
        """
        UPDATE company_partner
        SET partner_person_id = (
            SELECT MIN(p.id)
            FROM people p
            WHERE UPPER(TRIM(p.canonical_name)) = UPPER(TRIM(company_partner.partner_name))
        )
        WHERE partner_person_id IS NULL
        """
    )

    con.commit()
    total_partners_db = con.execute("SELECT COUNT(*) FROM company_partner").fetchone()[0]

    return {
        "source": "Receita Federal (QSA / Sócios e Donos de Empresas)",
        "status": "success",
        "cnpjs_consulted": processed,
        "companies_enriched": enriched_companies,
        "partners_saved_this_run": partners_saved,
        "errors": errors,
        "total_partners_in_db": total_partners_db,
    }
