"""
Orquestrador de Coleta Agendada do Portal de Transparência de Embu-Guaçu/SP.
Executa diariamente às 00h00 BRT (ou sob demanda) em sequência:
  1. Candidaturas TSE 2016/2020/2024
  2. Prefeitos, Vices e Secretarias (8+ anos)
  3. Câmara Municipal (Vereadores, Leis e Matérias via SAPL)
  4. Transferegov (Emendas e Planos de Ação)
  5. PNCP + DOEM (Contratos Municipais)
  6. TCE-SP (Despesas e Liquidações Municipais)
  7. Receita Federal QSA (Sócios/Donos e Dados Cadastrais de Todas as Empresas)
  8. Recálculo de Alertas (Red Flags) + Registro de Novidades (`sync_update_log`) + VACUUM
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import sqlite3
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from collectors import (
    camara_sapl_collector,
    cgu_sanctions_collector,
    diario_oficial_collector,
    executives_secretaries_collector,
    fts_indexer,
    qsa_receita_collector,
    tcesp_collector,
    transferegov_collector,
    tse_candidates_collector,
)
from config import DEFAULT_DB_PATH, RAW_CACHE_DIR
from filter_elosys_eg import init_schema, run_vacuum_and_integrity
from provenance_audit import now_utc_iso
from run_red_flags import execute_red_flags


def _snapshot_counts(con: sqlite3.Connection) -> dict[str, int]:
    """Captura contagens atuais das tabelas principais para detecção de novidades."""
    queries = {
        "politicians": "SELECT COUNT(*) FROM politician_history WHERE electoral_unit = '64033'",
        "laws": "SELECT COUNT(*) FROM municipal_laws",
        "matters": "SELECT COUNT(*) FROM legislative_matters",
        "transfers": "SELECT COUNT(*) FROM municipal_transfers",
        "contracts": "SELECT COUNT(*) FROM municipal_contracts_tcesp",
        "expenses": "SELECT COUNT(*) FROM municipal_expenses_tcesp",
        "partners": "SELECT COUNT(*) FROM company_partner",
        "signals": "SELECT COUNT(*) FROM signal",
    }
    out: dict[str, int] = {}
    for key, sql in queries.items():
        try:
            out[key] = int(con.execute(sql).fetchone()[0])
        except sqlite3.OperationalError:
            out[key] = 0
    return out


def _record_sync_diff(
    con: sqlite3.Connection,
    before: dict[str, int],
    after: dict[str, int],
    *,
    trigger_type: str,
    started_at_utc: str,
) -> dict:
    """Calcula exatamente o que entrou de novo nesta varredura e grava em `sync_update_log`."""
    d_contracts = max(0, after["contracts"] - before["contracts"])
    d_expenses = max(0, after["expenses"] - before["expenses"])
    d_laws = max(0, after["laws"] - before["laws"])
    d_matters = max(0, after["matters"] - before["matters"])
    d_transfers = max(0, after["transfers"] - before["transfers"])
    d_partners = max(0, after["partners"] - before["partners"])
    d_politicians = max(0, after["politicians"] - before["politicians"])
    d_redflags = max(0, after["signals"] - before["signals"])

    highlights: list[str] = []
    if d_contracts > 0:
        highlights.append(f"+{d_contracts} novo(s) contrato(s) municipal(is) no PNCP/DOEM")
    if d_expenses > 0:
        highlights.append(f"+{d_expenses} novo(s) gasto(s)/pagamento(s) no TCE-SP")
    if d_laws > 0:
        highlights.append(f"+{d_laws} nova(s) lei(s) sancionada(s) na Câmara")
    if d_matters > 0:
        highlights.append(f"+{d_matters} novo(s) projeto(s) ou requerimento(s) legislativo(s)")
    if d_transfers > 0:
        highlights.append(f"+{d_transfers} novo(s) repasse(s) federal(is) no Transferegov")
    if d_partners > 0:
        highlights.append(f"+{d_partners} sócio(s)/dono(s) mapeado(s) na Receita Federal (QSA)")
    if d_politicians > 0:
        highlights.append(f"+{d_politicians} registro(s) eleitoral(is) no TSE")
    if d_redflags > 0:
        highlights.append(f"+{d_redflags} novo(s) alerta(s) de cruzamento identificados")

    total_new = (
        d_contracts
        + d_expenses
        + d_laws
        + d_matters
        + d_transfers
        + d_partners
        + d_politicians
        + d_redflags
    )
    has_new = 1 if total_new > 0 else 0
    if not highlights:
        highlights.append("Varredura automática concluída — nenhuma alteração nova nos portais oficiais hoje.")

    brt_tz = dt.timezone(dt.timedelta(hours=-3))
    now_brt = dt.datetime.now(brt_tz)
    next_midnight_brt = (now_brt + dt.timedelta(days=1)).replace(
        hour=0, minute=0, second=0, microsecond=0
    )

    con.execute(
        """
        INSERT INTO sync_update_log (
            run_at_utc, run_day_brt, trigger_type, status,
            new_contracts_count, new_expenses_count, new_laws_count,
            new_matters_count, new_transfers_count, new_partners_count,
            new_politicians_count, new_redflags_count, total_new_records,
            has_new_data, highlights_json, next_scheduled_sync
        )
        VALUES (?, ?, ?, 'success', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            started_at_utc,
            now_brt.strftime("%Y-%m-%d %H:%M BRT"),
            trigger_type,
            d_contracts,
            d_expenses,
            d_laws,
            d_matters,
            d_transfers,
            d_partners,
            d_politicians,
            d_redflags,
            total_new,
            has_new,
            json.dumps(highlights, ensure_ascii=False),
            next_midnight_brt.isoformat(),
        ),
    )
    con.commit()

    return {
        "has_new_data": bool(has_new),
        "total_new_records": total_new,
        "highlights": highlights,
        "run_day_brt": now_brt.strftime("%Y-%m-%d %H:%M BRT"),
    }


def _run_collector_safe(con: sqlite3.Connection, label: str, fn) -> dict:
    """Executa um coletor isoladamente; indisponibilidade remota (ex.: HTTP 503)
    não derruba os demais portais nem corrompe os dados já auditados no banco."""
    try:
        return fn()
    except Exception as exc:
        con.rollback()
        err_msg = f"{type(exc).__name__}: {exc}"
        print(
            f"[AVISO] {label} temporariamente indisponível ({err_msg}) — mantendo registros já auditados.",
            flush=True,
        )
        return {"status": "remote_unavailable", "error": err_msg}


def run_pipeline(
    db_path: Path = DEFAULT_DB_PATH,
    *,
    pncp_years: list[int] | None = None,
    skip_vacuum: bool = False,
    trigger_type: str = "midnight_auto",
) -> dict:
    """Executa o pipeline completo de coleta em tempo real e registro de novidades."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    started_at = now_utc_iso()

    con = sqlite3.connect(str(db_path))
    try:
        con.execute("PRAGMA foreign_keys = ON")
        init_schema(con)
        before_counts = _snapshot_counts(con)

        print("[1/8] Coletando candidaturas reais TSE 2016/2020/2024 (Embu-Guaçu 64033)...", flush=True)
        tse_report = _run_collector_safe(con, "TSE Candidaturas", lambda: tse_candidates_collector.run(con))

        print("[2/8] Consolidando Prefeitos, Vices e Secretarias (últimos 8 anos)...", flush=True)
        exec_report = _run_collector_safe(
            con, "Prefeitos/Secretarias", lambda: executives_secretaries_collector.run(con)
        )

        print("[3/8] Coletando Vereadores, Leis e Projetos da Câmara Municipal (SAPL)...", flush=True)
        sapl_report = _run_collector_safe(con, "SAPL Câmara Municipal", lambda: camara_sapl_collector.run(con))

        print("[4/8] Coletando dados ao vivo no Transferegov (Emendas e Planos de Ação)...", flush=True)
        tgov_report = _run_collector_safe(con, "Transferegov", lambda: transferegov_collector.run(con))

        print("[5/8] Coletando contratos e empenhos reais no PNCP e DOEM...", flush=True)
        pncp_report = _run_collector_safe(
            con, "PNCP/DOEM", lambda: diario_oficial_collector.run(con, years=pncp_years)
        )

        print("[6/8] Coletando despesas municipais detalhadas no TCE-SP...", flush=True)
        tcesp_report = _run_collector_safe(con, "TCE-SP Despesas", lambda: tcesp_collector.run(con))

        print("[7/9] Coletando sócios e donos (QSA/RFB) de todas as empresas encontradas...", flush=True)
        qsa_report = _run_collector_safe(con, "Receita Federal QSA", lambda: qsa_receita_collector.run(con))

        print("[8/9] Cruzando fornecedores contra sanções CEIS/CNEP (CGU)...", flush=True)
        cgu_report = _run_collector_safe(con, "CGU CEIS/CNEP", lambda: cgu_sanctions_collector.run(con))

        print("[9/9] Recalculando Red Flags, reconstruindo índice FTS5 e registrando novidades...", flush=True)
        rf_report = execute_red_flags(con)
        fts_report = _run_collector_safe(con, "Índice FTS5", lambda: fts_indexer.rebuild_fts_index(con))
        after_counts = _snapshot_counts(con)
        diff_summary = _record_sync_diff(
            con,
            before_counts,
            after_counts,
            trigger_type=trigger_type,
            started_at_utc=started_at,
        )
    finally:
        con.close()

    if skip_vacuum:
        maint_report = {"skipped": True}
    else:
        print("[EXTRA] Executando VACUUM, ANALYZE e integrity_check...", flush=True)
        maint_report = run_vacuum_and_integrity(db_path)

    finished_at = now_utc_iso()
    full_report = {
        "started_at_utc": started_at,
        "finished_at_utc": finished_at,
        "trigger_type": trigger_type,
        "database_path": f"database/{db_path.name}",
        "diff_summary": diff_summary,
        "collectors": {
            "tse_candidates": tse_report,
            "executives_secretaries": exec_report,
            "camara_sapl": sapl_report,
            "transferegov": tgov_report,
            "pncp_doem": pncp_report,
            "tcesp": tcesp_report,
            "qsa_receita": qsa_report,
        },
        "red_flags_summary": {
            "kpis": rf_report["kpis"],
            "total_signals_materialized": rf_report["total_signals_materialized"],
            "rf01_count": len(rf_report["rf01_doador_fornecedor"]),
            "rf02_count": len(rf_report["rf02_fornecedor_sancionado"]),
            "rf03_count": len(rf_report["rf03_concentracao_contratos"]),
            "rf04_count": len(rf_report["rf04_socios_em_comum"]),
        },
        "maintenance": maint_report,
    }

    RAW_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    report_path = RAW_CACHE_DIR / "last_pipeline_run.json"
    report_path.write_text(json.dumps(full_report, indent=2, ensure_ascii=False), encoding="utf-8")
    return full_report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Executa coleta completa em tempo real para Embu-Guaçu/SP.")
    parser.add_argument("--db-path", type=Path, default=DEFAULT_DB_PATH, help="Caminho do banco embu_guacu.db")
    parser.add_argument("--years", type=int, nargs="+", default=[2024, 2025, 2026], help="Anos para consulta no PNCP")
    parser.add_argument("--trigger", type=str, default="midnight_auto", help="Origem da execução (midnight_auto/manual)")
    parser.add_argument("--skip-vacuum", action="store_true", help="Pula VACUUM final (útil para testes rápidos)")
    args = parser.parse_args(argv)

    report = run_pipeline(
        args.db_path,
        pncp_years=args.years,
        skip_vacuum=args.skip_vacuum,
        trigger_type=args.trigger,
    )
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
