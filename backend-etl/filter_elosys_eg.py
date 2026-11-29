"""
Script Principal da Fase 2: `filter_elosys_eg.py`
Recria e otimiza o banco SQLite exclusivo de Embu-Guaçu/SP (`embu_guacu.db`):
1. Aplica `schema_embu_guacu.sql` e `views_red_flags.sql`.
2. Se um banco nacional bruto (`--source-db elosys.db`) for informado, filtra estritamente:
   - Candidaturas com `electoral_unit = '63991'` (Embu-Guaçu/SP).
   - Doações, despesas, patrimônio e fotos apenas das candidaturas de Embu-Guaçu.
   - Quadro Societário (QSA), Empresas e Sanções apenas dos CNPJs vinculados a doações,
     gastos de campanha ou contratos/empenhos municipais de Embu-Guaçu.
3. Caso o dump nacional bruto não esteja presente localmente (ou com `--seed`),
   executa automaticamente o `seed_embu_guacu.py` para popular o banco com dados reais
   do Transferegov (IBGE 3515103 / CNPJ 46523148000101) e dados de homologação das Red Flags.
4. Executa o motor de cruzamento (`run_red_flags.py`).
5. Executa `VACUUM` automático, `PRAGMA optimize`, `PRAGMA foreign_key_check` e `PRAGMA integrity_check`.
"""

from __future__ import annotations

import argparse
import json
import sqlite3
import sys
from pathlib import Path

from config import (
    DEFAULT_DB_PATH,
    SCHEMA_SQL_PATH,
    TSE_UE_CODE,
    VIEWS_SQL_PATH,
)
from provenance_audit import register_audit_manifest
from run_red_flags import execute_red_flags
from seed_embu_guacu import seed_database


def init_schema(con: sqlite3.Connection) -> None:
    """Executa os scripts DDL de tabelas e views no banco SQLite alvo."""
    schema_sql = SCHEMA_SQL_PATH.read_text(encoding="utf-8")
    views_sql = VIEWS_SQL_PATH.read_text(encoding="utf-8")
    con.executescript(schema_sql)
    con.executescript(views_sql)
    con.commit()


def prune_from_national_elosys(con: sqlite3.Connection, source_db_path: Path) -> dict[str, int]:
    """
    Filtra um banco nacional `elosys.db` retendo exclusivamente `electoral_unit = '64033'` (Embu-Guaçu)
    e os CNPJs/QSA que tiveram vínculo financeiro eleitoral ou municipal na cidade.
    """
    con.execute("ATTACH DATABASE ? AS nat", (str(source_db_path),))
    try:
        # 1. Copia cadeia de proveniência base
        con.execute("INSERT OR IGNORE INTO source SELECT * FROM nat.source")
        con.execute("INSERT OR IGNORE INTO collection SELECT * FROM nat.collection")
        con.execute("INSERT OR IGNORE INTO collection_file SELECT * FROM nat.collection_file")
        con.execute("INSERT OR IGNORE INTO parse SELECT * FROM nat.parse")

        # 2. Pessoas com candidatura em Embu-Guaçu (SG_UE = '63991')
        con.execute(
            """
            INSERT OR IGNORE INTO people
            SELECT p.* FROM nat.people p
            WHERE p.id IN (
                SELECT DISTINCT person_id FROM nat.politician_history
                WHERE electoral_unit = ? OR UPPER(municipality) LIKE '%EMBU%GUA%'
            )
            """,
            (TSE_UE_CODE,),
        )

        # 3. Histórico político estrito de Embu-Guaçu (SG_UE = '63991')
        con.execute(
            """
            INSERT OR IGNORE INTO politician_history (
                id, person_id, cpf, cpf_trusted, voter_id, ballot_name, full_name,
                normalized_name, tse_candidacy_id, year, election_type, round,
                office, candidate_number, party_abbr, party_name, party_number,
                state, electoral_unit, municipality, candidacy_status,
                candidacy_status_detail, result, birth_date, gender, education,
                marital_status, race, occupation, provenance_id, collected_at
            )
            SELECT
                id, person_id, cpf, cpf_trusted, voter_id, ballot_name, full_name,
                normalized_name, tse_candidacy_id, year, election_type, round,
                office, candidate_number, party_abbr, party_name, party_number,
                state, electoral_unit, municipality, candidacy_status,
                candidacy_status_detail, result, birth_date, gender, education,
                marital_status, race, occupation, provenance_id, collected_at
            FROM nat.politician_history
            WHERE electoral_unit = ? OR UPPER(municipality) LIKE '%EMBU%GUA%'
            """,
            (TSE_UE_CODE,),
        )

        # 4. Empresas vinculadas às campanhas ou fornecedores de Embu-Guaçu
        con.execute(
            """
            INSERT OR IGNORE INTO companies
            SELECT c.* FROM nat.companies c
            WHERE c.id IN (
                SELECT DISTINCT company_id FROM nat.campaign_org co
                JOIN politician_history ph ON ph.year = co.year AND ph.tse_candidacy_id = co.tse_candidacy_id
                UNION
                SELECT DISTINCT donor_company_id FROM nat.campaign_donation cd
                JOIN politician_history ph ON ph.year = cd.year AND ph.tse_candidacy_id = cd.tse_candidacy_id
                WHERE cd.donor_company_id IS NOT NULL
                UNION
                SELECT DISTINCT supplier_company_id FROM nat.campaign_expense ce
                JOIN politician_history ph ON ph.year = ce.year AND ph.tse_candidacy_id = ce.tse_candidacy_id
                WHERE ce.supplier_company_id IS NOT NULL
            )
            """
        )

        # 5. Comitês/CNPJs de campanha, Doações e Despesas apenas das candidaturas de Embu-Guaçu
        con.execute(
            """
            INSERT OR IGNORE INTO campaign_org
            SELECT co.* FROM nat.campaign_org co
            WHERE EXISTS (
                SELECT 1 FROM politician_history ph
                WHERE ph.year = co.year AND ph.tse_candidacy_id = co.tse_candidacy_id
            )
            """
        )
        con.execute(
            """
            INSERT OR IGNORE INTO campaign_donation (
                id, campaign_org_id, cnpj, tse_candidacy_id, year, tse_receipt_id,
                receipt_number, document_id, receipt_date, amount_cents, source,
                origin, species, donor_cpf_cnpj, donor_name, donor_name_rfb,
                donor_cnae, donor_state, donor_municipality, donor_tse_candidacy_id,
                donor_party_abbr, donor_person_id, donor_company_id, provenance_id, collected_at
            )
            SELECT
                cd.id, cd.campaign_org_id, cd.cnpj, cd.tse_candidacy_id, cd.year, cd.tse_receipt_id,
                cd.receipt_number, cd.document_id, cd.receipt_date, cd.amount_cents, cd.source,
                cd.origin, cd.species, cd.donor_cpf_cnpj, cd.donor_name, cd.donor_name_rfb,
                cd.donor_cnae, cd.donor_state, cd.donor_municipality, cd.donor_tse_candidacy_id,
                cd.donor_party_abbr, cd.donor_person_id, cd.donor_company_id, cd.provenance_id, cd.collected_at
            FROM nat.campaign_donation cd
            WHERE EXISTS (
                SELECT 1 FROM politician_history ph
                WHERE ph.year = cd.year AND ph.tse_candidacy_id = cd.tse_candidacy_id
            )
            """
        )
        con.execute(
            """
            INSERT OR IGNORE INTO campaign_expense (
                id, campaign_org_id, cnpj, tse_candidacy_id, year, tse_expense_id,
                document_type, document_number, expense_date, amount_cents, origin,
                description, supplier_cpf_cnpj, supplier_name, supplier_name_rfb,
                supplier_type, supplier_cnae, supplier_state, supplier_municipality,
                supplier_tse_candidacy_id, supplier_party_abbr, supplier_person_id,
                supplier_company_id, provenance_id, collected_at
            )
            SELECT
                ce.id, ce.campaign_org_id, ce.cnpj, ce.tse_candidacy_id, ce.year, ce.tse_expense_id,
                ce.document_type, ce.document_number, ce.expense_date, ce.amount_cents, ce.origin,
                ce.description, ce.supplier_cpf_cnpj, ce.supplier_name, ce.supplier_name_rfb,
                ce.supplier_type, ce.supplier_cnae, ce.supplier_state, ce.supplier_municipality,
                ce.supplier_tse_candidacy_id, ce.supplier_party_abbr, ce.supplier_person_id,
                ce.supplier_company_id, ce.provenance_id, ce.collected_at
            FROM nat.campaign_expense ce
            WHERE EXISTS (
                SELECT 1 FROM politician_history ph
                WHERE ph.year = ce.year AND ph.tse_candidacy_id = ce.tse_candidacy_id
            )
            """
        )

        # 6. Quadro Societário (QSA) e Sanções exclusivamente das empresas retidas em `companies`
        con.execute(
            """
            INSERT OR IGNORE INTO company_registry (
                id, company_id, cnpj, legal_name, trade_name, opened_at,
                registry_status, registry_status_date, legal_nature, primary_cnae,
                share_capital_cents, size, city, state, provenance_id, collected_at
            )
            SELECT
                cr.id, cr.company_id, cr.cnpj, cr.legal_name, cr.trade_name, cr.opened_at,
                cr.registry_status, cr.registry_status_date, cr.legal_nature, cr.primary_cnae,
                cr.share_capital_cents, cr.size, cr.city, cr.state, cr.provenance_id, cr.collected_at
            FROM nat.company_registry cr
            WHERE cr.company_id IN (SELECT id FROM companies)
            """
        )
        con.execute(
            """
            INSERT OR IGNORE INTO company_partner (
                id, company_id, cnpj, partner_name, partner_doc_masked,
                role, entry_date, provenance_id, collected_at
            )
            SELECT
                cp.id, cp.company_id, cp.cnpj, cp.partner_name, cp.partner_doc_masked,
                cp.role, cp.entry_date, cp.provenance_id, cp.collected_at
            FROM nat.company_partner cp
            WHERE cp.company_id IN (SELECT id FROM companies)
            """
        )
        con.execute(
            """
            INSERT OR IGNORE INTO sanction (
                id, registry, sanction_code, person_type, cpf_cnpj, sanctioned_name,
                sanctioned_name_reported, legal_name, trade_name, process_number,
                category, fine_amount_cents, start_date, end_date, publication_date,
                publication, publication_detail, final_judgment_date, scope,
                sanctioning_agency, agency_state, agency_sphere, legal_basis,
                source_data_date, source_origin, notes, company_id, person_id,
                provenance_id, collected_at
            )
            SELECT
                s.id, s.registry, s.sanction_code, s.person_type, s.cpf_cnpj, s.sanctioned_name,
                s.sanctioned_name_reported, s.legal_name, s.trade_name, s.process_number,
                s.category, s.fine_amount_cents, s.start_date, s.end_date, s.publication_date,
                s.publication, s.publication_detail, s.final_judgment_date, s.scope,
                s.sanctioning_agency, s.agency_state, s.agency_sphere, s.legal_basis,
                s.source_data_date, s.source_origin, s.notes, s.company_id, s.person_id,
                s.provenance_id, s.collected_at
            FROM nat.sanction s
            WHERE s.company_id IN (SELECT id FROM companies)
               OR s.person_id IN (SELECT id FROM people)
            """
        )
        con.commit()
    finally:
        con.execute("DETACH DATABASE nat")

    return {
        "pruned_candidacies": con.execute("SELECT COUNT(*) FROM politician_history").fetchone()[0],
        "pruned_companies": con.execute("SELECT COUNT(*) FROM companies").fetchone()[0],
        "pruned_qsa": con.execute("SELECT COUNT(*) FROM company_partner").fetchone()[0],
    }


def run_vacuum_and_integrity(db_path: Path) -> dict[str, Any]:
    """Executa VACUUM completo, otimização do query planner e verificação de integridade do SQLite."""
    size_before = db_path.stat().st_size if db_path.exists() else 0

    con = sqlite3.connect(str(db_path), isolation_level=None)
    try:
        con.execute("PRAGMA foreign_keys = ON")
        fk_errors = con.execute("PRAGMA foreign_key_check").fetchall()
        con.execute("REINDEX")
        con.execute("ANALYZE")
        con.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        con.execute("VACUUM")
        con.execute("PRAGMA optimize")
        integrity = con.execute("PRAGMA integrity_check").fetchone()[0]
    finally:
        con.close()

    size_after = db_path.stat().st_size if db_path.exists() else 0
    return {
        "size_before_bytes": size_before,
        "size_after_bytes": size_after,
        "foreign_key_errors": len(fk_errors),
        "integrity_check": integrity,
    }


def build_embu_guacu_database(
    target_db: Path = DEFAULT_DB_PATH,
    source_db: Path | None = None,
    force_recreate: bool = True,
) -> dict[str, Any]:
    """Fluxo completo de construção, poda/seed, cálculo de Red Flags e VACUUM do `embu_guacu.db`."""
    target_db.parent.mkdir(parents=True, exist_ok=True)
    if force_recreate and target_db.exists():
        target_db.unlink()
        for ext in ("-wal", "-shm", "-journal"):
            aux = Path(str(target_db) + ext)
            if aux.exists():
                aux.unlink()

    con = sqlite3.connect(str(target_db))
    try:
        con.execute("PRAGMA foreign_keys = ON")
        init_schema(con)

        mode = "seed_and_real_transferegov"
        stats: dict[str, Any] = {}
        if source_db and source_db.exists():
            mode = "pruned_from_national_elosys_plus_seed"
            stats["pruned"] = prune_from_national_elosys(con, source_db)

        # Popula base verificada do Transferegov (Embu-Guaçu) + massa de homologação das Red Flags
        stats["seeded"] = seed_database(con)

        # Registra manifesto de auditoria da própria operação de build do banco
        register_audit_manifest(
            con,
            source_agency="PORTAL-EG-ETL",
            endpoint_or_url="local://filter_elosys_eg.py",
            entity_type="build_database",
            external_record_id=f"SG_UE_{TSE_UE_CODE}",
            payload={"mode": mode, "stats": stats["seeded"]},
            is_seed_demo=0,
        )

        # Executa as Views e Regras de Red Flags
        red_flags_report = execute_red_flags(con)
    finally:
        con.close()

    vacuum_report = run_vacuum_and_integrity(target_db)

    return {
        "database_path": f"database/{target_db.name}",
        "mode": mode,
        "stats": stats,
        "red_flags": red_flags_report,
        "maintenance": vacuum_report,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=f"Recria o banco SQLite enxuto de Embu-Guaçu (SG_UE={TSE_UE_CODE}) com VACUUM e Red Flags."
    )
    parser.add_argument(
        "--target-db",
        type=Path,
        default=DEFAULT_DB_PATH,
        help="Caminho do banco SQLite de saída (padrão: database/embu_guacu.db)",
    )
    parser.add_argument(
        "--source-db",
        type=Path,
        default=None,
        help=f"Caminho opcional para um dump nacional elosys.db a ser podado para SG_UE={TSE_UE_CODE}",
    )
    parser.add_argument(
        "--keep-existing",
        action="store_true",
        help="Não remove o arquivo embu_guacu.db existente antes de rodar",
    )
    args = parser.parse_args(argv)

    report = build_embu_guacu_database(
        target_db=args.target_db,
        source_db=args.source_db,
        force_recreate=not args.keep_existing,
    )
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())

