"""Construtor do índice de busca full-text (SQLite FTS5) e detecção de bairros.

Cria a tabela virtual `portal_fts` com tokenizer `unicode61 remove_diacritics 2`
para busca instantânea sem acento sobre Empresas, Sócios/Donos (QSA), Contratos,
Despesas TCE-SP, Emendas Federais, Leis, Projetos da Câmara e Políticos, além de
identificar bairros e localidades de Embu-Guaçu/SP mencionados nos documentos.
"""

from __future__ import annotations

import re
import sqlite3
import unicodedata
from typing import Any
from urllib.parse import quote

# Faixas oficiais de CEP dos Correios de Embu-Guaçu/SP (06900-001 a 06949-999)
CEP_RANGES_EMBU_GUACU: list[tuple[int, int, str]] = [
    (6900050, 6900279, "Centro"),
    (6900280, 6900470, "Jardim Emília"),
    (6900505, 6900535, "Jardim Brasil"),
    (6900971, 6900971, "Cipó-Guaçu (Centro-Cipó)"),
    (6900536, 6900972, "Centro"),
    (6901005, 6901065, "Jardim São Paulo"),
    (6901105, 6901160, "Boa Vista"),
    (6901210, 6901350, "Parque Industrial"),
    (6901410, 6901660, "Jardim das Pacas"),
    (6902020, 6902285, "Chácara Flórida"),
    (6902525, 6902735, "Bonanza"),
    (6903050, 6903425, "Recanto Lagoa Grande"),
    (6905040, 6905830, "Fazenda da Ilha (Interlagos Sul)"),
    (6907100, 6907380, "Itararé (Parque Itararé)"),
    (6907550, 6907800, "Parque Santa Rosa"),
    (6909050, 6909720, "Chácara dos Amigos"),
    (6910520, 6910840, "Flamingo"),
    (6911020, 6911375, "Colibris"),
    (6911405, 6911520, "Itararé (Parque Itararé)"),
    (6911605, 6912180, "Filipinho"),
    (6915020, 6916420, "Congonhal"),
    (6917010, 6919820, "Bairro dos Borges"),
    (6920010, 6920420, "Parque Boa Vista"),
    (6921405, 6921820, "Califórnia"),
    (6928230, 6928865, "Parque São Paulo"),
    (6929370, 6929370, "Recreio (Parque Recreio)"),
    (6929010, 6929970, "Cipó-Guaçu (Centro-Cipó)"),
    (6930010, 6930530, "Jardim Campestre"),
    (6931020, 6931320, "Granjinha"),
    (6931530, 6931870, "Cipozinho"),
    (6933010, 6933890, "Itororó"),
    (6934899, 6934899, "Área Rural de Embu-Guaçu"),
]

# Padrões nominais e logradouros verificados nos Correios de Embu-Guaçu/SP
EMBU_GUACU_NEIGHBORHOODS: list[tuple[str, tuple[str, ...]]] = [
    ("Área Rural de Embu-Guaçu", ("area rural", "zona rural", "infraestrutura basica rural", "patrulha mecanizada")),
    ("Bairro dos Borges", ("bairro dos borges", "estrada dos borges", "dos borges")),
    ("Boa Vista", ("bairro boa vista",)),
    ("Bonanza", ("bonanza", "jardim bonanza")),
    ("Califórnia", ("chacaras california", "bairro california", "california")),
    ("Centro", ("regiao central", "praca da matriz", "coronel luiz tenorio", "rua independ", "centro de embu-guacu", "centro de embu guacu")),
    ("Chácara dos Amigos", ("chacara dos amigos", "estrada dona rosa vieira", "dona rosa vieira")),
    ("Chácara Flórida", ("chacara florida", "bairro florida", "jardim florida")),
    ("Chácara Havaí", ("chacara havai", "havai")),
    ("Cipó-Guaçu (Centro-Cipó)", ("cipo-guacu", "cipo guacu", "centro-cipo", "distrito do cipo", "estrada do cipo", "vila cipo", "antonio adolfo da silva", "cipo")),
    ("Cipozinho", ("cipozinho",)),
    ("Colibris", ("colibris", "carolina de lima gilioli")),
    ("Congonhal", ("congonhal",)),
    ("Fazenda da Ilha (Interlagos Sul)", ("fazenda da ilha", "interlagos sul", "ernesto joao marcelino")),
    ("Filipinho", ("filipinho", "bairro filipinho")),
    ("Flamingo", ("flamingo", "jardim flamingo")),
    ("Gramado", ("bairro gramado", "estrada do gramado")),
    ("Granjinha", ("granjinha", "granjinhas")),
    ("Itararé (Parque Itararé)", ("itarare", "parque itarare")),
    ("Itororó", ("itororo", "rua salvador conceicao")),
    ("Jardim Boa Vista", ("jardim boa vista",)),
    ("Jardim Brasil", ("jardim brasil",)),
    ("Jardim Campestre", ("jardim campestre", "campestre")),
    ("Jardim das Pacas", ("jardim das pacas", "das pacas")),
    ("Jardim Emília", ("jardim emilia", "rua nossa senhora aparecida", "nossa senhora aparecida")),
    ("Jardim Progresso", ("jardim progresso",)),
    ("Jardim Santa Lúcia", ("jardim santa lucia", "santa lucia")),
    ("Jardim São Paulo", ("jardim sao paulo",)),
    ("Martins Fontes", ("martins fontes",)),
    ("Mombaça", ("mombaca",)),
    ("Paiol Velho", ("paiol velho",)),
    ("Parque Alvorada", ("parque alvorada",)),
    ("Parque Boa Vista", ("parque boa vista",)),
    ("Parque Imperial", ("parque imperial",)),
    ("Parque Industrial", ("parque industrial",)),
    ("Parque Santa Rosa", ("parque santa rosa", "santa rosa")),
    ("Parque São Paulo", ("parque sao paulo", "josivaldo jesus da cruz", "joao alves ferreira")),
    ("Paulistinha", ("paulistinha",)),
    ("Ponte Alta", ("ponte alta",)),
    ("Recanto das Vertentes", ("recanto das vertentes", "vertentes")),
    ("Recanto dos Pássaros", ("recanto dos passaros",)),
    ("Recanto Lagoa Grande", ("lagoa grande", "recanto lagoa grande")),
    ("Recreio (Parque Recreio)", ("parque recreio", "bairro recreio", "rua dos golfinhos")),
    ("Santa Rita", ("santa rita", "jardim santa rita", "parque santa rita")),
    ("Sapateiro", ("sapateiro",)),
    ("Sol Nascente", ("sol nascente",)),
    ("Val Flor", ("val flor", "valflor", "jd val flor", "jardim val flor")),
    ("Vale das Fontes", ("vale das fontes",)),
    ("Vale Florido", ("vale florido",)),
    ("Vale Tranquilo", ("vale tranquilo",)),
    ("Vila Cristina", ("vila cristina",)),
    ("Vila Louro", ("vila louro",)),
    ("Vila Santista", ("vila santista",)),
    ("Vila Schunck", ("vila schunck", "schunck")),
]


def _fold(text: str | None) -> str:
    if not text:
        return ""
    norm = unicodedata.normalize("NFKD", str(text))
    plain = "".join(ch for ch in norm if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", plain).strip().lower()


def _detect_by_ceps(text: str | None) -> list[str]:
    if not text:
        return []
    matches = re.findall(r"\b(069\d{2})-?(\d{3})\b", str(text))
    found: list[str] = []
    for p1, p2 in matches:
        num = int(f"{p1}{p2}")
        for start, end, nb in CEP_RANGES_EMBU_GUACU:
            if start <= num <= end:
                if nb not in found:
                    found.append(nb)
                break
    return found


def detect_neighborhoods(text: str | None) -> str:
    folded = _fold(text)
    if not folded:
        return ""
    found: list[str] = _detect_by_ceps(text)
    for canonical, patterns in EMBU_GUACU_NEIGHBORHOODS:
        if canonical in found:
            continue
        for pat in patterns:
            if re.search(rf"\b{re.escape(pat)}\b", folded):
                found.append(canonical)
                break
    return ", ".join(sorted(found, key=lambda s: _fold(s)))


def rebuild_fts_index(con: sqlite3.Connection) -> dict[str, Any]:
    """Recria o índice FTS5 `portal_fts` consolidando todas as entidades do portal."""
    con.execute("DROP TABLE IF EXISTS portal_fts")
    con.execute(
        """
        CREATE VIRTUAL TABLE portal_fts USING fts5(
            entity_type UNINDEXED,
            entity_id UNINDEXED,
            title,
            subtitle,
            body,
            href UNINDEXED,
            amount_cents UNINDEXED,
            year UNINDEXED,
            neighborhood,
            tokenize = 'unicode61 remove_diacritics 2'
        )
        """
    )

    rows_to_insert: list[tuple[Any, ...]] = []

    # 1. Empresas + seus sócios/donos
    partners_by_cnpj: dict[str, list[str]] = {}
    for cnpj, pname, role in con.execute(
        "SELECT cnpj, partner_name, role FROM company_partner"
    ).fetchall():
        partners_by_cnpj.setdefault(cnpj, []).append(f"{pname} ({role})")

    for cid, cnpj, legal_name, trade_name, legal_nature, primary_cnae in con.execute(
        """
        SELECT c.id, c.cnpj, COALESCE(cr.legal_name, c.legal_name), cr.trade_name, cr.legal_nature, cr.primary_cnae
        FROM companies c
        LEFT JOIN company_registry cr ON cr.company_id = c.id
        """
    ).fetchall():
        p_list = partners_by_cnpj.get(cnpj, [])
        body = f"CNPJ {cnpj} {trade_name or ''} {legal_nature or ''} {primary_cnae or ''} Sócios: {'; '.join(p_list)}"
        rows_to_insert.append(
            (
                "company",
                str(cid),
                legal_name or cnpj,
                f"Empresa · CNPJ {cnpj}" + (f" · {len(p_list)} sócio(s)" if p_list else ""),
                body,
                f"/empresas/{cnpj}",
                0,
                0,
                "",
            )
        )

    # 2. Sócios e Donos (QSA) agrupados por nome
    by_partner: dict[str, list[tuple[str, str, str]]] = {}
    for pname, role, cnpj, lname in con.execute(
        """
        SELECT cp.partner_name, cp.role, cp.cnpj, c.legal_name
        FROM company_partner cp
        JOIN companies c ON c.id = cp.company_id
        """
    ).fetchall():
        by_partner.setdefault(pname, []).append((role, cnpj, lname))

    for pname, comps in by_partner.items():
        comp_desc = "; ".join(f"{lname} ({role}, CNPJ {cnpj})" for role, cnpj, lname in comps[:8])
        rows_to_insert.append(
            (
                "partner",
                pname,
                pname,
                f"Sócio / Dono (QSA) em {len(comps)} empresa(s)",
                comp_desc,
                f"/socios/{quote(pname, safe='')}",
                0,
                0,
                "",
            )
        )

    # 3. Contratos Municipais (PNCP / TCE-SP)
    for row in con.execute(
        """
        SELECT id, contract_number, year, agency_name, supplier_cnpj, supplier_name,
               object_description, bidding_modality, current_amount_cents
        FROM municipal_contracts_tcesp
        """
    ).fetchall():
        cid, cnum, yr, agency, scnpj, sname, obj, mod, amt = row
        p_text = "; ".join(partners_by_cnpj.get(scnpj or "", []))
        nb = detect_neighborhoods(obj)
        rows_to_insert.append(
            (
                "contract",
                str(cid),
                f"Contrato {cnum} — {sname}",
                f"{agency} · {mod} · CNPJ {scnpj}",
                f"{obj or ''} {scnpj or ''} {p_text}",
                f"/despesas-contratos?tab=contracts&q={quote(str(cnum), safe='')}",
                int(amt or 0),
                int(yr or 0),
                nb,
            )
        )

    # 4. Despesas TCE-SP (agrupadas por fornecedor + ano + órgão para busca rápida e relevante)
    for row in con.execute(
        """
        SELECT MIN(id), year, agency_name, supplier_name,
               COALESCE(MAX(supplier_cpf_cnpj), MAX(supplier_doc_raw), '') AS doc,
               GROUP_CONCAT(DISTINCT commitment_number) AS commits,
               GROUP_CONCAT(DISTINCT COALESCE(history_description, '')) AS hist,
               SUM(amount_cents) AS total_cents,
               COUNT(*) AS cnt
        FROM municipal_expenses_tcesp
        GROUP BY year, agency_name, supplier_name
        """
    ).fetchall():
        eid, yr, agency, sname, doc, commits, hist, total_cents, cnt = row
        digits = re.sub(r"\D+", "", str(doc or ""))
        cnpj14 = digits if len(digits) == 14 else ""
        p_text = "; ".join(partners_by_cnpj.get(cnpj14, []))
        nb = detect_neighborhoods(hist)
        rows_to_insert.append(
            (
                "expense",
                str(eid),
                f"{sname} ({yr})",
                f"Pagamentos TCE-SP · {agency} · {cnt} lançamento(s)",
                f"{doc} {commits or ''} {(hist or '')[:900]} {p_text}",
                f"/despesas-contratos?tab=expenses&q={quote(str(sname), safe='')}",
                int(total_cents or 0),
                int(yr or 0),
                nb,
            )
        )

    # 5. Dinheiro que Chegou (Emendas / Transferegov)
    for row in con.execute(
        """
        SELECT id, transfer_code, year, parliamentarian_name, public_policy_area,
               object_description, amount_total_cents, status
        FROM municipal_transfers
        """
    ).fetchall():
        tid, code, yr, parl, area, obj, amt, status = row
        nb = detect_neighborhoods(obj)
        rows_to_insert.append(
            (
                "transfer",
                str(tid),
                f"Emenda {code} — {parl}",
                f"Dinheiro que Chegou · {area} · {status}",
                f"{obj or ''} {parl or ''} {area or ''}",
                f"/dinheiro-que-chegou?q={quote(str(code), safe='')}",
                int(amt or 0),
                int(yr or 0),
                nb,
            )
        )

    # 6. Leis Aprovadas (Câmara SAPL)
    for row in con.execute(
        "SELECT id, norma_type, norma_number, year, title, summary FROM municipal_laws"
    ).fetchall():
        lid, ntype, nnum, yr, title, summary = row
        nb = detect_neighborhoods(f"{title} {summary}")
        rows_to_insert.append(
            (
                "law",
                str(lid),
                title,
                f"{ntype} nº {nnum}/{yr} · Câmara Municipal",
                summary or "",
                f"/camara?tab=laws&q={quote(str(nnum), safe='')}",
                0,
                int(yr or 0),
                nb,
            )
        )

    # 7. Projetos e Matérias Legislativas (Câmara SAPL)
    for row in con.execute(
        "SELECT id, matter_type, matter_number, year, title, summary, author_name FROM legislative_matters"
    ).fetchall():
        mid, mtype, mnum, yr, title, summary, author = row
        nb = detect_neighborhoods(f"{title} {summary}")
        rows_to_insert.append(
            (
                "matter",
                str(mid),
                title,
                f"{mtype} nº {mnum}/{yr}" + (f" · Autor: {author}" if author else ""),
                f"{summary or ''} {author or ''}",
                f"/camara?tab=matters&q={quote(str(mnum), safe='')}",
                0,
                int(yr or 0),
                nb,
            )
        )

    # 8. Políticos / Candidaturas (Embu-Guaçu 64033)
    for row in con.execute(
        """
        SELECT person_id, MAX(year) AS last_year, ballot_name, full_name, office, party_abbr, result
        FROM politician_history
        WHERE electoral_unit = '64033'
        GROUP BY person_id
        """
    ).fetchall():
        pid, yr, bname, fname, office, party, result = row
        rows_to_insert.append(
            (
                "politician",
                str(pid),
                bname,
                f"{office} ({party}) · {yr} · {result}",
                f"{fname} {bname} {office} {party}",
                f"/politicos/{pid}",
                0,
                int(yr or 0),
                "",
            )
        )

    # 9. Prefeitos, Vices e Secretários (últimos 8 anos)
    for row in con.execute(
        "SELECT id, person_name, role_title, department_name, mandate_period FROM municipal_administration"
    ).fetchall():
        aid, pname, rtitle, dept, period = row
        rows_to_insert.append(
            (
                "admin",
                str(aid),
                pname,
                f"{rtitle} · {dept} ({period})",
                f"{pname} {rtitle} {dept} {period}",
                "/politicos?tab=gestao",
                0,
                0,
                "",
            )
        )

    con.executemany(
        """
        INSERT INTO portal_fts (
            entity_type, entity_id, title, subtitle, body,
            href, amount_cents, year, neighborhood
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        rows_to_insert,
    )
    con.commit()

    nb_count = con.execute(
        "SELECT COUNT(*) FROM portal_fts WHERE neighborhood != ''"
    ).fetchone()[0]

    return {
        "indexed_documents": len(rows_to_insert),
        "documents_with_neighborhood": int(nb_count),
    }


if __name__ == "__main__":
    import pathlib

    db_file = pathlib.Path(__file__).resolve().parents[2] / "database" / "embu_guacu.db"
    conn = sqlite3.connect(str(db_file))
    try:
        res = rebuild_fts_index(conn)
        print("FTS5 rebuild:", res)
    finally:
        conn.close()

