"""
Coletor em Tempo Real do TCE-SP (Portal da Transparência Municipal) para Embu-Guaçu/SP.
Endpoint oficial: https://transparencia.tce.sp.gov.br/api/json/despesas/embu-guacu/{ano}/{mes}
Inclui:
  - Adaptador SSL com OP_ALLOW_UNSAFE_LEGACY_RENEGOTIATION (appliance F5 BIG-IP do TCE-SP)
  - Rate limiting e timeout controlado com fail-fast
  - Contingência local (ingestão automática de JSON/CSV em database/raw_cache/tcesp_contingencia/)
  - Cadeia de Custódia SHA-256 em `audit_manifest`
"""

from __future__ import annotations

import csv
import datetime as dt
import json
import re
import sqlite3
from pathlib import Path
from typing import Any

from collectors.http_client import RateLimiter, fetch_json_with_retry
from config import RAW_CACHE_DIR, TCESP_API_BASE, TCESP_MUNICIPIO_SLUG
from provenance_audit import (
    ensure_source_and_parse,
    now_utc_iso,
    register_audit_manifest,
)

_DIGITS_RE = re.compile(r"\D+")
_MONTH_NAMES_PT = {
    1: "Janeiro",
    2: "Fevereiro",
    3: "Março",
    4: "Abril",
    5: "Maio",
    6: "Junho",
    7: "Julho",
    8: "Agosto",
    9: "Setembro",
    10: "Outubro",
    11: "Novembro",
    12: "Dezembro",
}


def _parse_brl_cents(value: Any) -> int:
    """Converte valor monetário brasileiro ('1.234,56') ou numérico para centavos."""
    if value is None:
        return 0
    if isinstance(value, (int, float)):
        return int(round(float(value) * 100))
    txt = str(value).strip().replace("R$", "").strip()
    if not txt:
        return 0
    # Se contiver vírgula decimal padrão PT-BR
    if "," in txt:
        txt = txt.replace(".", "").replace(",", ".")
    try:
        return int(round(float(txt) * 100))
    except ValueError:
        return 0


def _parse_br_date(date_str: Any) -> str | None:
    """Converte 'DD/MM/YYYY' ou 'YYYY-MM-DD' para ISO 'YYYY-MM-DD'."""
    if not date_str:
        return None
    txt = str(date_str).strip()
    if re.match(r"^\d{4}-\d{2}-\d{2}", txt):
        return txt[:10]
    m = re.match(r"^(\d{2})/(\d{2})/(\d{4})$", txt)
    if m:
        return f"{m.group(3)}-{m.group(2)}-{m.group(1)}"
    return txt


def _clean_doc(raw_doc: Any) -> str | None:
    """Extrai dígitos limpos de CPF/CNPJ mascarado ou formatado (quando completo)."""
    if not raw_doc:
        return None
    txt = str(raw_doc).strip()
    if "*" in txt:
        return None
    digits = _DIGITS_RE.sub("", txt)
    if len(digits) in (11, 14):
        return digits
    return None


def _ensure_company(con: sqlite3.Connection, cnpj: str | None, legal_name: str, ts: str) -> int | None:
    if not cnpj or len(cnpj) != 14 or not cnpj.isdigit():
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


def _ingest_expense_records(
    con: sqlite3.Connection,
    records: list[dict[str, Any]],
    *,
    year: int,
    month: int,
    verify_url: str,
    parse_id: int,
    ts: str,
    http_status: int = 200,
) -> int:
    """Grava lote de despesas do TCE-SP no SQLite com hash SHA-256 na `audit_manifest`."""
    inserted = 0
    for idx, rec in enumerate(records):
        orgao = str(rec.get("orgao") or "PREFEITURA MUNICIPAL DE EMBU-GUAÇU").strip()
        mname = str(rec.get("mes") or _MONTH_NAMES_PT.get(month, str(month))).strip()
        evento = str(rec.get("evento") or "Empenhado").strip()
        nr_emp = str(rec.get("nr_empenho") or f"S/N-{idx}").strip()
        raw_doc = str(rec.get("id_fornecedor") or "").strip()
        clean_doc = _clean_doc(raw_doc)
        nm_forn = str(rec.get("nm_fornecedor") or "FORNECEDOR NÃO INFORMADO").strip()
        edate = _parse_br_date(rec.get("dt_emissao_despesa"))
        amount_cents = _parse_brl_cents(rec.get("vl_despesa"))
        bfunc = str(rec.get("funcao") or rec.get("budget_function") or "").strip() or None
        hist = str(rec.get("historico") or rec.get("history_description") or f"{evento} ref. Empenho {nr_emp}").strip()

        exp_key = f"{year}-{month:02d}-{orgao[:16]}-{nr_emp}-{evento}-{edate or ''}-{amount_cents}-{idx}"
        company_id = _ensure_company(con, clean_doc, nm_forn, ts)

        aid, sha = register_audit_manifest(
            con,
            source_agency="TCE-SP",
            endpoint_or_url=verify_url,
            entity_type="despesa_municipal",
            external_record_id=exp_key,
            payload=rec,
            http_status=http_status,
            is_seed_demo=0,
            collected_at_utc=ts,
        )

        con.execute(
            """
            INSERT INTO municipal_expenses_tcesp (
                external_expense_key, year, month, month_name, agency_name,
                event_type, commitment_number, supplier_doc_raw, supplier_cpf_cnpj,
                company_id, supplier_name, expense_date_iso, amount_cents,
                budget_function, history_description, provenance_id,
                audit_manifest_id, payload_sha256, official_verify_url, collected_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(external_expense_key) DO UPDATE SET
                amount_cents = excluded.amount_cents,
                company_id = COALESCE(excluded.company_id, municipal_expenses_tcesp.company_id),
                audit_manifest_id = excluded.audit_manifest_id,
                payload_sha256 = excluded.payload_sha256,
                collected_at = excluded.collected_at
            """,
            (
                exp_key, year, month, mname, orgao, evento, nr_emp,
                raw_doc or None, clean_doc, company_id, nm_forn, edate,
                amount_cents, bfunc, hist, parse_id, aid, sha, verify_url, ts,
            ),
        )
        inserted += 1
    return inserted


def _load_contingency_files(
    con: sqlite3.Connection,
    parse_id: int,
    ts: str,
) -> dict[str, Any]:
    """Carrega dumps JSON/CSV locais de contingência (se presentes em `raw_cache/tcesp_contingencia/`)."""
    cont_dir = RAW_CACHE_DIR / "tcesp_contingencia"
    cont_dir.mkdir(parents=True, exist_ok=True)
    files = sorted(list(cont_dir.glob("*.json")) + list(cont_dir.glob("*.csv")))
    loaded_rows = 0
    processed_files: list[str] = []

    for fpath in files:
        if fpath.suffix.lower() == ".json":
            data = json.loads(fpath.read_text(encoding="utf-8"))
            if isinstance(data, list) and data:
                # Tenta inferir ano/mês do nome do arquivo (ex: despesas_2025_01.json)
                m = re.search(r"(\d{4})[_-](\d{1,2})", fpath.stem)
                yr = int(m.group(1)) if m else dt.date.today().year
                mo = int(m.group(2)) if m else 1
                verify_url = f"{TCESP_API_BASE}/despesas/{TCESP_MUNICIPIO_SLUG}/{yr}/{mo}"
                loaded_rows += _ingest_expense_records(
                    con, data, year=yr, month=mo, verify_url=verify_url, parse_id=parse_id, ts=ts
                )
                processed_files.append(fpath.name)
        elif fpath.suffix.lower() == ".csv":
            with fpath.open("r", encoding="latin-1", newline="") as fh:
                reader = csv.DictReader(fh, delimiter=";")
                rows = list(reader)
            if rows:
                yr = dt.date.today().year
                mo = 1
                verify_url = f"{TCESP_API_BASE}/despesas/{TCESP_MUNICIPIO_SLUG}/{yr}/{mo}"
                loaded_rows += _ingest_expense_records(
                    con, rows, year=yr, month=mo, verify_url=verify_url, parse_id=parse_id, ts=ts
                )
                processed_files.append(fpath.name)

    return {"files_processed": processed_files, "rows_ingested": loaded_rows}


def run(
    con: sqlite3.Connection,
    *,
    periods: list[tuple[int, int]] | None = None,
    base_url: str = TCESP_API_BASE,
    slug: str = TCESP_MUNICIPIO_SLUG,
) -> dict[str, Any]:
    """
    Executa coleta de despesas municipais do TCE-SP com rate limit, adaptador TLS
    e fallback automático para arquivos de contingência em disco caso o firewall do TCE-SP dê timeout.
    """
    ts = now_utc_iso()
    limiter = RateLimiter(requests_per_second=1.5)

    if periods is None:
        # Coleta os últimos 6 meses com balancetes fechados de 2026 para detalhamento financeiro completo
        periods = [(2026, m) for m in (9, 8, 7, 6, 5, 4)]

    parse_id = ensure_source_and_parse(
        con,
        source_name="TCE-SP - Portal da Transparência Municipal (embu-guacu)",
        agency="Tribunal de Contas do Estado de São Paulo (TCE-SP)",
        source_type="api",
        base_url=f"{base_url}/despesas/{slug}",
        legal_basis="CF/88 Art. 31 e Art. 5º XXXIII; LC nº 101/2000 (LRF); LAI nº 12.527/2011",
        parser_name="eg.tcesp.live",
        parser_version="2.0.0",
        notes=f"Períodos solicitados: {periods}",
    )

    live_ingested = 0
    periods_ok: list[str] = []
    live_error: str | None = None

    for year, month in periods:
        url = f"{base_url}/despesas/{slug}/{year}/{month}"
        cache_key = f"tcesp_despesas_{slug}_{year}_{month:02d}"
        data: Any = None
        status = 200
        try:
            data, _, _, status = fetch_json_with_retry(
                url,
                timeout=25,
                max_retries=2,
                cache_key=cache_key,
                rate_limiter=limiter,
                allow_legacy_reneg=True,
            )
        except Exception as exc:
            live_error = f"{type(exc).__name__}: {exc}"
            cached_path = RAW_CACHE_DIR / f"{cache_key}.json"
            if cached_path.exists():
                try:
                    data = json.loads(cached_path.read_text(encoding="utf-8"))
                    periods_ok.append(f"{year}-{month:02d} (cache)")
                except Exception:
                    data = None
            if data is None:
                continue

        if isinstance(data, list) and data:
            cnt = _ingest_expense_records(
                con,
                data,
                year=year,
                month=month,
                verify_url=url,
                parse_id=parse_id,
                ts=ts,
                http_status=status,
            )
            live_ingested += cnt
            periods_ok.append(f"{year}-{month:02d} ({cnt})")
        else:
            periods_ok.append(f"{year}-{month:02d} (0)")

    contingency = _load_contingency_files(con, parse_id, ts)
    con.commit()

    existing_expenses = con.execute("SELECT COUNT(*) FROM municipal_expenses_tcesp").fetchone()[0]

    return {
        "source": "TCE-SP (Despesas Municipais Embu-Guaçu)",
        "mode": "live_api" if live_error is None else "contingency_fallback",
        "periods_collected": periods_ok,
        "live_rows_ingested": live_ingested,
        "live_firewall_or_tls_note": live_error,
        "contingency_loaded": contingency,
        "total_municipal_expenses_in_db": existing_expenses,
    }

