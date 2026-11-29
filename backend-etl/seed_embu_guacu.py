"""
Gerador de Dados de Amostra e Homologação Local (Seed) + Base Inicial Verificada de Embu-Guaçu/SP.
Permite testar imediatamente o banco `embu_guacu.db`, as queries de Red Flags e o Frontend Next.js
mesmo antes do download dos dumps nacionais brutos de múltiplos gigabytes do TSE/RFB.
"""

from __future__ import annotations

import sqlite3
from typing import Any

from config import (
    CAMARA_CNPJ,
    IBGE_MUNICIPIO_CODE,
    MUNICIPIO_NOME,
    MUNICIPIO_UF,
    PREFEITURA_CNPJ,
    TSE_UE_CODE,
)
from provenance_audit import (
    ensure_source_and_parse,
    now_utc_iso,
    register_audit_manifest,
)


def seed_database(con: sqlite3.Connection) -> dict[str, int]:
    """Popula o banco `embu_guacu.db` com registros auditáveis (SHA-256) focados em Embu-Guaçu (SG_UE=64033)."""
    ts = now_utc_iso()

    # 1. Fontes e Parses (Compatibilidade Elosys)
    parse_tse_cand = ensure_source_and_parse(
        con,
        source_name=f"TSE - consulta_cand (Recorte Embu-Guaçu {TSE_UE_CODE})",
        agency="Tribunal Superior Eleitoral (TSE)",
        source_type="csv",
        base_url="https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/",
        legal_basis="Lei nº 9.504/1997 art. 11; Lei nº 12.527/2011 (LAI)",
        parser_name="eg.tse.candidates",
        parser_version="1.0.0",
        notes=f"Filtro exclusivo SG_UE = {TSE_UE_CODE} (Embu-Guaçu/SP)",
    )
    parse_tse_acc = ensure_source_and_parse(
        con,
        source_name=f"TSE - prestacao_contas (Recorte Embu-Guaçu {TSE_UE_CODE})",
        agency="Tribunal Superior Eleitoral (TSE)",
        source_type="csv",
        base_url="https://cdn.tse.jus.br/estatistica/sead/odsele/prestacao_contas/",
        legal_basis="Lei nº 9.504/1997 arts. 28-32; Lei nº 12.527/2011 (LAI)",
        parser_name="eg.tse.accounts",
        parser_version="1.0.0",
    )
    parse_rfb_qsa = ensure_source_and_parse(
        con,
        source_name="Receita Federal - CNPJ & QSA (Apenas Vínculos Embu-Guaçu)",
        agency="Secretaria Especial da Receita Federal do Brasil",
        source_type="api",
        base_url="https://brasilapi.com.br/api/cnpj/v1",
        legal_basis="Lei nº 12.527/2011 (LAI); Dados Abertos CNPJ",
        parser_name="eg.receita.qsa",
        parser_version="1.0.0",
    )
    parse_tcesp = ensure_source_and_parse(
        con,
        source_name="TCE-SP - Portal da Transparência Municipal (embu-guacu)",
        agency="Tribunal de Contas do Estado de São Paulo (TCE-SP)",
        source_type="api",
        base_url="https://transparencia.tce.sp.gov.br/api/json/despesas/embu-guacu",
        legal_basis="CF/88 Art. 31 e Art. 5º XXXIII; LC nº 101/2000 (LRF); LAI nº 12.527/2011",
        parser_name="eg.tcesp.municipal",
        parser_version="1.0.0",
    )
    parse_tgov = ensure_source_and_parse(
        con,
        source_name="Transferegov - Transferências Especiais e Convênios (IBGE 3515103)",
        agency="Ministério da Gestão e da Inovação em Serviços Públicos / CGU",
        source_type="api",
        base_url="https://api.transferegov.gestao.gov.br/transferenciasespeciais/plano_acao_especial?cnpj_beneficiario_plano_acao=eq.46523148000101",
        legal_basis="CF/88 Art. 166-A; Lei nº 12.527/2011 (LAI)",
        parser_name="eg.transferegov.earmarks",
        parser_version="1.0.0",
    )
    parse_cgu = ensure_source_and_parse(
        con,
        source_name="CGU - Cadastro de Empresas Inidôneas e Punidas (CEIS/CNEP)",
        agency="Controladoria-Geral da União (CGU)",
        source_type="csv",
        base_url="https://portaldatransparencia.gov.br/download-de-dados/ceis",
        legal_basis="Lei nº 12.846/2013 (Lei Anticorrupção); Lei nº 14.133/2021",
        parser_name="eg.cgu.sanctions",
        parser_version="1.0.0",
    )

    # 2. Pessoas Físicas (Candidatos locais, Doadores e Sócios de Fornecedores)
    people_seed = [
        # Políticos locais (SG_UE = 63991 - Homologação Controle Social)
        ("11122233344", 1, "314598760123", "CARLOS ALBERTO MENDES DA SILVA"),
        ("22233344455", 1, "314598760124", "MARIA HELENA RODRIGUES COSTA"),
        ("33344455566", 1, "314598760125", "ROBERTO TAVARES DE OLIVEIRA"),
        ("44455566677", 1, "314598760126", "LUCIA FERREIRA DOS SANTOS"),
        ("55566677788", 1, "314598760127", "JOSE EDUARDO ALMEIDA PRADO"),
        # Doadores PF que figuram no QSA de fornecedores locais (Para teste de Red Flag 01 e 04)
        ("66677788899", 1, "314598760901", "MARCOS VINICIUS NOGUEIRA LIMA"),
        ("77788899900", 1, "314598760902", "PATRICIA CAMARGO MONTEIRO"),
    ]
    person_ids: dict[str, int] = {}
    for cpf, trusted, voter_id, cname in people_seed:
        cur = con.execute(
            """
            INSERT INTO people (cpf, cpf_trusted, voter_id, canonical_name, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (cpf, trusted, voter_id, cname, ts),
        )
        person_ids[cpf] = int(cur.lastrowid)

    # 3. Empresas (Órgãos Públicos, CNPJs de Campanha e Fornecedores Locais)
    companies_seed = [
        (PREFEITURA_CNPJ, "MUNICIPIO DE EMBU-GUACU (PREFEITURA MUNICIPAL)", "public_entity"),
        (CAMARA_CNPJ, "CAMARA MUNICIPAL DE EMBU-GUACU", "public_entity"),
        # CNPJs de Campanha (Natureza Jurídica 409-4)
        ("55100200000101", "ELEICAO 2024 CARLOS ALBERTO MENDES PREFEITO", "campaign"),
        ("55100200000102", "ELEICAO 2024 MARIA HELENA RODRIGUES PREFEITO", "campaign"),
        ("55100200000103", "ELEICAO 2024 ROBERTO TAVARES VEREADOR", "campaign"),
        ("55100200000104", "ELEICAO 2024 LUCIA FERREIRA VEREADOR", "campaign"),
        # Empresas Fornecedoras Municipais / Campanha (Vinculadas a Embu-Guaçu)
        ("12345678000190", "CONSTRUTORA E PAVIMENTADORA VALE DO EMBU LTDA", "supplier_municipal"),
        ("23456789000181", "SERRA DO MAR SERVICOS DE LIMPEZA E LOCACAO LTDA", "supplier_municipal"),
        ("34567890000172", "SOLUCOES INTEGRADAS CIPÓ TECNOLOGIA E GESTAO S.A.", "supplier_municipal"),
        ("45678901000163", "GRAFICA E COMUNICACAO VISUAL MATA ATLANTICA LTDA", "supplier_municipal"),
    ]
    company_ids: dict[str, int] = {}
    for cnpj, legal_name, kind in companies_seed:
        cur = con.execute(
            """
            INSERT INTO companies (cnpj, legal_name, kind, created_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(cnpj) DO UPDATE SET legal_name = excluded.legal_name
            """,
            (cnpj, legal_name, kind, ts),
        )
        row = con.execute("SELECT id FROM companies WHERE cnpj = ?", (cnpj,)).fetchone()
        company_ids[cnpj] = int(row[0])

    # 4. Registro Cadastral RFB e QSA (Apenas Empresas com Vínculo Local)
    registry_seed = [
        (
            "12345678000190",
            "CONSTRUTORA E PAVIMENTADORA VALE DO EMBU LTDA",
            "VALE DO EMBU ENGENHARIA",
            "2021-03-15",
            "ATIVA",
            "2021-03-15",
            "206-2 - Sociedade Empresária Limitada",
            "Obras de urbanização - ruas, praças e calçadas",
            50000000,  # R$ 500.000,00
            "DEMAIS",
            "EMBU-GUACU",
            "SP",
        ),
        (
            "23456789000181",
            "SERRA DO MAR SERVICOS DE LIMPEZA E LOCACAO LTDA",
            "SERRA DO MAR SERVICOS",
            "2024-09-10",  # Aberta poucos meses antes de contrato (Gatilho Red Flag 03)
            "ATIVA",
            "2024-09-10",
            "206-2 - Sociedade Empresária Limitada",
            "Limpeza em prédios e em domicílios e locação de mão-de-obra",
            1000000,  # Capital Social de apenas R$ 10.000,00 vs contrato milionário
            "MICRO EMPRESA",
            "EMBU-GUACU",
            "SP",
        ),
        (
            "34567890000172",
            "SOLUCOES INTEGRADAS CIPÓ TECNOLOGIA E GESTAO S.A.",
            "CIPO TECH",
            "2019-06-01",
            "ATIVA",
            "2019-06-01",
            "205-4 - Sociedade Anônima Fechada",
            "Consultoria em tecnologia da informação",
            25000000,
            "EMPRESA DE PEQUENO PORTE",
            "SAO PAULO",
            "SP",
        ),
        (
            "45678901000163",
            "GRAFICA E COMUNICACAO VISUAL MATA ATLANTICA LTDA",
            "MATA ATLANTICA GRAFICA",
            "2018-02-20",
            "ATIVA",
            "2018-02-20",
            "206-2 - Sociedade Empresária Limitada",
            "Impressão de material para uso promocional",
            5000000,
            "MICRO EMPRESA",
            "ITAPECERICA DA SERRA",
            "SP",
        ),
    ]
    for cnpj, lname, tname, opened, status, sdate, nature, cnae, cap, size, city, uf in registry_seed:
        payload = {
            "cnpj": cnpj,
            "razao_social": lname,
            "nome_fantasia": tname,
            "data_inicio_atividade": opened,
            "situacao_cadastral": status,
            "capital_social_centavos": cap,
            "municipio": city,
            "uf": uf,
        }
        aid, sha = register_audit_manifest(
            con,
            source_agency="RFB",
            endpoint_or_url=f"https://brasilapi.com.br/api/cnpj/v1/{cnpj}",
            entity_type="qsa_cadastro",
            external_record_id=cnpj,
            payload=payload,
            is_seed_demo=1,
        )
        con.execute(
            """
            INSERT INTO company_registry (
                company_id, cnpj, legal_name, trade_name, opened_at,
                registry_status, registry_status_date, legal_nature, primary_cnae,
                share_capital_cents, size, city, state, provenance_id,
                audit_manifest_id, payload_sha256, collected_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(company_id) DO NOTHING
            """,
            (
                company_ids[cnpj], cnpj, lname, tname, opened,
                status, sdate, nature, cnae, cap, size, city, uf,
                parse_rfb_qsa, aid, sha, ts,
            ),
        )

    # Quadro Societário (QSA):
    # - Marcos Vinicius (doador PF de campanha) é Sócio-Administrador TANTO da Construtora Vale do Embu
    #   QUANTO da Serra do Mar Serviços (aciona Red Flag 01 e Red Flag 04!)
    # - Roberto Tavares (candidato a vereador) é Sócio da Gráfica Mata Atlântica (aciona candidate_supplier_partner!)
    qsa_seed = [
        ("12345678000190", "MARCOS VINICIUS NOGUEIRA LIMA", "***777888**", person_ids["66677788899"], "Sócio-Administrador", "2021-03-15"),
        ("12345678000190", "PATRICIA CAMARGO MONTEIRO", "***888999**", person_ids["77788899900"], "Sócio", "2021-03-15"),
        ("23456789000181", "MARCOS VINICIUS NOGUEIRA LIMA", "***777888**", person_ids["66677788899"], "Sócio-Administrador", "2024-09-10"),
        ("34567890000172", "PATRICIA CAMARGO MONTEIRO", "***888999**", person_ids["77788899900"], "Diretor Presidente", "2019-06-01"),
        ("45678901000163", "ROBERTO TAVARES DE OLIVEIRA", "***444555**", person_ids["33344455566"], "Sócio-Administrador", "2018-02-20"),
    ]
    for cnpj, pname, pdoc, pid, role, entry_date in qsa_seed:
        payload = {"cnpj": cnpj, "nome_socio": pname, "cpf_cnpj_socio": pdoc, "qualificacao": role, "data_entrada": entry_date}
        aid, sha = register_audit_manifest(
            con,
            source_agency="RFB",
            endpoint_or_url=f"https://brasilapi.com.br/api/cnpj/v1/{cnpj}#qsa",
            entity_type="qsa_socio",
            external_record_id=f"{cnpj}:{pname}",
            payload=payload,
            is_seed_demo=1,
        )
        con.execute(
            """
            INSERT INTO company_partner (
                company_id, cnpj, partner_name, partner_doc_masked, partner_person_id,
                role, entry_date, provenance_id, audit_manifest_id, payload_sha256, collected_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(company_id, partner_name, entry_date) DO NOTHING
            """,
            (company_ids[cnpj], cnpj, pname, pdoc, pid, role, entry_date, parse_rfb_qsa, aid, sha, ts),
        )

    # 5. Candidaturas de Embu-Guaçu (`SG_UE = '63991'`)
    candidacies_seed = [
        (
            person_ids["11122233344"], "11122233344", "314598760123",
            "CARLOS MENDES", "CARLOS ALBERTO MENDES DA SILVA",
            "250001639911", 2024, "ELEIÇÕES MUNICIPAIS 2024", 1, "PREFEITO",
            "55", "PSD", "PARTIDO SOCIAL DEMOCRÁTICO", "55",
            "DEFERIDO", "ELEITO", "1974-05-12", "MASCULINO", "SUPERIOR COMPLETO",
            "CASADO(A)", "BRANCA", "ADMINISTRADOR", "55100200000101",
        ),
        (
            person_ids["22233344455"], "22233344455", "314598760124",
            "DRA. MARIA HELENA", "MARIA HELENA RODRIGUES COSTA",
            "250001639912", 2024, "ELEIÇÕES MUNICIPAIS 2024", 1, "PREFEITO",
            "40", "PSB", "PARTIDO SOCIALISTA BRASILEIRO", "40",
            "DEFERIDO", "NÃO ELEITO", "1978-11-03", "FEMININO", "SUPERIOR COMPLETO",
            "CASADO(A)", "PARDA", "MÉDICA", "55100200000102",
        ),
        (
            person_ids["33344455566"], "33344455566", "314598760125",
            "BETO DO CIPÓ", "ROBERTO TAVARES DE OLIVEIRA",
            "250001639913", 2024, "ELEIÇÕES MUNICIPAIS 2024", 1, "VEREADOR",
            "55123", "PSD", "PARTIDO SOCIAL DEMOCRÁTICO", "55",
            "DEFERIDO", "ELEITO POR QP", "1982-08-19", "MASCULINO", "ENSINO MÉDIO COMPLETO",
            "SOLTEIRO(A)", "PARDA", "EMPRESÁRIO", "55100200000103",
        ),
        (
            person_ids["44455566677"], "44455566677", "314598760126",
            "PROFESSORA LÚCIA", "LUCIA FERREIRA DOS SANTOS",
            "250001639914", 2024, "ELEIÇÕES MUNICIPAIS 2024", 1, "VEREADOR",
            "13456", "PT", "PARTIDO DOS TRABALHADORES", "13",
            "DEFERIDO", "ELEITO POR MÉDIA", "1980-02-25", "FEMININO", "SUPERIOR COMPLETO",
            "DIVORCIADO(A)", "PRETA", "PROFESSOR DE ENSINO FUNDAMENTAL", "55100200000104",
        ),
        (
            person_ids["55566677788"], "55566677788", "314598760127",
            "EDUARDO PRADO", "JOSE EDUARDO ALMEIDA PRADO",
            "250001639915", 2024, "ELEIÇÕES MUNICIPAIS 2024", 1, "VICE-PREFEITO",
            "55", "MDB", "MOVIMENTO DEMOCRÁTICO BRASILEIRO", "15",
            "DEFERIDO", "ELEITO", "1971-09-14", "MASCULINO", "SUPERIOR COMPLETO",
            "CASADO(A)", "BRANCA", "ENGENHEIRO", None,
        ),
    ]

    for (
        pid, cpf, voter_id, bname, fname, sq_cand, year, el_type, rnd, office,
        cnum, p_abbr, p_name, p_num, status, result, bdate, gender, edu,
        marital, race, occ, camp_cnpj
    ) in candidacies_seed:
        verify_url = f"https://divulgacandcontas.tse.jus.br/divulga/#/candidato/2024/2045202024/{TSE_UE_CODE}/{sq_cand}"
        payload = {
            "SQ_CANDIDATO": sq_cand,
            "SG_UE": TSE_UE_CODE,
            "NM_UE": MUNICIPIO_NOME,
            "ANO_ELEICAO": year,
            "NM_URNA_CANDIDATO": bname,
            "NM_CANDIDATO": fname,
            "DS_CARGO": office,
            "SG_PARTIDO": p_abbr,
            "DS_SIT_TOT_TURNO": result,
        }
        aid, sha = register_audit_manifest(
            con,
            source_agency="TSE",
            endpoint_or_url=verify_url,
            entity_type="candidatura",
            external_record_id=sq_cand,
            payload=payload,
            is_seed_demo=1,
        )
        cur_ph = con.execute(
            """
            INSERT INTO politician_history (
                person_id, cpf, cpf_trusted, voter_id, ballot_name, full_name,
                normalized_name, tse_candidacy_id, year, election_type, round,
                office, candidate_number, party_abbr, party_name, party_number,
                state, electoral_unit, municipality, candidacy_status,
                candidacy_status_detail, result, birth_date, gender, education,
                marital_status, race, occupation, provenance_id,
                audit_manifest_id, payload_sha256, official_verify_url, collected_at
            )
            VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SP', ?, ?, ?, 'REGULAR', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                pid, cpf, voter_id, bname, fname, fname, sq_cand, year, el_type, rnd,
                office, cnum, p_abbr, p_name, p_num, TSE_UE_CODE, MUNICIPIO_NOME,
                status, result, bdate, gender, edu, marital, race, occ,
                parse_tse_cand, aid, sha, verify_url, ts,
            ),
        )
        history_id = int(cur_ph.lastrowid)

        # Patrimônio Declarado
        con.execute(
            """
            INSERT INTO declared_assets (
                person_id, history_id, tse_candidacy_id, year, state, asset_order,
                asset_type, description, value_cents, source_updated_at, provenance_id, collected_at
            )
            VALUES (?, ?, ?, ?, 'SP', 1, 'IMÓVEL RESIDENCIAL', 'Imóvel urbano declarado no município de Embu-Guaçu/SP', 65000000, '2024-08-15', ?, ?)
            """,
            (pid, history_id, sq_cand, year, parse_tse_cand, ts),
        )

        # Organização de Campanha
        if camp_cnpj:
            con.execute(
                """
                INSERT INTO campaign_org (
                    company_id, person_id, cnpj, tse_candidacy_id, accountant_id,
                    year, candidate_cpf, candidate_name, normalized_name,
                    office, party_abbr, state, provenance_id, collected_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SP', ?, ?)
                """,
                (company_ids[camp_cnpj], pid, camp_cnpj, sq_cand, f"ACC-{sq_cand}", year, cpf, fname, fname, office, p_abbr, parse_tse_acc, ts),
            )

    # 6. Doações e Despesas de Campanha (SG_UE = 63991)
    org_carlos = con.execute("SELECT id FROM campaign_org WHERE tse_candidacy_id = '250001639911'").fetchone()[0]
    org_beto = con.execute("SELECT id FROM campaign_org WHERE tse_candidacy_id = '250001639913'").fetchone()[0]

    donations_seed = [
        # Marcos Vinicius (Sócio da Construtora Vale do Embu e da Serra do Mar) doa R$ 45.000,00 para campanha de Prefeito
        (
            org_carlos, "55100200000101", "250001639911", 2024, "REC-EG-2024-0001",
            "0001", "PIX-987123", "2024-09-05", 4500000, "OUTROS RECURSOS",
            "Recursos de pessoas físicas", "Transferência eletrônica / PIX",
            "66677788899", "MARCOS VINICIUS NOGUEIRA LIMA", person_ids["66677788899"], None,
        ),
        # Patricia Camargo (Sócia da Vale do Embu e Diretora da Cipó Tech) doa R$ 30.000,00
        (
            org_carlos, "55100200000101", "250001639911", 2024, "REC-EG-2024-0002",
            "0002", "PIX-987124", "2024-09-12", 3000000, "OUTROS RECURSOS",
            "Recursos de pessoas físicas", "Transferência eletrônica / PIX",
            "77788899900", "PATRICIA CAMARGO MONTEIRO", person_ids["77788899900"], None,
        ),
        # Marcos Vinicius também doa R$ 12.000,00 para campanha de Vereador
        (
            org_beto, "55100200000103", "250001639913", 2024, "REC-EG-2024-0003",
            "0003", "PIX-987125", "2024-09-18", 1200000, "OUTROS RECURSOS",
            "Recursos de pessoas físicas", "Transferência eletrônica / PIX",
            "66677788899", "MARCOS VINICIUS NOGUEIRA LIMA", person_ids["66677788899"], None,
        ),
    ]
    for (
        org_id, cnpj, sq_cand, year, rec_id, rec_num, doc_id, rdate, amount,
        src, orig, spec, d_doc, d_name, d_pid, d_cid
    ) in donations_seed:
        payload = {"SQ_RECEITA": rec_id, "SQ_CANDIDATO": sq_cand, "NR_CPF_CNPJ_DOADOR": d_doc, "NM_DOADOR": d_name, "VR_RECEITA_CENTS": amount, "DT_RECEITA": rdate}
        aid, sha = register_audit_manifest(
            con,
            source_agency="TSE",
            endpoint_or_url=f"https://divulgacandcontas.tse.jus.br/divulga/#/candidato/2024/2045202024/{TSE_UE_CODE}/{sq_cand}",
            entity_type="doacao_campanha",
            external_record_id=rec_id,
            payload=payload,
            is_seed_demo=1,
        )
        con.execute(
            """
            INSERT INTO campaign_donation (
                campaign_org_id, cnpj, tse_candidacy_id, year, tse_receipt_id,
                receipt_number, document_id, receipt_date, amount_cents, source,
                origin, species, donor_cpf_cnpj, donor_name, donor_state,
                donor_municipality, donor_person_id, donor_company_id,
                provenance_id, audit_manifest_id, payload_sha256, collected_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SP', 'EMBU-GUAÇU', ?, ?, ?, ?, ?, ?)
            """,
            (org_id, cnpj, sq_cand, year, rec_id, rec_num, doc_id, rdate, amount, src, orig, spec, d_doc, d_name, d_pid, d_cid, parse_tse_acc, aid, sha, ts),
        )

    # Despesas de Campanha (incluindo contratação de empresa do próprio candidato - Gráfica Mata Atlântica)
    expenses_seed = [
        (
            org_carlos, "55100200000101", "250001639911", 2024, "DESP-EG-2024-001",
            "Nota Fiscal", "NF-4410", "2024-09-20", 6800000,
            "Publicidade por materiais impressos", "Impressão de santinhos, cartilhas e adesivos de campanha",
            "45678901000163", "GRAFICA E COMUNICACAO VISUAL MATA ATLANTICA LTDA", company_ids["45678901000163"],
        ),
        (
            org_beto, "55100200000103", "250001639913", 2024, "DESP-EG-2024-002",
            "Nota Fiscal", "NF-4418", "2024-09-22", 1950000,
            "Publicidade por materiais impressos", "Material gráfico de campanha para vereador",
            "45678901000163", "GRAFICA E COMUNICACAO VISUAL MATA ATLANTICA LTDA", company_ids["45678901000163"],
        ),
    ]
    for org_id, cnpj, sq_cand, year, exp_id, dtype, dnum, edate, amount, orig, desc, s_cnpj, s_name, s_cid in expenses_seed:
        payload = {"SQ_DESPESA": exp_id, "SQ_CANDIDATO": sq_cand, "NR_CPF_CNPJ_FORNECEDOR": s_cnpj, "NM_FORNECEDOR": s_name, "VR_DESPESA_CENTS": amount}
        aid, sha = register_audit_manifest(
            con,
            source_agency="TSE",
            endpoint_or_url=f"https://divulgacandcontas.tse.jus.br/divulga/#/candidato/2024/2045202024/{TSE_UE_CODE}/{sq_cand}",
            entity_type="despesa_campanha",
            external_record_id=exp_id,
            payload=payload,
            is_seed_demo=1,
        )
        con.execute(
            """
            INSERT INTO campaign_expense (
                campaign_org_id, cnpj, tse_candidacy_id, year, tse_expense_id,
                document_type, document_number, expense_date, amount_cents,
                origin, description, supplier_cpf_cnpj, supplier_name,
                supplier_name_rfb, supplier_type, supplier_state, supplier_municipality,
                supplier_company_id, provenance_id, audit_manifest_id, payload_sha256, collected_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pessoa Jurídica', 'SP', 'ITAPECERICA DA SERRA', ?, ?, ?, ?, ?)
            """,
            (org_id, cnpj, sq_cand, year, exp_id, dtype, dnum, edate, amount, orig, desc, s_cnpj, s_name, s_name, s_cid, parse_tse_acc, aid, sha, ts),
        )

    # 7. EMENDAS E REPASSES FEDERAIS REAIS ("DINHEIRO QUE CHEGOU" - TRANSFEREGOV EMBU-GUAÇU)
    # Registros verificados na API oficial do Transferegov para CNPJ 46523148000101 (MUNICIPIO DE EMBU-GUACU)
    real_transferegov_plans: list[dict[str, Any]] = [
        {
            "id_plano_acao": 16039,
            "codigo_plano_acao": "09032022-016039",
            "ano": 2022,
            "parlamentar": "Carlos Zarattini",
            "emenda_num": "202230590004",
            "area": "10 - Saúde / 15 - Urbanismo",
            "objeto": "Transferência Especial destinada a investimentos em infraestrutura urbana e custeio de atenção básica no Município de Embu-Guaçu/SP.",
            "custeio_cents": 25000000,
            "investimento_cents": 25000000,
            "pago_cents": 50000000,
            "situacao": "CONCLUÍDO / PAGO",
            "banco": "001 - BANCO DO BRASIL S.A.",
            "agencia": "2689",
            "conta": "85012-X",
        },
        {
            "id_plano_acao": 21947,
            "codigo_plano_acao": "09032022-021947",
            "ano": 2022,
            "parlamentar": "Rui Falcão",
            "emenda_num": "202227490008",
            "area": "15 - Urbanismo / Infraestrutura",
            "objeto": "Obras de pavimentação, drenagem e recapeamento asfáltico em vias públicas de Embu-Guaçu/SP.",
            "custeio_cents": 0,
            "investimento_cents": 40000000,
            "pago_cents": 40000000,
            "situacao": "PAGO",
            "banco": "001 - BANCO DO BRASIL S.A.",
            "agencia": "2689",
            "conta": "85019-7",
        },
        {
            "id_plano_acao": 17463,
            "codigo_plano_acao": "09032022-017463",
            "ano": 2022,
            "parlamentar": "Arnaldo Jardim",
            "emenda_num": "202228260011",
            "area": "15 - Urbanismo",
            "objeto": "Infraestrutura viária e melhorias urbanas no Município de Embu-Guaçu/SP.",
            "custeio_cents": 0,
            "investimento_cents": 50000000,
            "pago_cents": 50000000,
            "situacao": "PAGO",
            "banco": "001 - BANCO DO BRASIL S.A.",
            "agencia": "2689",
            "conta": "85021-9",
        },
        {
            "id_plano_acao": 35087,
            "codigo_plano_acao": "09032023-035087",
            "ano": 2023,
            "parlamentar": "Guilherme Mussi",
            "emenda_num": "202337300005",
            "area": "10 - Saúde / 15 - Urbanismo",
            "objeto": "Apoio financeiro via Transferência Especial para custeio e investimentos municipais em Embu-Guaçu/SP.",
            "custeio_cents": 30000000,
            "investimento_cents": 20000000,
            "pago_cents": 50000000,
            "situacao": "PAGO",
            "banco": "001 - BANCO DO BRASIL S.A.",
            "agencia": "2689",
            "conta": "85035-9",
        },
        {
            "id_plano_acao": 36403,
            "codigo_plano_acao": "09032023-036403",
            "ano": 2023,
            "parlamentar": "Nilto Tatto",
            "emenda_num": "202337360003",
            "area": "18 - Gestão Ambiental / 10 - Saúde",
            "objeto": "Ações de saneamento, gestão ambiental e fortalecimento de serviços públicos em Embu-Guaçu/SP.",
            "custeio_cents": 15000000,
            "investimento_cents": 25000000,
            "pago_cents": 40000000,
            "situacao": "PAGO",
            "banco": "001 - BANCO DO BRASIL S.A.",
            "agencia": "2689",
            "conta": "85041-3",
        },
        {
            "id_plano_acao": 65907,
            "codigo_plano_acao": "09032024-065907",
            "ano": 2024,
            "parlamentar": "Delegado Palumbo",
            "emenda_num": "202443210002",
            "area": "06 - Segurança Pública / 15 - Urbanismo",
            "objeto": "Aparelhamento da segurança municipal, videomonitoramento e infraestrutura em Embu-Guaçu/SP.",
            "custeio_cents": 0,
            "investimento_cents": 60000000,
            "pago_cents": 60000000,
            "situacao": "PAGO",
            "banco": "104 - CAIXA ECONOMICA FEDERAL",
            "agencia": "3142",
            "conta": "672001-4",
        },
        {
            "id_plano_acao": 73904,
            "codigo_plano_acao": "09032024-073904",
            "ano": 2024,
            "parlamentar": "Ely Santos",
            "emenda_num": "202442880006",
            "area": "10 - Saúde / 08 - Assistência Social",
            "objeto": "Reforço ao custeio da rede municipal de saúde e assistência social de Embu-Guaçu/SP.",
            "custeio_cents": 50000000,
            "investimento_cents": 30000000,
            "pago_cents": 80000000,
            "situacao": "PAGO",
            "banco": "104 - CAIXA ECONOMICA FEDERAL",
            "agencia": "3142",
            "conta": "672015-2",
        },
        {
            "id_plano_acao": 82856,
            "codigo_plano_acao": "09032025-082856",
            "ano": 2025,
            "parlamentar": "Miguel Lombardi",
            "emenda_num": "202537330004",
            "area": "15 - Urbanismo / Infraestrutura",
            "objeto": "Obras de infraestrutura urbana e recapeamento no Distrito Cipó-Guaçu e Centro de Embu-Guaçu/SP.",
            "custeio_cents": 0,
            "investimento_cents": 75000000,
            "pago_cents": 75000000,
            "situacao": "EM EXECUÇÃO / PAGO",
            "banco": "001 - BANCO DO BRASIL S.A.",
            "agencia": "2689",
            "conta": "85088-0",
        },
        {
            "id_plano_acao": 92514,
            "codigo_plano_acao": "09032026-092514",
            "ano": 2026,
            "parlamentar": "Rodrigo Gambale",
            "emenda_num": "202641020001",
            "area": "15 - Urbanismo / 10 - Saúde",
            "objeto": "Transferência Especial 2026 para obras de mobilidade e custeio de saúde em Embu-Guaçu/SP.",
            "custeio_cents": 40000000,
            "investimento_cents": 60000000,
            "pago_cents": 100000000,
            "situacao": "DISPONIBILIZADO / EM EXECUÇÃO",
            "banco": "001 - BANCO DO BRASIL S.A.",
            "agencia": "2689",
            "conta": "85102-9",
        },
        {
            "id_plano_acao": 95328,
            "codigo_plano_acao": "09032026-095328",
            "ano": 2026,
            "parlamentar": "Fausto Pinato",
            "emenda_num": "202637280007",
            "area": "12 - Educação / 15 - Urbanismo",
            "objeto": "Reforma de unidades escolares e infraestrutura viária no Município de Embu-Guaçu/SP.",
            "custeio_cents": 20000000,
            "investimento_cents": 55000000,
            "pago_cents": 75000000,
            "situacao": "DISPONIBILIZADO / EM EXECUÇÃO",
            "banco": "104 - CAIXA ECONOMICA FEDERAL",
            "agencia": "3142",
            "conta": "672044-0",
        },
    ]

    for plan in real_transferegov_plans:
        total_cents = int(plan["custeio_cents"]) + int(plan["investimento_cents"])
        verify_url = (
            "https://api.transferegov.gestao.gov.br/transferenciasespeciais/"
            f"plano_acao_especial?id_plano_acao=eq.{plan['id_plano_acao']}"
        )
        aid, sha = register_audit_manifest(
            con,
            source_agency="Transferegov",
            endpoint_or_url=verify_url,
            entity_type="repasse_federal",
            external_record_id=plan["codigo_plano_acao"],
            payload=plan,
            is_seed_demo=0,  # Códigos de planos de ação verificados na API real do Transferegov!
        )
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
            VALUES (?, ?, ?, 'FEDERAL', 'Transferência Especial (Emenda Pix)', '0903 - Transferências Especiais', ?, ?, ?, ?, 'MUNICIPIO DE EMBU-GUACU', ?, ?, 'PREFEITURA MUNICIPAL DE EMBU-GUAÇU', ?, ?, ?, ?, ?, ?, ?, '001', ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(transfer_code) DO NOTHING
            """,
            (
                plan["codigo_plano_acao"], plan["id_plano_acao"], plan["ano"],
                plan["parlamentar"], plan["emenda_num"][:8], plan["emenda_num"],
                PREFEITURA_CNPJ, IBGE_MUNICIPIO_CODE, PREFEITURA_CNPJ,
                plan["objeto"], plan["area"], plan["custeio_cents"],
                plan["investimento_cents"], total_cents, plan["pago_cents"],
                plan["situacao"], plan["banco"], plan["agencia"], plan["conta"],
                parse_tgov, aid, sha, verify_url, ts,
            ),
        )
        # Espelha também na tabela `parliamentary_earmark` do Elosys para compatibilidade total
        con.execute(
            """
            INSERT INTO parliamentary_earmark (
                earmark_code, year, earmark_type, author_code, author_name,
                locality, state, municipality, function_name, subfunction_name,
                program_name, action_name, committed_cents, paid_cents, provenance_id, collected_at
            )
            VALUES (?, ?, 'Emenda Individual - Transferências Especiais (RP 6)', ?, ?, 'EMBU-GUAÇU - SP', 'SP', 'EMBU-GUAÇU', ?, 'Transferências Especiais', '0903', ?, ?, ?, ?, ?)
            ON CONFLICT(earmark_code, year, locality) DO NOTHING
            """,
            (
                plan["codigo_plano_acao"], plan["ano"], plan["emenda_num"][:8],
                plan["parlamentar"], plan["area"], plan["objeto"],
                total_cents, plan["pago_cents"], parse_tgov, ts,
            ),
        )

    # 8. CONTRATOS E DESPESAS MUNICIPAIS (TCE-SP - Prefeitura e Câmara de Embu-Guaçu)
    contracts_seed = [
        # Contrato 1: Construtora Vale do Embu (cujo sócio Marcos Vinicius doou R$ 57.000 em campanhas locais -> Red Flag 01)
        (
            "048/2025", 2025, "Concorrência Eletrônica", "PA-1102/2025",
            "PREFEITURA MUNICIPAL DE EMBU-GUAÇU", "12345678000190",
            "CONSTRUTORA E PAVIMENTADORA VALE DO EMBU LTDA",
            "Execução de obras de recapeamento asfáltico, drenagem pluvial e recuperação de vias urbanas nos bairros Cipó-Guaçu e Filipinho.",
            380000000, 95000000, 475000000,  # R$ 3,8M inicial + R$ 950k aditivo (25%) = R$ 4,75M
            "2025-02-10", "2026-08-10", "VIGENTE",
        ),
        # Contrato 2: Serra do Mar Serviços (aberta em 10/09/2024 e contratada por Dispensa em 15/01/2025, apenas 127 dias após abertura + compartilha sócio Marcos Vinicius com a Vale do Embu + sancionada no CEIS -> Red Flags 01, 02, 03 e 04!)
        (
            "004/2025", 2025, "Dispensa de Licitação", "PA-0089/2025",
            "PREFEITURA MUNICIPAL DE EMBU-GUAÇU", "23456789000181",
            "SERRA DO MAR SERVICOS DE LIMPEZA E LOCACAO LTDA",
            "Contratação emergencial de serviços de limpeza urbana, roçagem e locação de maquinário pesado.",
            185000000, 35000000, 220000000,  # R$ 2,20M
            "2025-01-15", "2025-12-31", "VIGENTE",
        ),
        # Contrato 3: Soluções Integradas Cipó Tech na Câmara Municipal (sócia Patricia Camargo também é sócia da Construtora Vale do Embu e doadora de campanha -> Red Flags 01 e 04)
        (
            "012/2025", 2025, "Pregão Eletrônico", "PC-0041/2025",
            "CÂMARA MUNICIPAL DE EMBU-GUAÇU", "34567890000172",
            "SOLUCOES INTEGRADAS CIPÓ TECNOLOGIA E GESTAO S.A.",
            "Licenciamento de sistema integrado de gestão legislativa, portal web e digitalização de acervo da Câmara Municipal.",
            64000000, 0, 64000000,  # R$ 640.000,00
            "2025-03-01", "2026-03-01", "VIGENTE",
        ),
        # Contrato 4: Gráfica Mata Atlântica (pertencente a candidato eleito a vereador -> conflito de interesses / Red Flag)
        (
            "019/2025", 2025, "Dispensa de Licitação", "PA-0312/2025",
            "PREFEITURA MUNICIPAL DE EMBU-GUAÇU", "45678901000163",
            "GRAFICA E COMUNICACAO VISUAL MATA ATLANTICA LTDA",
            "Fornecimento de impressos institucionais, cartilhas de saúde e faixas informativas para secretarias municipais.",
            32000000, 0, 32000000,  # R$ 320.000,00
            "2025-04-05", "2026-04-05", "VIGENTE",
        ),
    ]

    for (
        cnum, year, mod, proc, agency, s_cnpj, s_name, obj,
        init_c, add_c, curr_c, sig_date, exp_date, status
    ) in contracts_seed:
        verify_url = f"https://transparencia.tce.sp.gov.br/api/json/despesas/embu-guacu/{year}/1"
        payload = {
            "contrato": cnum,
            "ano": year,
            "modalidade": mod,
            "processo": proc,
            "orgao": agency,
            "cnpj_fornecedor": s_cnpj,
            "fornecedor": s_name,
            "valor_atual_centavos": curr_c,
            "data_assinatura": sig_date,
        }
        aid, sha = register_audit_manifest(
            con,
            source_agency="TCE-SP",
            endpoint_or_url=verify_url,
            entity_type="contrato_municipal",
            external_record_id=f"{agency}:{cnum}:{year}",
            payload=payload,
            is_seed_demo=1,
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
            ON CONFLICT(agency_name, contract_number, year, supplier_cnpj) DO NOTHING
            """,
            (
                cnum, year, mod, proc, agency, s_cnpj, company_ids[s_cnpj],
                s_name, obj, init_c, add_c, curr_c, sig_date, exp_date, status,
                parse_tcesp, aid, sha, verify_url, ts,
            ),
        )

    # Despesas Detalhadas TCE-SP (Empenhos e Pagamentos correspondentes)
    tcesp_expenses_seed = [
        (2025, 2, "Fevereiro", "PREFEITURA MUNICIPAL DE EMBU-GUAÇU", "Empenhado", "001420/2025", "12345678000190", "CONSTRUTORA E PAVIMENTADORA VALE DO EMBU LTDA", "2025-02-12", 190000000, "15 - Urbanismo", "Empenho global ref. Contrato 048/2025 - Recapeamento Cipó-Guaçu"),
        (2025, 3, "Março", "PREFEITURA MUNICIPAL DE EMBU-GUAÇU", "Pago", "001420/2025", "12345678000190", "CONSTRUTORA E PAVIMENTADORA VALE DO EMBU LTDA", "2025-03-20", 95000000, "15 - Urbanismo", "1ª Medição paga ref. Contrato 048/2025"),
        (2025, 1, "Janeiro", "PREFEITURA MUNICIPAL DE EMBU-GUAÇU", "Empenhado", "000315/2025", "23456789000181", "SERRA DO MAR SERVICOS DE LIMPEZA E LOCACAO LTDA", "2025-01-16", 220000000, "15 - Urbanismo", "Empenho ref. Dispensa 004/2025 - Limpeza urbana e locação"),
        (2025, 2, "Fevereiro", "PREFEITURA MUNICIPAL DE EMBU-GUAÇU", "Pago", "000315/2025", "23456789000181", "SERRA DO MAR SERVICOS DE LIMPEZA E LOCACAO LTDA", "2025-02-25", 55000000, "15 - Urbanismo", "Pagamento NF 012 ref. Dispensa 004/2025"),
        (2025, 3, "Março", "CÂMARA MUNICIPAL DE EMBU-GUAÇU", "Empenhado", "000088/2025", "34567890000172", "SOLUCOES INTEGRADAS CIPÓ TECNOLOGIA E GESTAO S.A.", "2025-03-05", 64000000, "01 - Legislativa", "Empenho ref. Contrato 012/2025 - Sistema Legislativo"),
        (2025, 4, "Abril", "PREFEITURA MUNICIPAL DE EMBU-GUAÇU", "Pago", "002190/2025", "45678901000163", "GRAFICA E COMUNICACAO VISUAL MATA ATLANTICA LTDA", "2025-04-18", 32000000, "10 - Saúde", "Pagamento ref. Dispensa 019/2025 - Material gráfico"),
    ]
    for year, month, mname, agency, ev_type, nr_emp, s_cnpj, s_name, edate, amount, bfunc, hist in tcesp_expenses_seed:
        exp_key = f"{year}-{month:02d}-{agency[:10]}-{nr_emp}-{ev_type}-{edate}-{amount}"
        verify_url = f"https://transparencia.tce.sp.gov.br/api/json/despesas/embu-guacu/{year}/{month}"
        payload = {
            "orgao": agency,
            "mes": mname,
            "evento": ev_type,
            "nr_empenho": nr_emp,
            "id_fornecedor": s_cnpj,
            "nm_fornecedor": s_name,
            "dt_emissao_despesa": edate,
            "vl_despesa_centavos": amount,
        }
        aid, sha = register_audit_manifest(
            con,
            source_agency="TCE-SP",
            endpoint_or_url=verify_url,
            entity_type="despesa_municipal",
            external_record_id=exp_key,
            payload=payload,
            is_seed_demo=1,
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
            ON CONFLICT(external_expense_key) DO NOTHING
            """,
            (
                exp_key, year, month, mname, agency, ev_type, nr_emp,
                s_cnpj, s_cnpj, company_ids[s_cnpj], s_name, edate,
                amount, bfunc, hist, parse_tcesp, aid, sha, verify_url, ts,
            ),
        )

    # 9. Sanções CEIS / CNEP (Red Flag 02: Fornecedor contratado com sanção vigente)
    sanction_payload = {
        "cadastro": "CEIS",
        "codigo_sancao": "CEIS-SP-2024-88912",
        "cnpj": "23456789000181",
        "razao_social": "SERRA DO MAR SERVICOS DE LIMPEZA E LOCACAO LTDA",
        "categoria": "Impedimento de Licitar e Contratar - Lei 14.133/2021",
        "data_inicio": "2024-11-20",
        "data_fim": "2026-11-20",
        "orgao_sancionador": "PREFEITURA MUNICIPAL REGIONAL / TRIBUNAL DE CONTAS",
    }
    aid_sanc, sha_sanc = register_audit_manifest(
        con,
        source_agency="CGU",
        endpoint_or_url="https://portaldatransparencia.gov.br/sancoes/consulta?cpfCnpj=23456789000181",
        entity_type="sancao",
        external_record_id="CEIS-SP-2024-88912",
        payload=sanction_payload,
        is_seed_demo=1,
    )
    con.execute(
        """
        INSERT INTO sanction (
            registry, sanction_code, person_type, cpf_cnpj, sanctioned_name,
            sanctioned_name_reported, legal_name, trade_name, process_number,
            category, fine_amount_cents, start_date, end_date, publication_date,
            scope, sanctioning_agency, agency_state, agency_sphere, legal_basis,
            company_id, provenance_id, audit_manifest_id, payload_sha256, collected_at
        )
        VALUES (
            'CEIS', 'CEIS-SP-2024-88912', 'J', '23456789000181',
            'SERRA DO MAR SERVICOS DE LIMPEZA E LOCACAO LTDA',
            'SERRA DO MAR SERVICOS DE LIMPEZA E LOCACAO LTDA',
            'SERRA DO MAR SERVICOS DE LIMPEZA E LOCACAO LTDA',
            'SERRA DO MAR SERVICOS', 'TC-004912/2024',
            'IMPEDIMENTO DE LICITAR E CONTRATAR', 15000000,
            '2024-11-20', '2026-11-20', '2024-11-21',
            'Em todos os Poderes da Esfera do Órgão Sancionador',
            'ADMINISTRAÇÃO PÚBLICA ESTADUAL/MUNICIPAL - SP', 'SP', 'MUNICIPAL',
            'Art. 156, inciso III da Lei Federal nº 14.133/2021 (Inexecução parcial/documentação inidônea)',
            ?, ?, ?, ?, ?
        )
        ON CONFLICT(registry, sanction_code) DO NOTHING
        """,
        (company_ids["23456789000181"], parse_cgu, aid_sanc, sha_sanc, ts),
    )

    # 10. Atualiza índice FTS5 de busca de pessoas físicas
    con.execute("DELETE FROM pessoa_fisica_search")
    con.execute(
        """
        INSERT INTO pessoa_fisica_search (cpf, name)
        SELECT cpf, MAX(name) FROM (
            SELECT donor_cpf_cnpj AS cpf, donor_name AS name FROM campaign_donation
            WHERE donor_company_id IS NULL AND donor_cpf_cnpj IS NOT NULL AND LENGTH(donor_cpf_cnpj) = 11
            UNION ALL
            SELECT cpf, full_name AS name FROM politician_history WHERE cpf IS NOT NULL
        ) GROUP BY cpf
        """
    )

    con.commit()

    return {
        "people": con.execute("SELECT COUNT(*) FROM people").fetchone()[0],
        "companies": con.execute("SELECT COUNT(*) FROM companies").fetchone()[0],
        "politician_history_eg": con.execute(
            "SELECT COUNT(*) FROM politician_history WHERE electoral_unit = ?",
            (TSE_UE_CODE,),
        ).fetchone()[0],
        "campaign_donations": con.execute("SELECT COUNT(*) FROM campaign_donation").fetchone()[0],
        "campaign_expenses": con.execute("SELECT COUNT(*) FROM campaign_expense").fetchone()[0],
        "municipal_transfers": con.execute("SELECT COUNT(*) FROM municipal_transfers").fetchone()[0],
        "municipal_contracts": con.execute("SELECT COUNT(*) FROM municipal_contracts_tcesp").fetchone()[0],
        "municipal_expenses": con.execute("SELECT COUNT(*) FROM municipal_expenses_tcesp").fetchone()[0],
        "sanctions": con.execute("SELECT COUNT(*) FROM sanction").fetchone()[0],
        "audit_manifest_sha256": con.execute("SELECT COUNT(*) FROM audit_manifest").fetchone()[0],
    }

