"""
Executor do Motor de Cruzamento de Alertas (Red Flags) de Embu-Guaçu/SP.
1. Consulta as Views SQL (`vw_redflag_*`)
2. Materializa os cruzamentos em `candidate_supplier_partner`, `rule_run`, `signal`
3. Gera explicações em linguagem clara de reportagem investigativa (com CPF mascarado).
"""

from __future__ import annotations

import json
import sqlite3
from typing import Any

from config import COLLECTOR_VERSION, TSE_UE_CODE
from provenance_audit import now_utc_iso


def _mask_doc(doc: str | None) -> str:
    if not doc:
        return "documento não informado"
    digits = "".join(ch for ch in str(doc) if ch.isdigit())
    if len(digits) == 11:
        return f"***.{digits[3:6]}.{digits[6:9]}-**"
    if len(digits) == 14:
        return f"{digits[:2]}.{digits[2:5]}.{digits[5:8]}/{digits[8:12]}-{digits[12:]}"
    return str(doc)


def execute_red_flags(con: sqlite3.Connection) -> dict[str, Any]:
    """Executa todas as regras de Red Flags sobre o banco `embu_guacu.db` e materializa os sinais."""
    ts = now_utc_iso()
    con.row_factory = sqlite3.Row

    # Limpa sinais derivados anteriores para reexecução determinística
    con.execute("DELETE FROM signal_evidence")
    con.execute("DELETE FROM signal_actor")
    con.execute("DELETE FROM signal_ai_review")
    con.execute("DELETE FROM signal")
    con.execute("DELETE FROM rule_run")
    con.execute("DELETE FROM candidate_supplier_partner")

    # -------------------------------------------------------------------------
    # 0. CANDIDATO QUE É SÓCIO DE FORNECEDOR DE CAMPANHA / PREFEITURA
    # -------------------------------------------------------------------------
    csp_rows = con.execute(
        """
        SELECT
            ph.person_id,
            cp.company_id,
            cp.id AS company_partner_id,
            cp.role AS partner_role,
            cp.entry_date AS partner_since,
            COALESCE((SELECT SUM(ce.amount_cents) FROM campaign_expense ce WHERE ce.supplier_company_id = cp.company_id), 0)
            + COALESCE((SELECT SUM(mc.current_amount_cents) FROM municipal_contracts_tcesp mc WHERE mc.company_id = cp.company_id), 0) AS total_cents,
            COALESCE((SELECT COUNT(*) FROM campaign_expense ce WHERE ce.supplier_company_id = cp.company_id), 0)
            + COALESCE((SELECT COUNT(*) FROM municipal_contracts_tcesp mc WHERE mc.company_id = cp.company_id), 0) AS payments_count,
            COALESCE((SELECT COUNT(DISTINCT ce.tse_candidacy_id) FROM campaign_expense ce WHERE ce.supplier_company_id = cp.company_id), 0) AS payer_candidacies,
            CASE WHEN EXISTS (
                SELECT 1 FROM campaign_expense ce
                JOIN politician_history ph2 ON ph2.year = ce.year AND ph2.tse_candidacy_id = ce.tse_candidacy_id
                WHERE ce.supplier_company_id = cp.company_id AND ph2.person_id = ph.person_id
            ) THEN 1 ELSE 0 END AS paid_by_self
        FROM company_partner cp
        JOIN politician_history ph ON ph.person_id = cp.partner_person_id
        WHERE ph.electoral_unit = ?
        GROUP BY ph.person_id, cp.company_id
        """,
        (TSE_UE_CODE,),
    ).fetchall()

    for r in csp_rows:
        con.execute(
            """
            INSERT INTO candidate_supplier_partner (
                person_id, company_id, company_partner_id, match_basis,
                partner_role, partner_since, payments_total_cents,
                payments_count, payer_candidacies, paid_by_self, computed_at
            )
            VALUES (?, ?, ?, 'qsa_cpf_nome_exato', ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                r["person_id"], r["company_id"], r["company_partner_id"],
                r["partner_role"], r["partner_since"], r["total_cents"],
                r["payments_count"], r["payer_candidacies"], r["paid_by_self"], ts,
            ),
        )

    # -------------------------------------------------------------------------
    # 1. RED FLAG 01: DOADOR DE CAMPANHA -> FORNECEDOR PREFEITURA/CÂMARA
    # -------------------------------------------------------------------------
    rf1_rows = [dict(r) for r in con.execute("SELECT * FROM vw_redflag_doador_fornecedor").fetchall()]
    cur_r1 = con.execute(
        """
        INSERT INTO rule_run (rule, rule_version, code_commit, params, run_at, rows_generated)
        VALUES ('RF_01_DOADOR_VIROU_FORNECEDOR', '2.0', ?, ?, ?, ?)
        """,
        (COLLECTOR_VERSION, json.dumps({"electoral_unit": TSE_UE_CODE}), ts, len(rf1_rows)),
    )
    r1_id = int(cur_r1.lastrowid)
    for row in rf1_rows:
        explanation = (
            f"O financiador de campanha '{row['donor_name']}' ({_mask_doc(row['donor_document'])}) "
            f"doou R$ {row['total_donated_cents']/100:,.2f} na eleição de {row['election_year']} para "
            f"{row['candidate_ballot_name']} ({row['candidate_office']} · {row['candidate_party']}) e aparece como "
            f"'{row['partner_role_in_supplier']}' da empresa '{row['supplier_name']}' ({_mask_doc(row['supplier_cnpj'])}), "
            f"que fechou R$ {row['total_contracted_cents']/100:,.2f} em contratos com a '{row['contracting_agency']}' "
            f"(um retorno equivalente a {row['return_multiplier_ratio']} vezes o valor doado na campanha)."
        )
        con.execute(
            """
            INSERT INTO signal (rule_run_id, type, severity, explanation, amount_cents, path_length)
            VALUES (?, 'donor_became_municipal_supplier', 'high', ?, ?, 2)
            """,
            (r1_id, explanation, row["total_contracted_cents"]),
        )

    # -------------------------------------------------------------------------
    # 2. RED FLAG 02: FORNECEDOR MUNICIPAL SANCIONADO NO CEIS / CNEP
    # -------------------------------------------------------------------------
    rf2_rows = [dict(r) for r in con.execute("SELECT * FROM vw_redflag_fornecedor_sancionado").fetchall()]
    cur_r2 = con.execute(
        """
        INSERT INTO rule_run (rule, rule_version, code_commit, params, run_at, rows_generated)
        VALUES ('RF_02_FORNECEDOR_SANCIONADO_CEIS_CNEP', '2.0', ?, ?, ?, ?)
        """,
        (COLLECTOR_VERSION, json.dumps({"registries": ["CEIS", "CNEP"]}), ts, len(rf2_rows)),
    )
    r2_id = int(cur_r2.lastrowid)
    for row in rf2_rows:
        explanation = (
            f"A empresa '{row['supplier_name']}' ({_mask_doc(row['supplier_cnpj'])}) recebeu o Contrato "
            f"{row['contract_number']} no valor de R$ {row['contract_amount_cents']/100:,.2f} ({row['bidding_modality']}) "
            f"junto à '{row['municipal_agency']}' mesmo constando no cadastro nacional de punições ({row['sanction_registry']}): "
            f"'{row['sanction_category']}', com restrição válida de {row['sanction_start_date']} até {row['sanction_end_date']}."
        )
        con.execute(
            """
            INSERT INTO signal (rule_run_id, type, severity, explanation, amount_cents, path_length)
            VALUES (?, 'sanctioned_municipal_supplier', 'high', ?, ?, 1)
            """,
            (r2_id, explanation, row["contract_amount_cents"]),
        )

    # -------------------------------------------------------------------------
    # 3. RED FLAG 03: CONCENTRAÇÃO DE CONTRATOS / ABERTURA RECENTE / ADITIVOS
    # -------------------------------------------------------------------------
    rf3_rows = [
        dict(r)
        for r in con.execute(
            "SELECT * FROM vw_redflag_concentracao_contratos WHERE concentration_alert_type != 'MONITORAMENTO_PADRAO'"
        ).fetchall()
    ]
    cur_r3 = con.execute(
        """
        INSERT INTO rule_run (rule, rule_version, code_commit, params, run_at, rows_generated)
        VALUES ('RF_03_CONCENTRACAO_E_MATURIDADE_CNPJ', '2.0', ?, ?, ?, ?)
        """,
        (COLLECTOR_VERSION, json.dumps({"min_share_pct": 25.0, "min_days_opened": 180}), ts, len(rf3_rows)),
    )
    r3_id = int(cur_r3.lastrowid)
    for row in rf3_rows:
        if row["company_opened_at"] and row["days_from_opening_to_first_contract"] is not None:
            detalhe_abertura = (
                f"aberta em {row['company_opened_at']} ({row['days_from_opening_to_first_contract']} dias antes do 1º contrato), "
                f"com capital social declarado de R$ {(row['share_capital_cents'] or 0)/100:,.2f}"
            )
        else:
            detalhe_abertura = f"com acréscimos/aditivos de {row['additives_growth_pct'] or 0}% sobre o valor inicial"
        explanation = (
            f"A fornecedora '{row['supplier_name']}' ({_mask_doc(row['supplier_cnpj'])}), {detalhe_abertura}, "
            f"acumula R$ {row['sum_current_cents']/100:,.2f} contratados na '{row['agency_name']}' "
            f"({row['agency_concentration_pct']}% do total analisado do órgão)."
        )
        con.execute(
            """
            INSERT INTO signal (rule_run_id, type, severity, explanation, amount_cents, path_length)
            VALUES (?, 'contract_concentration_anomaly', 'medium', ?, ?, 1)
            """,
            (r3_id, explanation, row["sum_current_cents"]),
        )

    # -------------------------------------------------------------------------
    # 4. RED FLAG 04: SÓCIOS EM COMUM ENTRE FORNECEDORES MUNICIPAIS (QSA)
    # -------------------------------------------------------------------------
    rf4_rows = [dict(r) for r in con.execute("SELECT * FROM vw_redflag_socios_em_comum").fetchall()]
    cur_r4 = con.execute(
        """
        INSERT INTO rule_run (rule, rule_version, code_commit, params, run_at, rows_generated)
        VALUES ('RF_04_SOCIOS_EM_COMUM_FORNECEDORES', '2.0', ?, ?, ?, ?)
        """,
        (COLLECTOR_VERSION, json.dumps({"scope": "municipal_contracts_tcesp"}), ts, len(rf4_rows)),
    )
    r4_id = int(cur_r4.lastrowid)
    for row in rf4_rows:
        combined_cents = int(row["company_a_contracts_cents"]) + int(row["company_b_contracts_cents"])
        explanation = (
            f"O mesmo empresário, '{row['shared_partner_name']}' ({row['shared_partner_doc']}), "
            f"aparece como sócio em duas empresas diferentes que prestam serviços ao município: "
            f"'{row['company_a_name']}' ({_mask_doc(row['company_a_cnpj'])}) e "
            f"'{row['company_b_name']}' ({_mask_doc(row['company_b_cnpj'])}), "
            f"que juntas somam R$ {combined_cents/100:,.2f} em contratos locais."
        )
        con.execute(
            """
            INSERT INTO signal (rule_run_id, type, severity, explanation, amount_cents, path_length)
            VALUES (?, 'shared_partner_between_suppliers', 'high', ?, ?, 2)
            """,
            (r4_id, explanation, combined_cents),
        )

    con.commit()

    kpis = dict(con.execute("SELECT * FROM vw_embu_guacu_kpis").fetchone())
    return {
        "kpis": kpis,
        "rf01_doador_fornecedor": rf1_rows,
        "rf02_fornecedor_sancionado": rf2_rows,
        "rf03_concentracao_contratos": rf3_rows,
        "rf04_socios_em_comum": rf4_rows,
        "candidate_supplier_partner_count": len(csp_rows),
        "total_signals_materialized": con.execute("SELECT COUNT(*) FROM signal").fetchone()[0],
    }
