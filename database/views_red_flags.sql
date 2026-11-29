-- ============================================================================
-- PORTAL DE TRANSPARÊNCIA E CONTROLE SOCIAL DE EMBU-GUAÇU/SP
-- Views e Queries de Cruzamento de Alertas (Red Flags de Controle Social)
-- Fundamentação: CF/88 Art. 5º XXXIII e Lei Federal nº 12.527/2011 (LAI)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- RED FLAG 01: DOADORES DE CAMPANHA QUE VIRARAM FORNECEDORES DA PREFEITURA/CÂMARA
-- Detecta tanto vínculo DIRETO (doador == fornecedor) quanto INDIRETO VIA QSA
-- (Pessoa Física doou para campanha em Embu-Guaçu e é Sócia-Administradora de
-- empresa que ganhou contratos/empenhos na Prefeitura ou Câmara Municipal).
-- ----------------------------------------------------------------------------
DROP VIEW IF EXISTS vw_redflag_doador_fornecedor;
CREATE VIEW vw_redflag_doador_fornecedor AS
WITH doacoes_eg AS (
    SELECT
        cd.id AS donation_id,
        cd.year AS election_year,
        ph.ballot_name AS candidate_ballot_name,
        ph.full_name AS candidate_full_name,
        ph.office AS candidate_office,
        ph.party_abbr AS candidate_party,
        ph.result AS election_result,
        ph.person_id AS candidate_person_id,
        cd.donor_cpf_cnpj,
        cd.donor_name,
        cd.donor_person_id,
        cd.donor_company_id,
        cd.amount_cents AS donation_amount_cents,
        cd.receipt_date,
        cd.payload_sha256 AS donation_sha256
    FROM campaign_donation cd
    JOIN politician_history ph
      ON ph.year = cd.year
     AND ph.tse_candidacy_id = cd.tse_candidacy_id
    WHERE ph.electoral_unit = '64033'
),
contratos_por_empresa AS (
    SELECT
        mc.company_id,
        mc.supplier_cnpj,
        mc.supplier_name,
        mc.agency_name,
        COUNT(DISTINCT mc.id) AS contracts_count,
        SUM(mc.current_amount_cents) AS total_contracted_cents,
        MIN(mc.signature_date) AS first_contract_date,
        MAX(mc.signature_date) AS last_contract_date,
        GROUP_CONCAT(mc.contract_number || ' (' || mc.bidding_modality || ')', '; ') AS contracts_summary,
        MAX(mc.payload_sha256) AS sample_contract_sha256,
        MAX(mc.official_verify_url) AS contract_verify_url
    FROM municipal_contracts_tcesp mc
    GROUP BY mc.company_id, mc.supplier_cnpj, mc.supplier_name, mc.agency_name
)
-- Caso A: Vínculo Societário (Doador PF é sócio no QSA da empresa contratada pela Prefeitura/Câmara)
SELECT
    'VIA_QSA_SOCIO_DOADOR' AS match_type,
    'HIGH' AS severity,
    d.election_year,
    d.candidate_ballot_name,
    d.candidate_office,
    d.candidate_party,
    d.election_result,
    d.donor_name AS donor_name,
    d.donor_cpf_cnpj AS donor_document,
    cp.role AS partner_role_in_supplier,
    c.supplier_cnpj,
    c.supplier_name,
    c.agency_name AS contracting_agency,
    SUM(d.donation_amount_cents) AS total_donated_cents,
    c.total_contracted_cents,
    c.contracts_count,
    ROUND(CAST(c.total_contracted_cents AS REAL) / NULLIF(SUM(d.donation_amount_cents), 0), 2) AS return_multiplier_ratio,
    c.contracts_summary,
    MAX(d.donation_sha256) AS donation_sha256,
    c.sample_contract_sha256 AS contract_sha256,
    c.contract_verify_url
FROM doacoes_eg d
JOIN company_partner cp
  ON (
      (d.donor_person_id IS NOT NULL AND cp.partner_person_id = d.donor_person_id)
      OR (UPPER(TRIM(cp.partner_name)) = UPPER(TRIM(d.donor_name)))
  )
JOIN contratos_por_empresa c
  ON c.company_id = cp.company_id
GROUP BY
    d.election_year, d.candidate_ballot_name, d.candidate_office, d.candidate_party,
    d.election_result, d.donor_name, d.donor_cpf_cnpj, cp.role,
    c.supplier_cnpj, c.supplier_name, c.agency_name, c.total_contracted_cents,
    c.contracts_count, c.contracts_summary, c.sample_contract_sha256, c.contract_verify_url

UNION ALL

-- Caso B: Vínculo Direto (O próprio CNPJ/CPF doador ou fornecedor de campanha virou contratado municipal)
SELECT
    'DIRETO_CNPJ_DOADOR' AS match_type,
    'HIGH' AS severity,
    d.election_year,
    d.candidate_ballot_name,
    d.candidate_office,
    d.candidate_party,
    d.election_result,
    d.donor_name AS donor_name,
    d.donor_cpf_cnpj AS donor_document,
    'Titular Direto (CNPJ)' AS partner_role_in_supplier,
    c.supplier_cnpj,
    c.supplier_name,
    c.agency_name AS contracting_agency,
    SUM(d.donation_amount_cents) AS total_donated_cents,
    c.total_contracted_cents,
    c.contracts_count,
    ROUND(CAST(c.total_contracted_cents AS REAL) / NULLIF(SUM(d.donation_amount_cents), 0), 2) AS return_multiplier_ratio,
    c.contracts_summary,
    MAX(d.donation_sha256) AS donation_sha256,
    c.sample_contract_sha256 AS contract_sha256,
    c.contract_verify_url
FROM doacoes_eg d
JOIN contratos_por_empresa c
  ON c.supplier_cnpj = d.donor_cpf_cnpj
GROUP BY
    d.election_year, d.candidate_ballot_name, d.candidate_office, d.candidate_party,
    d.election_result, d.donor_name, d.donor_cpf_cnpj,
    c.supplier_cnpj, c.supplier_name, c.agency_name, c.total_contracted_cents,
    c.contracts_count, c.contracts_summary, c.sample_contract_sha256, c.contract_verify_url;


-- ----------------------------------------------------------------------------
-- RED FLAG 02: EMPRESAS FORNECEDORAS SANCIONADAS NO CEIS / CNEP / TCE-SP
-- Identifica empresas que receberam contratos ou pagamentos da Prefeitura/Câmara
-- de Embu-Guaçu (ou de campanhas locais) e que possuem registros ativos ou
-- históricos nos cadastros de empresas inidôneas e punidas (CEIS/CNEP).
-- ----------------------------------------------------------------------------
DROP VIEW IF EXISTS vw_redflag_fornecedor_sancionado;
CREATE VIEW vw_redflag_fornecedor_sancionado AS
SELECT
    s.registry AS sanction_registry,
    s.sanction_code,
    s.category AS sanction_category,
    s.sanctioning_agency,
    s.agency_sphere,
    s.start_date AS sanction_start_date,
    s.end_date AS sanction_end_date,
    mc.supplier_cnpj,
    mc.supplier_name,
    mc.agency_name AS municipal_agency,
    mc.contract_number,
    mc.year AS contract_year,
    mc.bidding_modality,
    mc.object_description,
    mc.current_amount_cents AS contract_amount_cents,
    mc.signature_date,
    CASE
        WHEN mc.signature_date >= s.start_date
         AND (s.end_date IS NULL OR mc.signature_date <= s.end_date)
        THEN 'CONTRATADO_DURANTE_VIGENCIA_DA_SANCAO'
        ELSE 'SANCIONADO_EM_PERIODO_DISTINTO_OU_POSTERIOR'
    END AS risk_classification,
    s.payload_sha256 AS sanction_sha256,
    mc.payload_sha256 AS contract_sha256,
    mc.official_verify_url
FROM sanction s
JOIN municipal_contracts_tcesp mc
  ON mc.supplier_cnpj = s.cpf_cnpj
  OR mc.company_id = s.company_id;


-- ----------------------------------------------------------------------------
-- RED FLAG 03: CONCENTRAÇÃO DE CONTRATOS, CAPITAL SOCIAL INCOMPATÍVEL E ABERTURA RECENTE
-- Calcula o share (%) de cada fornecedor sobre o total contratado por órgão
-- municipal, proporção de dispensas de licitação e tempo (em dias) entre a data
-- de abertura do CNPJ na Receita Federal e a assinatura do primeiro contrato.
-- ----------------------------------------------------------------------------
DROP VIEW IF EXISTS vw_redflag_concentracao_contratos;
CREATE VIEW vw_redflag_concentracao_contratos AS
WITH totais_orgao AS (
    SELECT
        agency_name,
        SUM(current_amount_cents) AS agency_total_cents
    FROM municipal_contracts_tcesp
    GROUP BY agency_name
),
agregado_fornecedor AS (
    SELECT
        mc.agency_name,
        mc.company_id,
        mc.supplier_cnpj,
        mc.supplier_name,
        COUNT(*) AS total_contracts,
        SUM(CASE WHEN mc.bidding_modality LIKE '%Dispensa%' OR mc.bidding_modality LIKE '%Inexigibilidade%' THEN 1 ELSE 0 END) AS waiver_contracts_count,
        SUM(mc.initial_amount_cents) AS sum_initial_cents,
        SUM(mc.additives_amount_cents) AS sum_additives_cents,
        SUM(mc.current_amount_cents) AS sum_current_cents,
        MIN(mc.signature_date) AS first_contract_date,
        MAX(mc.signature_date) AS last_contract_date,
        MAX(mc.payload_sha256) AS sample_sha256,
        MAX(mc.official_verify_url) AS verify_url
    FROM municipal_contracts_tcesp mc
    GROUP BY mc.agency_name, mc.company_id, mc.supplier_cnpj, mc.supplier_name
)
SELECT
    af.agency_name,
    af.supplier_cnpj,
    af.supplier_name,
    cr.primary_cnae,
    cr.opened_at AS company_opened_at,
    cr.share_capital_cents,
    af.total_contracts,
    af.waiver_contracts_count,
    af.sum_initial_cents,
    af.sum_additives_cents,
    af.sum_current_cents,
    ROUND((CAST(af.sum_additives_cents AS REAL) / NULLIF(af.sum_initial_cents, 0)) * 100.0, 2) AS additives_growth_pct,
    ROUND((CAST(af.sum_current_cents AS REAL) / NULLIF(to_org.agency_total_cents, 0)) * 100.0, 2) AS agency_concentration_pct,
    CAST(JULIANDAY(af.first_contract_date) - JULIANDAY(cr.opened_at) AS INTEGER) AS days_from_opening_to_first_contract,
    CASE
        WHEN (JULIANDAY(af.first_contract_date) - JULIANDAY(cr.opened_at)) BETWEEN 0 AND 180
        THEN 'ALERTA_EMPRESA_RECEM_ABERTA (< 180 dias)'
        WHEN (CAST(af.sum_current_cents AS REAL) / NULLIF(to_org.agency_total_cents, 0)) >= 0.25
        THEN 'ALERTA_ALTA_CONCENTRACAO_ORGAO (>= 25%)'
        WHEN (CAST(af.sum_additives_cents AS REAL) / NULLIF(af.sum_initial_cents, 0)) >= 0.25
        THEN 'ALERTA_ADITIVOS_ACIMA_DE_25_PCT'
        ELSE 'MONITORAMENTO_PADRAO'
    END AS concentration_alert_type,
    af.sample_sha256,
    af.verify_url
FROM agregado_fornecedor af
JOIN totais_orgao to_org ON to_org.agency_name = af.agency_name
LEFT JOIN company_registry cr ON cr.company_id = af.company_id
ORDER BY af.sum_current_cents DESC;


-- ----------------------------------------------------------------------------
-- RED FLAG 04: SÓCIOS EM COMUM ENTRE FORNECEDORES MUNICIPAIS DISTINTOS (QSA)
-- Detecta quando duas empresas distintas contratadas pela Prefeitura ou Câmara
-- de Embu-Guaçu possuem o mesmo sócio/administrador no Quadro Societário.
-- ----------------------------------------------------------------------------
DROP VIEW IF EXISTS vw_redflag_socios_em_comum;
CREATE VIEW vw_redflag_socios_em_comum AS
SELECT
    cp1.partner_name AS shared_partner_name,
    cp1.partner_doc_masked AS shared_partner_doc,
    c1.cnpj AS company_a_cnpj,
    c1.legal_name AS company_a_name,
    cp1.role AS role_in_company_a,
    c2.cnpj AS company_b_cnpj,
    c2.legal_name AS company_b_name,
    cp2.role AS role_in_company_b,
    (SELECT COALESCE(SUM(mc.current_amount_cents), 0) FROM municipal_contracts_tcesp mc WHERE mc.company_id = c1.id) AS company_a_contracts_cents,
    (SELECT COALESCE(SUM(mc.current_amount_cents), 0) FROM municipal_contracts_tcesp mc WHERE mc.company_id = c2.id) AS company_b_contracts_cents
FROM company_partner cp1
JOIN company_partner cp2
  ON UPPER(TRIM(cp1.partner_name)) = UPPER(TRIM(cp2.partner_name))
 AND COALESCE(cp1.partner_doc_masked, '') = COALESCE(cp2.partner_doc_masked, '')
 AND cp1.company_id < cp2.company_id
JOIN companies c1 ON c1.id = cp1.company_id
JOIN companies c2 ON c2.id = cp2.company_id
WHERE EXISTS (SELECT 1 FROM municipal_contracts_tcesp mc1 WHERE mc1.company_id = c1.id)
  AND EXISTS (SELECT 1 FROM municipal_contracts_tcesp mc2 WHERE mc2.company_id = c2.id);


-- ----------------------------------------------------------------------------
-- VIEW DE RESUMO EXECUTIVO DO PORTAL DE EMBU-GUAÇU (KPIs)
-- ----------------------------------------------------------------------------
DROP VIEW IF EXISTS vw_embu_guacu_kpis;
CREATE VIEW vw_embu_guacu_kpis AS
SELECT
    (SELECT COUNT(DISTINCT person_id) FROM politician_history WHERE electoral_unit = '64033') AS total_politicos_locais,
    (SELECT COUNT(*) FROM politician_history WHERE electoral_unit = '64033') AS total_candidaturas_eg,
    (SELECT COUNT(*) FROM municipal_administration) AS total_gestores_8anos,
    (SELECT COUNT(DISTINCT sapl_parlamentar_id) FROM council_mandates) AS total_vereadores_sapl,
    (SELECT COUNT(*) FROM municipal_laws) AS total_leis_aprovadas,
    (SELECT COUNT(*) FROM legislative_matters) AS total_projetos_e_materias,
    (SELECT COUNT(*) FROM municipal_transfers) AS total_planos_dinheiro_chegou,
    (SELECT COALESCE(SUM(amount_total_cents), 0) FROM municipal_transfers) AS valor_total_dinheiro_chegou_cents,
    (SELECT COUNT(*) FROM municipal_contracts_tcesp) AS total_contratos_municipais,
    (SELECT COALESCE(SUM(current_amount_cents), 0) FROM municipal_contracts_tcesp) AS valor_total_contratos_cents,
    (SELECT COUNT(*) FROM municipal_expenses_tcesp) AS total_despesas_tcesp,
    (SELECT COUNT(*) FROM vw_redflag_doador_fornecedor) AS redflags_doador_fornecedor,
    (SELECT COUNT(*) FROM vw_redflag_fornecedor_sancionado) AS redflags_fornecedor_sancionado,
    (SELECT COUNT(*) FROM vw_redflag_concentracao_contratos WHERE concentration_alert_type != 'MONITORAMENTO_PADRAO') AS redflags_concentracao,
    (SELECT COUNT(*) FROM vw_redflag_socios_em_comum) AS redflags_socios_comum,
    (SELECT COUNT(*) FROM audit_manifest) AS total_registros_custodia_sha256;

