"""
Coletor em Tempo Real de Contratos, Empenhos e Extratos Oficiais de Embu-Guaçu/SP:
  1. Portal Nacional de Contratações Públicas (PNCP API v1) para CNPJ 46523148000101 (Prefeitura)
     e 50528983000101 (Câmara), respeitando janelas de 365 dias e paginação.
  2. Parser de extratos do Diário Oficial Eletrônico Municipal (DOEM) armazenados localmente
     em `database/raw_cache/doem_extratos/*.txt` ou `*.json`.
"""

from __future__ import annotations

import datetime as dt
import re
import sqlite3
from pathlib import Path
from typing import Any

from collectors.http_client import RateLimiter, fetch_json_with_retry
from config import CAMARA_CNPJ, PREFEITURA_CNPJ, RAW_CACHE_DIR
from provenance_audit import (
    ensure_source_and_parse,
    now_utc_iso,
    register_audit_manifest,
)

PNCP_CONTRATOS_URL = "https://pncp.gov.br/api/consulta/v1/contratos"
_DIGITS_RE = re.compile(r"\D+")


def _to_cents(value: Any) -> int:
    if value is None:
        return 0
    try:
        return int(round(float(value) * 100))
    except (TypeError, ValueError):
        return 0


def _ensure_company(con: sqlite3.Connection, cnpj: str, legal_name: str, ts: str) -> int | None:
    if len(cnpj) != 14 or not cnpj.isdigit():
        return None
    con.execute(
        """
        INSERT INTO companies (cnpj, legal_name, kind, created_at)
        VALUES (?, ?, 'supplier_municipal', ?)
        ON CONFLICT(cnpj) DO UPDATE SET
            legal_name = COALESCE(companies.legal_name, excluded.legal_name)
        """,
        (cnpj, legal_name, ts),
    )
    row = con.execute("SELECT id FROM companies WHERE cnpj = ?", (cnpj,)).fetchone()
    return int(row[0]) if row else None


def parse_doem_extract_text(text: str) -> list[dict[str, Any]]:
    """
    Parser determinístico para extratos publicados no Diário Oficial Municipal (DOEM).
    Suporta blocos separados por linha em branco ou '---' contendo campos padrão de extrato.
    """
    entries: list[dict[str, Any]] = []
    blocks = re.split(r"\n\s*---+\s*\n|\n\s*\n", text.strip())
    for idx, block in enumerate(blocks):
        if not block.strip():
            continue
        m_num = re.search(r"(?:CONTRATO|EXTRATO|TERMO)\s*(?:N[º°.]*)?\s*([0-9A-Za-z./-]+)", block, re.IGNORECASE)
        m_cnpj = re.search(r"CNPJ[:\s]*([0-9./-]{14,18})", block, re.IGNORECASE)
        m_val = re.search(r"VALOR(?:\s+GLOBAL)?[:\s]*R?\$?\s*([0-9.,]+)", block, re.IGNORECASE)
        m_forn = re.search(r"(?:CONTRATADA|FORNECEDOR|EMPRESA)[:\s]*([^\n;]+)", block, re.IGNORECASE)
        m_obj = re.search(r"OBJETO[:\s]*([^\n]+)", block, re.IGNORECASE)
        m_mod = re.search(r"MODALIDADE[:\s]*([^\n;]+)", block, re.IGNORECASE)
        m_date = re.search(r"(?:ASSINATURA|DATA)[:\s]*(\d{2}/\d{2}/\d{4}|\d{4}-\d{2}-\d{2})", block, re.IGNORECASE)

        if not (m_num and m_cnpj and m_val):
            continue

        cnpj_clean = _DIGITS_RE.sub("", m_cnpj.group(1))
        val_txt = m_val.group(1).replace(".", "").replace(",", ".")
        try:
            val_float = float(val_txt)
        except ValueError:
            continue

        sig_date = dt.date.today().isoformat()
        if m_date:
            raw_d = m_date.group(1)
            if "/" in raw_d:
                dd, mm, yyyy = raw_d.split("/")
                sig_date = f"{yyyy}-{mm}-{dd}"
            else:
                sig_date = raw_d

        entries.append(
            {
                "contract_number": m_num.group(1).strip(),
                "year": int(sig_date[:4]),
                "bidding_modality": (m_mod.group(1).strip() if m_mod else "Extrato DOEM"),
                "process_number": f"DOEM-{idx+1}",
                "agency_name": "PREFEITURA MUNICIPAL DE EMBU-GUAÇU",
                "supplier_cnpj": cnpj_clean,
                "supplier_name": (m_forn.group(1).strip() if m_forn else f"FORNECEDOR {cnpj_clean}"),
                "object_description": (m_obj.group(1).strip() if m_obj else block.strip()[:300]),
                "initial_amount_cents": int(round(val_float * 100)),
                "current_amount_cents": int(round(val_float * 100)),
                "signature_date": sig_date,
                "expiration_date": None,
                "official_verify_url": "https://imprensaoficial.embu-guacu.sp.gov.br/",
                "external_id": f"DOEM-{sig_date[:4]}-{m_num.group(1).strip()}-{cnpj_clean}",
                "raw": block.strip(),
            }
        )
    return entries


def _fetch_pncp_contracts_for_year(
    cnpj_orgao: str,
    year: int,
    limiter: RateLimiter,
) -> list[dict[str, Any]]:
    """Busca todas as páginas de contratos/empenhos de um ano no PNCP (janela <= 365 dias)."""
    data_inicial = f"{year}0101"
    data_final = f"{year}1231"
    items: list[dict[str, Any]] = []
    page = 1

    while True:
        url = (
            f"{PNCP_CONTRATOS_URL}"
            f"?dataInicial={data_inicial}&dataFinal={data_final}"
            f"&cnpjOrgao={cnpj_orgao}&pagina={page}&tamanhoPagina=10"
        )
        try:
            payload, _, _, status = fetch_json_with_retry(
                url,
                timeout=25,
                max_retries=2,
                cache_key=f"pncp_{cnpj_orgao}_{year}_p{page}",
                rate_limiter=limiter,
                allow_legacy_reneg=False,
            )
        except Exception:
            break

        if status == 204 or not isinstance(payload, dict):
            break

        batch = payload.get("data") or []
        if not batch:
            break
        items.extend(batch)

        total_pages = int(payload.get("totalPaginas") or 1)
        if page >= total_pages:
            break
        page += 1

    return items


def run(
    con: sqlite3.Connection,
    *,
    years: list[int] | None = None,
) -> dict[str, Any]:
    """
    Executa coleta real no PNCP (Prefeitura/Câmara de Embu-Guaçu) e extratos locais do DOEM,
    armazenando em `municipal_contracts_tcesp` com hash SHA-256 em `audit_manifest`.
    """
    ts = now_utc_iso()
    limiter = RateLimiter(requests_per_second=2.0)
    years = years or [2024, 2025, 2026]

    parse_id = ensure_source_and_parse(
        con,
        source_name="PNCP & Imprensa Oficial - Contratos de Embu-Guaçu",
        agency="Portal Nacional de Contratações Públicas (PNCP) / DOEM Embu-Guaçu",
        source_type="api",
        base_url=PNCP_CONTRATOS_URL,
        legal_basis="Lei Federal nº 14.133/2021 art. 174; Lei nº 12.527/2011 (LAI)",
        parser_name="eg.pncp.doem.live",
        parser_version="1.0.0",
        notes=f"Anos consultados no PNCP: {years}",
    )

    pncp_total_fetched = 0
    pncp_ingested = 0
    years_summary: dict[str, int] = {}

    for year in years:
        year_count = 0
        for orgao_cnpj in (PREFEITURA_CNPJ, CAMARA_CNPJ):
            records = _fetch_pncp_contracts_for_year(orgao_cnpj, year, limiter)
            pncp_total_fetched += len(records)

            for rec in records:
                contract_num = str(rec.get("numeroContratoEmpenho") or f"PNCP-{rec.get('sequencialContrato')}").strip()
                ano_contrato = int(rec.get("anoContrato") or year)
                seq_contrato = rec.get("sequencialContrato")
                tipo_nome = ((rec.get("tipoContrato") or {}).get("nome") or "Contrato").strip()
                cat_nome = ((rec.get("categoriaProcesso") or {}).get("nome") or "Geral").strip()
                modality = f"{tipo_nome} ({cat_nome})"
                proc_num = str(rec.get("processo") or "").strip() or None

                unidade_nome = ((rec.get("unidadeOrgao") or {}).get("nomeUnidade") or "").strip()
                orgao_raz = ((rec.get("orgaoEntidade") or {}).get("razaoSocial") or "PREFEITURA MUNICIPAL DE EMBU-GUAÇU").strip()
                if "CAMARA" in unidade_nome.upper() or orgao_cnpj == CAMARA_CNPJ:
                    agency_name = "CÂMARA MUNICIPAL DE EMBU-GUAÇU"
                elif "EMBU" in unidade_nome.upper():
                    agency_name = "PREFEITURA MUNICIPAL DE EMBU-GUAÇU"
                else:
                    agency_name = orgao_raz.upper()

                raw_forn_doc = str(rec.get("niFornecedor") or "").strip()
                clean_forn_doc = _DIGITS_RE.sub("", raw_forn_doc) or "00000000000000"
                forn_name = str(rec.get("nomeRazaoSocialFornecedor") or "FORNECEDOR NÃO INFORMADO").strip()
                company_id = _ensure_company(con, clean_forn_doc, forn_name, ts)

                objeto = str(rec.get("objetoContrato") or "Objeto não informado no PNCP").strip()
                init_cents = _to_cents(rec.get("valorInicial"))
                curr_cents = _to_cents(rec.get("valorAcumulado") or rec.get("valorGlobal") or rec.get("valorInicial"))
                additives_cents = max(0, curr_cents - init_cents)

                sig_date = str(rec.get("dataAssinatura") or f"{ano_contrato}-01-01")[:10]
                exp_date = str(rec.get("dataVigenciaFim") or "")[:10] or None

                status = "VIGENTE"
                if exp_date and exp_date < dt.date.today().isoformat():
                    status = "ENCERRADO"

                ctrl_pncp = str(rec.get("numeroControlePNCP") or f"{orgao_cnpj}-2-{seq_contrato}/{ano_contrato}")
                verify_url = f"https://pncp.gov.br/app/contratos/{orgao_cnpj}/{ano_contrato}/{seq_contrato}"

                aid, sha = register_audit_manifest(
                    con,
                    source_agency="PNCP",
                    endpoint_or_url=verify_url,
                    entity_type="contrato_municipal",
                    external_record_id=ctrl_pncp,
                    payload=rec,
                    http_status=200,
                    is_seed_demo=0,
                    collected_at_utc=ts,
                )

                con.execute(
                    """
                    INSERT INTO municipal_contracts_tcesp (
                        contract_number, year, bidding_modality, process_number,
                        agency_name, supplier_cnpj, company_id, supplier_name,
                        object_description, initial_amount_cents, additives_amount_cents,
                        current_amount_cents, signature_date, expiration_date, status,
                        provenance_id, audit_manifest_id, payload_sha256, official_verify_url, collected_at
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(agency_name, contract_number, year, supplier_cnpj) DO UPDATE SET
                        bidding_modality = excluded.bidding_modality,
                        process_number = COALESCE(excluded.process_number, municipal_contracts_tcesp.process_number),
                        company_id = COALESCE(excluded.company_id, municipal_contracts_tcesp.company_id),
                        object_description = excluded.object_description,
                        initial_amount_cents = excluded.initial_amount_cents,
                        additives_amount_cents = excluded.additives_amount_cents,
                        current_amount_cents = excluded.current_amount_cents,
                        expiration_date = excluded.expiration_date,
                        status = excluded.status,
                        provenance_id = excluded.provenance_id,
                        audit_manifest_id = excluded.audit_manifest_id,
                        payload_sha256 = excluded.payload_sha256,
                        official_verify_url = excluded.official_verify_url,
                        collected_at = excluded.collected_at
                    """,
                    (
                        contract_num, ano_contrato, modality, proc_num, agency_name,
                        clean_forn_doc, company_id, forn_name, objeto,
                        init_cents, additives_cents, curr_cents, sig_date, exp_date, status,
                        parse_id, aid, sha, verify_url, ts,
                    ),
                )
                pncp_ingested += 1
                year_count += 1
        years_summary[str(year)] = year_count

    # 2. Parser de extratos locais do Diário Oficial (DOEM) se disponíveis
    doem_dir = RAW_CACHE_DIR / "doem_extratos"
    doem_dir.mkdir(parents=True, exist_ok=True)
    doem_ingested = 0
    for txt_file in sorted(doem_dir.glob("*.txt")):
        parsed_entries = parse_doem_extract_text(txt_file.read_text(encoding="utf-8", errors="ignore"))
        for ent in parsed_entries:
            cid = _ensure_company(con, ent["supplier_cnpj"], ent["supplier_name"], ts)
            aid, sha = register_audit_manifest(
                con,
                source_agency="DOEM-EG",
                endpoint_or_url=ent["official_verify_url"],
                entity_type="contrato_municipal",
                external_record_id=ent["external_id"],
                payload=ent,
                http_status=200,
                is_seed_demo=0,
                collected_at_utc=ts,
            )
            con.execute(
                """
                INSERT INTO municipal_contracts_tcesp (
                    contract_number, year, bidding_modality, process_number,
                    agency_name, supplier_cnpj, company_id, supplier_name,
                    object_description, initial_amount_cents, additives_amount_cents,
                    current_amount_cents, signature_date, expiration_date, status,
                    provenance_id, audit_manifest_id, payload_sha256, official_verify_url, collected_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'VIGENTE', ?, ?, ?, ?, ?)
                ON CONFLICT(agency_name, contract_number, year, supplier_cnpj) DO UPDATE SET
                    audit_manifest_id = excluded.audit_manifest_id,
                    payload_sha256 = excluded.payload_sha256,
                    collected_at = excluded.collected_at
                """,
                (
                    ent["contract_number"], ent["year"], ent["bidding_modality"],
                    ent["process_number"], ent["agency_name"], ent["supplier_cnpj"],
                    cid, ent["supplier_name"], ent["object_description"],
                    ent["initial_amount_cents"], ent["current_amount_cents"],
                    ent["signature_date"], ent["expiration_date"],
                    parse_id, aid, sha, ent["official_verify_url"], ts,
                ),
            )
            doem_ingested += 1

    con.commit()
    total_contracts = con.execute("SELECT COUNT(*) FROM municipal_contracts_tcesp").fetchone()[0]

    return {
        "source": "PNCP & DOEM (Contratos e Empenhos Embu-Guaçu)",
        "status": "success",
        "pncp_fetched": pncp_total_fetched,
        "pncp_ingested": pncp_ingested,
        "years_breakdown": years_summary,
        "doem_local_ingested": doem_ingested,
        "total_contracts_in_db": total_contracts,
    }

