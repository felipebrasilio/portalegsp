"""Coletor oficial de sanções CGU (CEIS/CNEP) para fornecedores de Embu-Guaçu/SP.

Cruza todos os CNPJs de empresas contratadas/pagas pelo município contra os
cadastros federais de empresas inidôneas (CEIS) e punidas (CNEP) da CGU.
Suporta a API oficial (quando CGU_API_KEY estiver configurada no ambiente)
e registra cada evidência com hash SHA-256 em audit_manifest.
"""

from __future__ import annotations

import os
import re
import sqlite3
from typing import Any

from collectors.http_client import RateLimiter, fetch_json_with_retry
from provenance_audit import now_utc_iso, register_audit_manifest, sha256_canonical_json


def _digits_only(value: str | None) -> str:
    return re.sub(r"\D+", "", str(value or ""))


def _ensure_provenance(con: sqlite3.Connection) -> int:
    row = con.execute(
        "SELECT id FROM provenance WHERE source = 'CGU_CEIS_CNEP' LIMIT 1"
    ).fetchone()
    if row:
        return int(row[0])
    cur = con.execute(
        """
        INSERT INTO provenance (source, source_url, collected_at, notes)
        VALUES (
            'CGU_CEIS_CNEP',
            'https://api.portaldatransparencia.gov.br/api-de-dados/ceis',
            ?,
            'Cruzamento automatizado CEIS/CNEP da Controladoria-Geral da União'
        )
        """,
        (now_utc_iso(),),
    )
    con.commit()
    return int(cur.lastrowid)


def run(con: sqlite3.Connection) -> dict[str, Any]:
    """Cruza os CNPJs locais de Embu-Guaçu contra os cadastros CEIS e CNEP da CGU."""
    api_key = (os.getenv("CGU_API_KEY") or "").strip()
    if not api_key:
        return {
            "status": "skipped_no_api_key",
            "checked_cnpjs": 0,
            "sanctions_upserted": 0,
            "note": "Configure CGU_API_KEY (gratuita em portaldatransparencia.gov.br/api-de-dados/cadastrar-email) para consulta direta na API CGU.",
        }

    prov_id = _ensure_provenance(con)
    limiter = RateLimiter(min_interval_seconds=0.35)
    companies = con.execute(
        "SELECT id, cnpj, legal_name FROM companies WHERE length(cnpj) = 14 ORDER BY id ASC"
    ).fetchall()

    checked = 0
    upserted = 0
    errors = 0

    for comp_id, cnpj, legal_name in companies:
        clean_cnpj = _digits_only(cnpj)
        if len(clean_cnpj) != 14:
            continue
        checked += 1

        for registry, endpoint in (
            ("CEIS", f"https://api.portaldatransparencia.gov.br/api-de-dados/ceis?codigoSancionado={clean_cnpj}&pagina=1"),
            ("CNEP", f"https://api.portaldatransparencia.gov.br/api-de-dados/cnep?codigoSancionado={clean_cnpj}&pagina=1"),
        ):
            try:
                data, raw_bytes, _, status_code = fetch_json_with_retry(
                    endpoint,
                    limiter=limiter,
                    headers={"chave-api-dados": api_key, "Accept": "application/json"},
                    timeout=20,
                    max_retries=2,
                )
            except Exception:
                errors += 1
                continue

            if not isinstance(data, list) or not data:
                continue

            for item in data:
                if not isinstance(item, dict):
                    continue
                sanction_code = str(item.get("id") or f"{registry}-{clean_cnpj}")
                category = str(
                    (item.get("tipoSancao") or {}).get("descricaoResumida")
                    or item.get("categoriaSancao")
                    or "Sanção Administrativa CGU"
                )
                agency_info = item.get("orgaoSancionador") or {}
                agency_name = str(agency_info.get("nome") or "Órgão Sancionador CGU")
                agency_sphere = str(agency_info.get("poder") or "Federal")
                start_date = str(item.get("dataInicioSancao") or "")
                end_date = str(item.get("dataFimSancao") or "")
                pub_date = str(item.get("dataPublicacaoSancao") or "")
                process_num = str(item.get("numeroProcesso") or "")
                payload_hash = sha256_canonical_json(item)

                manifest_id = register_audit_manifest(
                    con,
                    source_agency=f"CGU ({registry})",
                    endpoint_or_url=f"https://portaldatransparencia.gov.br/sancoes/consulta?cpfCnpj={clean_cnpj}",
                    entity_type="sanction",
                    external_record_id=f"{registry}:{sanction_code}",
                    http_status=status_code,
                    payload_sha256=payload_hash,
                    payload_bytes=len(raw_bytes),
                    collector_version="cgu_sanctions_collector/1.0",
                    is_seed_demo=0,
                )

                con.execute(
                    """
                    INSERT OR IGNORE INTO sanction (
                        registry, sanction_code, person_type, cpf_cnpj,
                        sanctioned_name, legal_name, process_number, category,
                        start_date, end_date, publication_date,
                        sanctioning_agency, agency_sphere, source_origin,
                        company_id, provenance_id, audit_manifest_id,
                        payload_sha256, collected_at
                    )
                    VALUES (?, ?, 'PJ', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CGU_API', ?, ?, ?, ?, ?)
                    """,
                    (
                        registry,
                        sanction_code,
                        clean_cnpj,
                        legal_name,
                        legal_name,
                        process_num,
                        category,
                        start_date,
                        end_date,
                        pub_date,
                        agency_name,
                        agency_sphere,
                        comp_id,
                        prov_id,
                        manifest_id,
                        payload_hash,
                        now_utc_iso(),
                    ),
                )
                upserted += 1

    con.commit()
    return {
        "status": "ok",
        "checked_cnpjs": checked,
        "sanctions_upserted": upserted,
        "errors": errors,
    }

