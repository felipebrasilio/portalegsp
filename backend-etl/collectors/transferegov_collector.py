"""
Coletor em Tempo Real do Transferegov (Transferências Especiais / Emendas Parlamentares).
Consulta a API PostgREST oficial para o Município de Embu-Guaçu/SP
(CNPJ Prefeitura: 46523148000101 | CNPJ Câmara: 50528983000101 | IBGE: 3515103).
"""

from __future__ import annotations

import sqlite3
from collections import defaultdict
from typing import Any

from collectors.http_client import RateLimiter, fetch_json_with_retry
from config import (
    CAMARA_CNPJ,
    IBGE_MUNICIPIO_CODE,
    PREFEITURA_CNPJ,
    TRANSFEREGOV_API_BASE,
)
from provenance_audit import (
    ensure_source_and_parse,
    now_utc_iso,
    register_audit_manifest,
)


def _to_cents(value: Any) -> int:
    """Converte valor numérico em reais (float/str/None) para centavos inteiros."""
    if value is None:
        return 0
    try:
        return int(round(float(value) * 100))
    except (TypeError, ValueError):
        return 0


def _chunked(items: list[int], size: int = 40) -> list[list[int]]:
    """Divide lista de IDs inteiros em lotes para filtros `in.(...)` do PostgREST."""
    return [items[i : i + size] for i in range(0, len(items), size)]


def _fetch_paginated_plans(
    base_url: str,
    cnpjs: tuple[str, ...],
    limiter: RateLimiter,
    page_size: int = 100,
) -> tuple[list[dict[str, Any]], int]:
    """Busca todos os planos de ação paginando via `limit` e `offset`."""
    all_plans: list[dict[str, Any]] = []
    offset = 0
    cnpj_filter = ",".join(cnpjs)
    last_status = 200

    while True:
        url = (
            f"{base_url}/plano_acao_especial"
            f"?cnpj_beneficiario_plano_acao=in.({cnpj_filter})"
            f"&order=id_plano_acao.asc&limit={page_size}&offset={offset}"
        )
        data, _, _, status = fetch_json_with_retry(
            url,
            timeout=20,
            max_retries=2,
            cache_key=f"transferegov_planos_offset_{offset}",
            rate_limiter=limiter,
            allow_legacy_reneg=False,
        )
        last_status = status
        if not isinstance(data, list) or not data:
            break
        all_plans.extend(data)
        if len(data) < page_size:
            break
        offset += page_size

    return all_plans, last_status


def _fetch_by_in_filter(
    base_url: str,
    resource: str,
    column: str,
    ids: list[int],
    limiter: RateLimiter,
) -> list[dict[str, Any]]:
    """Consulta recurso PostgREST em lotes usando filtro `column=in.(id1,id2,...)`."""
    if not ids:
        return []
    rows: list[dict[str, Any]] = []
    unique_ids = sorted(set(ids))
    for idx, batch in enumerate(_chunked(unique_ids, size=40)):
        id_list = ",".join(str(x) for x in batch)
        url = f"{base_url}/{resource}?{column}=in.({id_list})&limit=500"
        data, _, _, _ = fetch_json_with_retry(
            url,
            timeout=20,
            max_retries=2,
            cache_key=f"transferegov_{resource}_batch_{idx}",
            rate_limiter=limiter,
            allow_legacy_reneg=False,
        )
        if isinstance(data, list):
            rows.extend(data)
    return rows


def _format_bank_part(num: Any, dv: Any) -> str | None:
    if num is None or str(num).strip() == "":
        return None
    base = str(num).strip()
    if dv is not None and str(dv).strip() != "":
        return f"{base}-{str(dv).strip()}"
    return base


def run(con: sqlite3.Connection, *, base_url: str = TRANSFEREGOV_API_BASE) -> dict[str, Any]:
    """
    Executa coleta ao vivo no Transferegov e grava em `municipal_transfers`,
    `parliamentary_earmark` e `audit_manifest` com hash SHA-256.
    """
    ts = now_utc_iso()
    limiter = RateLimiter(requests_per_second=2.5)
    cnpjs = (PREFEITURA_CNPJ, CAMARA_CNPJ)

    plans, http_status = _fetch_paginated_plans(base_url, cnpjs, limiter)
    if not plans:
        return {
            "source": "Transferegov",
            "status": "no_records_found",
            "plans_collected": 0,
        }

    plan_ids = [int(p["id_plano_acao"]) for p in plans if p.get("id_plano_acao") is not None]

    # Coleta tabelas relacionadas reais
    executors_raw = _fetch_by_in_filter(base_url, "executor_especial", "id_plano_acao", plan_ids, limiter)
    empenhos_raw = _fetch_by_in_filter(base_url, "empenho_especial", "id_plano_acao", plan_ids, limiter)
    relatorios_raw = _fetch_by_in_filter(base_url, "relatorio_gestao_novo_especial", "id_plano_acao", plan_ids, limiter)

    empenho_ids = [int(e["id_empenho"]) for e in empenhos_raw if e.get("id_empenho") is not None]
    dhs_raw = _fetch_by_in_filter(base_url, "documento_habil_especial", "id_empenho", empenho_ids, limiter)

    dh_ids = [int(d["id_dh"]) for d in dhs_raw if d.get("id_dh") is not None]
    ops_raw = _fetch_by_in_filter(base_url, "ordem_pagamento_ordem_bancaria_especial", "id_dh", dh_ids, limiter)

    # Indexação em memória
    executors_by_plan: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for ex in executors_raw:
        executors_by_plan[int(ex["id_plano_acao"])].append(ex)

    empenhos_by_plan: dict[int, list[dict[str, Any]]] = defaultdict(list)
    empenho_to_plan: dict[int, int] = {}
    for emp in empenhos_raw:
        pid = int(emp["id_plano_acao"])
        empenhos_by_plan[pid].append(emp)
        if emp.get("id_empenho") is not None:
            empenho_to_plan[int(emp["id_empenho"])] = pid

    ops_by_dh: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for op in ops_raw:
        if op.get("id_dh") is not None:
            ops_by_dh[int(op["id_dh"])].append(op)

    dhs_by_plan: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for dh in dhs_raw:
        eid = dh.get("id_empenho")
        if eid is not None and int(eid) in empenho_to_plan:
            dhs_by_plan[empenho_to_plan[int(eid)]].append(dh)

    relatorios_by_plan: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for rel in relatorios_raw:
        if rel.get("id_plano_acao") is not None:
            relatorios_by_plan[int(rel["id_plano_acao"])].append(rel)

    parse_id = ensure_source_and_parse(
        con,
        source_name="Transferegov - Transferências Especiais e Convênios (IBGE 3515103)",
        agency="Ministério da Gestão e da Inovação em Serviços Públicos / CGU",
        source_type="api",
        base_url=f"{base_url}/plano_acao_especial?cnpj_beneficiario_plano_acao=eq.{PREFEITURA_CNPJ}",
        legal_basis="CF/88 Art. 166-A; Lei Federal nº 12.527/2011 (LAI)",
        parser_name="eg.transferegov.live",
        parser_version="2.0.0",
        notes=f"Coleta ao vivo paginada: {len(plans)} planos de ação para Embu-Guaçu.",
    )

    inserted_or_updated = 0
    total_custeio_cents = 0
    total_investimento_cents = 0
    total_paid_cents = 0

    for plan in plans:
        pid = int(plan["id_plano_acao"])
        code = str(plan["codigo_plano_acao"])
        year = int(plan["ano_plano_acao"])
        custeio_cents = _to_cents(plan.get("valor_custeio_plano_acao"))
        invest_cents = _to_cents(plan.get("valor_investimento_plano_acao"))
        total_cents = custeio_cents + invest_cents

        plan_executors = executors_by_plan.get(pid, [])
        plan_empenhos = empenhos_by_plan.get(pid, [])
        plan_dhs = dhs_by_plan.get(pid, [])
        plan_rels = relatorios_by_plan.get(pid, [])

        # Soma valor efetivamente liberado via Documentos Hábeis enviados com sucesso / OB
        paid_cents = 0
        has_ob = False
        for dh in plan_dhs:
            dh_id = int(dh["id_dh"])
            dh_ops = ops_by_dh.get(dh_id, [])
            if dh_ops:
                has_ob = True
            sit_desc = str(dh.get("descricao_situacao_dh") or "").upper()
            if dh_ops or "ENVIADO" in sit_desc or dh.get("situacao_dh") == 3:
                paid_cents += _to_cents(dh.get("valor_dh"))

        # Dados do executor e objeto real da aplicação em Embu-Guaçu
        exec_objects = [
            str(ex.get("objeto_executor")).strip()
            for ex in plan_executors
            if ex.get("objeto_executor") and str(ex.get("objeto_executor")).strip()
        ]
        if exec_objects:
            object_desc = " | ".join(dict.fromkeys(exec_objects))
        else:
            area_txt = plan.get("codigo_descricao_areas_politicas_publicas_plano_acao") or "Área não especificada"
            prog_txt = plan.get("descricao_programacao_orcamentaria_plano_acao")
            object_desc = prog_txt or f"Transferência Especial ({area_txt}) - Aguardando detalhamento de executor."

        first_exec = plan_executors[0] if plan_executors else {}
        executor_cnpj = str(first_exec.get("cnpj_executor") or plan.get("cnpj_beneficiario_plano_acao") or PREFEITURA_CNPJ)
        executor_name = str(first_exec.get("nome_executor") or plan.get("nome_beneficiario_plano_acao") or "MUNICIPIO DE EMBU-GUACU")

        # Garante empresa executora em `companies` se for CNPJ de 14 dígitos
        if len(executor_cnpj) == 14 and executor_cnpj.isdigit():
            con.execute(
                """
                INSERT INTO companies (cnpj, legal_name, kind, created_at)
                VALUES (?, ?, 'public_entity', ?)
                ON CONFLICT(cnpj) DO NOTHING
                """,
                (executor_cnpj, executor_name, ts),
            )

        bank_code = first_exec.get("codigo_banco_executor") or plan.get("codigo_banco_plano_acao")
        bank_name = first_exec.get("nome_banco_executor") or plan.get("nome_banco_plano_acao")
        bank_agency = _format_bank_part(
            first_exec.get("numero_agencia_executor") or plan.get("numero_agencia_plano_acao"),
            first_exec.get("dv_agencia_executor") or plan.get("dv_agencia_plano_acao"),
        )
        bank_account = _format_bank_part(
            first_exec.get("numero_conta_executor") or plan.get("numero_conta_plano_acao"),
            first_exec.get("dv_conta_executor") or plan.get("dv_conta_plano_acao"),
        )

        situacao_base = str(plan.get("situacao_plano_acao") or "EM_ANALISE").strip()
        if paid_cents > 0 and has_ob:
            status_label = f"{situacao_base} / OB EMITIDA"
        elif paid_cents > 0:
            status_label = f"{situacao_base} / RECURSO LIBERADO"
        elif plan_empenhos:
            status_label = f"{situacao_base} / EMPENHADO"
        else:
            status_label = situacao_base

        verify_url = f"{base_url}/plano_acao_especial?id_plano_acao=eq.{pid}"
        combined_payload = {
            "plano_acao": plan,
            "executores": plan_executors,
            "empenhos": plan_empenhos,
            "documentos_habeis": plan_dhs,
            "relatorios_gestao": plan_rels,
        }

        aid, sha = register_audit_manifest(
            con,
            source_agency="Transferegov",
            endpoint_or_url=verify_url,
            entity_type="repasse_federal",
            external_record_id=code,
            payload=combined_payload,
            http_status=http_status,
            is_seed_demo=0,
            collected_at_utc=ts,
        )

        parlamentar = plan.get("nome_parlamentar_emenda_plano_acao") or "Não informado"
        parl_code = str(plan.get("codigo_parlamentar_emenda_plano_acao") or "")
        amend_num = str(plan.get("numero_emenda_parlamentar_plano_acao") or "")
        area = str(plan.get("codigo_descricao_areas_politicas_publicas_plano_acao") or "Não classificada")
        benef_cnpj = str(plan.get("cnpj_beneficiario_plano_acao") or PREFEITURA_CNPJ)
        benef_name = str(plan.get("nome_beneficiario_plano_acao") or "MUNICIPIO DE EMBU-GUACU")

        con.execute(
            """
            INSERT INTO municipal_transfers (
                transfer_code, external_plan_id, year, sphere, transfer_modality,
                origin_program, parliamentarian_name, parliamentarian_code, amendment_number,
                beneficiary_cnpj, beneficiary_name, ibge_code, executor_cnpj, executor_name,
                object_description, public_policy_area, amount_custeio_cents,
                amount_investimento_cents, amount_total_cents, amount_paid_cents,
                status, bank_code, bank_name, bank_agency, bank_account,
                provenance_id, audit_manifest_id, payload_sha256, official_verify_url, collected_at
            )
            VALUES (?, ?, ?, 'FEDERAL', 'Transferência Especial (Emenda Pix)', '0903 - Transferências Especiais', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(transfer_code) DO UPDATE SET
                external_plan_id = excluded.external_plan_id,
                year = excluded.year,
                parliamentarian_name = excluded.parliamentarian_name,
                parliamentarian_code = excluded.parliamentarian_code,
                amendment_number = excluded.amendment_number,
                executor_cnpj = excluded.executor_cnpj,
                executor_name = excluded.executor_name,
                object_description = excluded.object_description,
                public_policy_area = excluded.public_policy_area,
                amount_custeio_cents = excluded.amount_custeio_cents,
                amount_investimento_cents = excluded.amount_investimento_cents,
                amount_total_cents = excluded.amount_total_cents,
                amount_paid_cents = excluded.amount_paid_cents,
                status = excluded.status,
                bank_code = excluded.bank_code,
                bank_name = excluded.bank_name,
                bank_agency = excluded.bank_agency,
                bank_account = excluded.bank_account,
                provenance_id = excluded.provenance_id,
                audit_manifest_id = excluded.audit_manifest_id,
                payload_sha256 = excluded.payload_sha256,
                official_verify_url = excluded.official_verify_url,
                collected_at = excluded.collected_at
            """,
            (
                code, pid, year, parlamentar, parl_code, amend_num,
                benef_cnpj, benef_name, IBGE_MUNICIPIO_CODE, executor_cnpj, executor_name,
                object_desc, area, custeio_cents, invest_cents, total_cents, paid_cents,
                status_label, bank_code, bank_name, bank_agency, bank_account,
                parse_id, aid, sha, verify_url, ts,
            ),
        )

        # Mantém espelho sincronizado em `parliamentary_earmark` (compatibilidade Elosys)
        con.execute(
            """
            INSERT INTO parliamentary_earmark (
                earmark_code, year, earmark_type, author_code, author_name,
                locality, state, municipality, function_name, subfunction_name,
                program_name, action_name, committed_cents, paid_cents, provenance_id, collected_at
            )
            VALUES (?, ?, 'Emenda Individual - Transferências Especiais (RP 6)', ?, ?, 'EMBU-GUAÇU - SP', 'SP', 'EMBU-GUAÇU', ?, 'Transferências Especiais', '0903', ?, ?, ?, ?, ?)
            ON CONFLICT(earmark_code, year, locality) DO UPDATE SET
                author_code = excluded.author_code,
                author_name = excluded.author_name,
                function_name = excluded.function_name,
                action_name = excluded.action_name,
                committed_cents = excluded.committed_cents,
                paid_cents = excluded.paid_cents,
                provenance_id = excluded.provenance_id,
                collected_at = excluded.collected_at
            """,
            (
                code, year, parl_code, parlamentar, area, object_desc,
                total_cents, paid_cents, parse_id, ts,
            ),
        )

        inserted_or_updated += 1
        total_custeio_cents += custeio_cents
        total_investimento_cents += invest_cents
        total_paid_cents += paid_cents

    con.commit()
    return {
        "source": "Transferegov (API Ao Vivo)",
        "status": "success",
        "plans_collected": inserted_or_updated,
        "executors_linked": len(executors_raw),
        "empenhos_linked": len(empenhos_raw),
        "documentos_habeis_linked": len(dhs_raw),
        "ordens_bancarias_linked": len(ops_raw),
        "total_custeio_brl": round(total_custeio_cents / 100.0, 2),
        "total_investimento_brl": round(total_investimento_cents / 100.0, 2),
        "total_disponibilizado_brl": round((total_custeio_cents + total_investimento_cents) / 100.0, 2),
        "total_pago_ob_brl": round(total_paid_cents / 100.0, 2),
    }

