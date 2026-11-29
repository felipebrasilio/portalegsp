-- ============================================================================
-- PORTAL DE TRANSPARÊNCIA E CONTROLE SOCIAL DE EMBU-GUAÇU/SP
-- Schema Relacional Unificado: Núcleo Elosys + Extensões Municipais (embu_guacu.db)
-- Código TSE (SG_UE): 64033 | Código IBGE: 3515103 | CNPJ Município: 46523148000101
-- ============================================================================

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

-- ============================================================================
-- 1. CADEIA DE CUSTÓDIA E PROVENIÊNCIA (Núcleo Elosys + audit_manifest)
-- ============================================================================

CREATE TABLE IF NOT EXISTS source (
    id          INTEGER PRIMARY KEY,
    name        TEXT NOT NULL,          -- 'TSE - consulta_cand', 'TCE-SP - API Despesas', etc.
    agency      TEXT NOT NULL,          -- 'Tribunal Superior Eleitoral', 'TCE-SP', 'Transferegov'
    type        TEXT NOT NULL,          -- 'csv' | 'api' | 'scraping'
    base_url    TEXT NOT NULL,
    legal_basis TEXT,                   -- Fundamentação legal (CF/88, LAI 12.527/2011, Lei 9.504/1997)
    notes       TEXT,
    created_at  TEXT NOT NULL,
    UNIQUE (name)
);

CREATE TABLE IF NOT EXISTS collection (
    id               INTEGER PRIMARY KEY,
    source_id        INTEGER NOT NULL REFERENCES source(id),
    url              TEXT NOT NULL,      -- URL oficial completa acessada
    http_status      INTEGER,
    accessed_at      TEXT NOT NULL,      -- Timestamp UTC da coleta
    payload_sha256   TEXT NOT NULL,      -- Hash SHA-256 do pacote/payload bruto
    size_bytes       INTEGER NOT NULL,
    content_type     TEXT,
    collector_commit TEXT,
    notes            TEXT
);
CREATE INDEX IF NOT EXISTS ix_collection_dedup ON collection (url, payload_sha256);

CREATE TABLE IF NOT EXISTS collection_file (
    id            INTEGER PRIMARY KEY,
    collection_id INTEGER NOT NULL REFERENCES collection(id),
    filename      TEXT NOT NULL,
    sha256        TEXT NOT NULL,
    size_bytes    INTEGER NOT NULL,
    UNIQUE (collection_id, filename)
);

CREATE TABLE IF NOT EXISTS parse (
    id                 INTEGER PRIMARY KEY,
    collection_id      INTEGER NOT NULL REFERENCES collection(id),
    collection_file_id INTEGER REFERENCES collection_file(id),
    parser_name        TEXT NOT NULL,
    parser_commit      TEXT,
    parser_version     TEXT NOT NULL,
    rows_extracted     INTEGER NOT NULL DEFAULT 0,
    rows_rejected      INTEGER NOT NULL DEFAULT 0,
    run_at             TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS record_sources (
    table_name TEXT NOT NULL,
    record_id  INTEGER NOT NULL,
    field      TEXT,
    parse_id   INTEGER NOT NULL REFERENCES parse(id),
    PRIMARY KEY (table_name, record_id, field, parse_id)
);

-- Tabela unificada de Cadeia de Custódia por Registro/Lote para Verificação Rápida na UI
CREATE TABLE IF NOT EXISTS audit_manifest (
    id                 INTEGER PRIMARY KEY,
    source_agency      TEXT NOT NULL,          -- 'TSE' | 'TCE-SP' | 'Transferegov' | 'CGU' | 'RFB'
    endpoint_or_url    TEXT NOT NULL,          -- URL oficial exata de onde o dado foi extraído
    entity_type        TEXT NOT NULL,          -- 'candidatura' | 'doacao' | 'despesa_campanha' | 'repasse_federal' | 'despesa_municipal' | 'contrato_municipal' | 'qsa' | 'sancao'
    external_record_id TEXT NOT NULL,          -- Identificador único na fonte oficial
    http_status        INTEGER DEFAULT 200,
    collected_at_utc   TEXT NOT NULL,          -- ISO-8601 UTC (ex: 2026-11-16T23:30:00Z)
    payload_sha256     TEXT NOT NULL,          -- Hash SHA-256 de 64 caracteres hexadecimais
    collector_version  TEXT NOT NULL,          -- ex: 'eg-etl/1.0.0'
    is_seed_demo       INTEGER NOT NULL DEFAULT 0 CHECK (is_seed_demo IN (0, 1)),
    raw_json_excerpt   TEXT,                   -- Representação canônica JSON do registro auditado
    UNIQUE (source_agency, entity_type, external_record_id, payload_sha256)
);
CREATE INDEX IF NOT EXISTS ix_audit_manifest_sha256 ON audit_manifest (payload_sha256);
CREATE INDEX IF NOT EXISTS ix_audit_manifest_entity ON audit_manifest (entity_type, external_record_id);

-- ============================================================================
-- 2. IDENTIDADE DE PESSOAS FÍSICAS E JURÍDICAS (Apenas Vínculos com Embu-Guaçu)
-- ============================================================================

CREATE TABLE IF NOT EXISTS people (
    id             INTEGER PRIMARY KEY,
    cpf            TEXT,                  -- 11 dígitos ou máscara oficial do TSE
    cpf_trusted    INTEGER NOT NULL DEFAULT 0,
    voter_id       TEXT,                  -- Título eleitoral (chave primária de reconciliação TSE)
    canonical_name TEXT,
    created_at     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_people_cpf            ON people (cpf) WHERE cpf IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_people_voter_id       ON people (voter_id) WHERE voter_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_people_canonical_name ON people (canonical_name);

CREATE TABLE IF NOT EXISTS rejected_cpf (
    cpf                TEXT PRIMARY KEY,
    reason             TEXT NOT NULL,
    distinct_voter_ids INTEGER,
    distinct_names     INTEGER,
    recorded_at        TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS companies (
    id         INTEGER PRIMARY KEY,
    cnpj       TEXT NOT NULL UNIQUE,     -- 14 dígitos numéricos
    legal_name TEXT,
    kind       TEXT,                     -- 'campaign' | 'supplier_municipal' | 'donor_pj' | 'public_entity'
    created_at TEXT NOT NULL
);

-- ============================================================================
-- 3. HISTÓRICO POLÍTICO E PRESTAÇÃO DE CONTAS ELEITORAIS (SG_UE = '64033')
-- ============================================================================

CREATE TABLE IF NOT EXISTS politician_history (
    id                      INTEGER PRIMARY KEY,
    person_id               INTEGER NOT NULL REFERENCES people(id),
    cpf                     TEXT,
    cpf_trusted             INTEGER NOT NULL,
    voter_id                TEXT,
    ballot_name             TEXT,
    full_name               TEXT,
    normalized_name         TEXT,
    tse_candidacy_id        TEXT,               -- SQ_CANDIDATO
    year                    INTEGER NOT NULL,
    election_type           TEXT,
    round                   INTEGER,
    office                  TEXT,               -- PREFEITO | VICE-PREFEITO | VEREADOR
    candidate_number        TEXT,
    party_abbr              TEXT,
    party_name              TEXT,
    party_number            TEXT,
    state                   TEXT,               -- 'SP'
    electoral_unit          TEXT NOT NULL DEFAULT '64033', -- Exclusivo Embu-Guaçu ('64033')
    municipality            TEXT NOT NULL DEFAULT 'EMBU-GUAÇU',
    candidacy_status        TEXT,
    candidacy_status_detail TEXT,
    result                  TEXT,
    birth_date              TEXT,
    gender                  TEXT,
    education               TEXT,
    marital_status          TEXT,
    race                    TEXT,
    occupation              TEXT,
    provenance_id           INTEGER NOT NULL REFERENCES parse(id),
    audit_manifest_id       INTEGER REFERENCES audit_manifest(id),
    payload_sha256          TEXT,
    official_verify_url     TEXT,
    collected_at            TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_ph_person         ON politician_history (person_id);
CREATE INDEX IF NOT EXISTS ix_ph_year_office    ON politician_history (year, office, state);
CREATE INDEX IF NOT EXISTS ix_ph_electoral_unit ON politician_history (electoral_unit);
CREATE INDEX IF NOT EXISTS ix_ph_voter_id       ON politician_history (voter_id) WHERE voter_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_ph_candidacy
    ON politician_history (year, tse_candidacy_id, round)
    WHERE tse_candidacy_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS campaign_org (
    id               INTEGER PRIMARY KEY,
    company_id       INTEGER NOT NULL REFERENCES companies(id),
    person_id        INTEGER REFERENCES people(id),
    cnpj             TEXT NOT NULL,
    tse_candidacy_id TEXT,
    accountant_id    TEXT,
    year             INTEGER NOT NULL,
    candidate_cpf    TEXT,
    candidate_name   TEXT,
    normalized_name  TEXT,
    office           TEXT,
    party_abbr       TEXT,
    state            TEXT,
    provenance_id    INTEGER NOT NULL REFERENCES parse(id),
    collected_at     TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_campaign_org      ON campaign_org (year, tse_candidacy_id, cnpj);
CREATE INDEX IF NOT EXISTS ix_campaign_org_person      ON campaign_org (person_id);
CREATE INDEX IF NOT EXISTS ix_campaign_org_cnpj        ON campaign_org (cnpj);

CREATE TABLE IF NOT EXISTS campaign_donation (
    id                     INTEGER PRIMARY KEY,
    campaign_org_id        INTEGER REFERENCES campaign_org(id),
    cnpj                   TEXT NOT NULL,
    tse_candidacy_id       TEXT,
    year                   INTEGER NOT NULL,
    tse_receipt_id         TEXT,
    receipt_number         TEXT,
    document_id            TEXT,
    receipt_date           TEXT,
    amount_cents           INTEGER,
    source                 TEXT,
    origin                 TEXT,
    species                TEXT,
    donor_cpf_cnpj         TEXT,
    donor_name             TEXT,
    donor_name_rfb         TEXT,
    donor_cnae             TEXT,
    donor_state            TEXT,
    donor_municipality     TEXT,
    donor_tse_candidacy_id TEXT,
    donor_party_abbr       TEXT,
    donor_person_id        INTEGER REFERENCES people(id),
    donor_company_id       INTEGER REFERENCES companies(id),
    provenance_id          INTEGER NOT NULL REFERENCES parse(id),
    audit_manifest_id      INTEGER REFERENCES audit_manifest(id),
    payload_sha256         TEXT,
    collected_at           TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_campaign_donation       ON campaign_donation (year, tse_receipt_id);
CREATE INDEX IF NOT EXISTS ix_campaign_donation_org          ON campaign_donation (campaign_org_id);
CREATE INDEX IF NOT EXISTS ix_campaign_donation_candidacy    ON campaign_donation (year, tse_candidacy_id);
CREATE INDEX IF NOT EXISTS ix_campaign_donation_donor_doc    ON campaign_donation (donor_cpf_cnpj);
CREATE INDEX IF NOT EXISTS ix_campaign_donation_donor_person ON campaign_donation (donor_person_id) WHERE donor_person_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_campaign_donation_donor_company ON campaign_donation (donor_company_id) WHERE donor_company_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS campaign_expense (
    id                        INTEGER PRIMARY KEY,
    campaign_org_id           INTEGER REFERENCES campaign_org(id),
    cnpj                      TEXT NOT NULL,
    tse_candidacy_id          TEXT,
    year                      INTEGER NOT NULL,
    tse_expense_id            TEXT,
    document_type             TEXT,
    document_number           TEXT,
    expense_date              TEXT,
    amount_cents              INTEGER,
    origin                    TEXT,
    description               TEXT,
    supplier_cpf_cnpj         TEXT,
    supplier_name             TEXT,
    supplier_name_rfb         TEXT,
    supplier_type             TEXT,
    supplier_cnae             TEXT,
    supplier_state            TEXT,
    supplier_municipality     TEXT,
    supplier_tse_candidacy_id TEXT,
    supplier_party_abbr       TEXT,
    supplier_person_id        INTEGER REFERENCES people(id),
    supplier_company_id       INTEGER REFERENCES companies(id),
    provenance_id             INTEGER NOT NULL REFERENCES parse(id),
    audit_manifest_id         INTEGER REFERENCES audit_manifest(id),
    payload_sha256            TEXT,
    collected_at              TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_campaign_expense          ON campaign_expense (year, tse_expense_id);
CREATE INDEX IF NOT EXISTS ix_campaign_expense_org             ON campaign_expense (campaign_org_id);
CREATE INDEX IF NOT EXISTS ix_campaign_expense_candidacy       ON campaign_expense (year, tse_candidacy_id);
CREATE INDEX IF NOT EXISTS ix_campaign_expense_supplier_doc    ON campaign_expense (supplier_cpf_cnpj);
CREATE INDEX IF NOT EXISTS ix_campaign_expense_supplier_company ON campaign_expense (supplier_company_id) WHERE supplier_company_id IS NOT NULL;

CREATE VIRTUAL TABLE IF NOT EXISTS pessoa_fisica_search USING fts5(cpf UNINDEXED, name);

CREATE TABLE IF NOT EXISTS campaign_expense_payment (
    id                  INTEGER PRIMARY KEY,
    campaign_expense_id INTEGER REFERENCES campaign_expense(id),
    tse_expense_id      TEXT,
    tse_installment_id  TEXT,
    accountant_id       TEXT,
    year                INTEGER NOT NULL,
    state               TEXT,
    document_type       TEXT,
    document_number     TEXT,
    payment_date        TEXT,
    amount_cents        INTEGER,
    source              TEXT,
    origin              TEXT,
    nature              TEXT,
    species             TEXT,
    description         TEXT,
    provenance_id       INTEGER NOT NULL REFERENCES parse(id),
    collected_at        TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_campaign_expense_payment
    ON campaign_expense_payment (year, tse_expense_id, tse_installment_id);

CREATE TABLE IF NOT EXISTS social_media (
    id               INTEGER PRIMARY KEY,
    person_id        INTEGER REFERENCES people(id),
    tse_candidacy_id TEXT NOT NULL,
    year             INTEGER NOT NULL,
    state            TEXT,
    platform         TEXT NOT NULL,
    url              TEXT NOT NULL,
    order_in_source  INTEGER,
    provenance_id    INTEGER NOT NULL REFERENCES parse(id),
    collected_at     TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_social_media ON social_media (year, tse_candidacy_id, url);

CREATE TABLE IF NOT EXISTS declared_assets (
    id                INTEGER PRIMARY KEY,
    person_id         INTEGER REFERENCES people(id),
    history_id        INTEGER REFERENCES politician_history(id),
    tse_candidacy_id  TEXT NOT NULL,
    year              INTEGER NOT NULL,
    state             TEXT,
    asset_order       INTEGER,
    asset_type        TEXT,
    description       TEXT,
    value_cents       INTEGER,
    source_updated_at TEXT,
    provenance_id     INTEGER NOT NULL REFERENCES parse(id),
    collected_at      TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_declared_assets ON declared_assets (year, tse_candidacy_id, asset_order);
CREATE INDEX IF NOT EXISTS ix_declared_assets_person ON declared_assets (person_id) WHERE person_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS candidate_photo (
    id               INTEGER PRIMARY KEY,
    person_id        INTEGER REFERENCES people(id),
    history_id       INTEGER REFERENCES politician_history(id),
    tse_candidacy_id TEXT NOT NULL,
    year             INTEGER NOT NULL,
    photo_url        TEXT NOT NULL,
    provenance_id    INTEGER NOT NULL REFERENCES parse(id),
    collected_at     TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_candidate_photo ON candidate_photo (year, tse_candidacy_id);

-- ============================================================================
-- 4. QUADRO SOCIETÁRIO (QSA) E SANÇÕES (CEIS / CNEP)
-- ============================================================================

CREATE TABLE IF NOT EXISTS company_registry (
    id                   INTEGER PRIMARY KEY,
    company_id           INTEGER NOT NULL REFERENCES companies(id),
    cnpj                 TEXT NOT NULL,
    legal_name           TEXT,
    trade_name           TEXT,
    opened_at            TEXT,
    registry_status      TEXT,
    registry_status_date TEXT,
    legal_nature         TEXT,
    primary_cnae         TEXT,
    share_capital_cents  INTEGER,
    size                 TEXT,
    city                 TEXT,
    state                TEXT,
    provenance_id        INTEGER NOT NULL REFERENCES parse(id),
    audit_manifest_id    INTEGER REFERENCES audit_manifest(id),
    payload_sha256       TEXT,
    collected_at         TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_company_registry ON company_registry (company_id);

CREATE TABLE IF NOT EXISTS company_partner (
    id                 INTEGER PRIMARY KEY,
    company_id         INTEGER NOT NULL REFERENCES companies(id),
    cnpj               TEXT NOT NULL,
    partner_name       TEXT NOT NULL,
    partner_doc_masked TEXT,           -- CPF mascarado (ex: ***123456**) ou CNPJ
    partner_person_id  INTEGER REFERENCES people(id), -- Vinculado se for político/doador identificado
    role               TEXT,           -- Sócio-Administrador / Sócio / Diretor
    entry_date         TEXT,
    provenance_id      INTEGER NOT NULL REFERENCES parse(id),
    audit_manifest_id  INTEGER REFERENCES audit_manifest(id),
    payload_sha256     TEXT,
    collected_at       TEXT NOT NULL,
    UNIQUE (company_id, partner_name, entry_date)
);
CREATE INDEX IF NOT EXISTS ix_company_partner_company ON company_partner (company_id);
CREATE INDEX IF NOT EXISTS ix_company_partner_name    ON company_partner (partner_name);

CREATE TABLE IF NOT EXISTS candidate_supplier_partner (
    id                   INTEGER PRIMARY KEY,
    person_id            INTEGER NOT NULL REFERENCES people(id),
    company_id           INTEGER NOT NULL REFERENCES companies(id),
    company_partner_id   INTEGER NOT NULL REFERENCES company_partner(id),
    match_basis          TEXT NOT NULL,
    partner_role         TEXT,
    partner_since        TEXT,
    payments_total_cents INTEGER NOT NULL DEFAULT 0,
    payments_count       INTEGER NOT NULL DEFAULT 0,
    payer_candidacies    INTEGER NOT NULL DEFAULT 0,
    paid_by_self         INTEGER NOT NULL DEFAULT 0,
    computed_at          TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_csp ON candidate_supplier_partner (person_id, company_id);

CREATE TABLE IF NOT EXISTS sanction (
    id                       INTEGER PRIMARY KEY,
    registry                 TEXT NOT NULL,      -- 'CEIS' | 'CNEP' | 'TCE-SP-IMPEDIDOS'
    sanction_code            TEXT NOT NULL,
    person_type              TEXT,               -- 'F' | 'J'
    cpf_cnpj                 TEXT NOT NULL,
    sanctioned_name          TEXT,
    sanctioned_name_reported TEXT,
    legal_name               TEXT,
    trade_name               TEXT,
    process_number           TEXT,
    category                 TEXT,
    fine_amount_cents        INTEGER,
    start_date               TEXT,
    end_date                 TEXT,
    publication_date         TEXT,
    publication              TEXT,
    publication_detail       TEXT,
    final_judgment_date      TEXT,
    scope                    TEXT,
    sanctioning_agency       TEXT,
    agency_state             TEXT,
    agency_sphere            TEXT,
    legal_basis              TEXT,
    source_data_date         TEXT,
    source_origin            TEXT,
    notes                    TEXT,
    company_id               INTEGER REFERENCES companies(id),
    person_id                INTEGER REFERENCES people(id),
    provenance_id            INTEGER NOT NULL REFERENCES parse(id),
    audit_manifest_id        INTEGER REFERENCES audit_manifest(id),
    payload_sha256           TEXT,
    collected_at             TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_sanction      ON sanction (registry, sanction_code);
CREATE INDEX IF NOT EXISTS ix_sanction_cpf_cnpj    ON sanction (cpf_cnpj);
CREATE INDEX IF NOT EXISTS ix_sanction_company     ON sanction (company_id) WHERE company_id IS NOT NULL;

-- ============================================================================
-- 5. EMENDAS E "DINHEIRO QUE CHEGOU" A EMBU-GUAÇU (IBGE 3515103 / CNPJ 46523148000101)
-- ============================================================================

CREATE TABLE IF NOT EXISTS parliamentary_earmark (
    id                 INTEGER PRIMARY KEY,
    earmark_code       TEXT NOT NULL,
    year               INTEGER NOT NULL,
    earmark_type       TEXT,
    author_code        TEXT,
    author_name        TEXT,
    author_person_id   INTEGER REFERENCES people(id),
    author_match_basis TEXT,
    locality           TEXT,
    state              TEXT,
    municipality       TEXT,
    function_name      TEXT,
    subfunction_name   TEXT,
    program_name       TEXT,
    action_name        TEXT,
    committed_cents    INTEGER,
    paid_cents         INTEGER,
    provenance_id      INTEGER NOT NULL REFERENCES parse(id),
    collected_at       TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_parliamentary_earmark ON parliamentary_earmark (earmark_code, year, locality);

CREATE TABLE IF NOT EXISTS parliamentary_earmark_beneficiary (
    id                     INTEGER PRIMARY KEY,
    earmark_code           TEXT NOT NULL,
    author_code            TEXT,
    year_month             TEXT,
    beneficiary_doc        TEXT NOT NULL,
    beneficiary_name       TEXT,
    beneficiary_type       TEXT,
    beneficiary_company_id INTEGER REFERENCES companies(id),
    state                  TEXT,
    municipality           TEXT,
    amount_cents           INTEGER NOT NULL,
    provenance_id          INTEGER NOT NULL REFERENCES parse(id),
    collected_at           TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_earmark_beneficiary_code ON parliamentary_earmark_beneficiary (earmark_code);

-- Tabela Consolidada do Painel "Dinheiro que Chegou" (Transferegov + Repasses Federais/Estaduais)
CREATE TABLE IF NOT EXISTS municipal_transfers (
    id                        INTEGER PRIMARY KEY,
    transfer_code             TEXT NOT NULL UNIQUE, -- ex: '09032024-065907' (codigo_plano_acao)
    external_plan_id          INTEGER,              -- id_plano_acao no Transferegov
    year                      INTEGER NOT NULL,
    sphere                    TEXT NOT NULL DEFAULT 'FEDERAL', -- 'FEDERAL' | 'ESTADUAL'
    transfer_modality         TEXT NOT NULL,        -- 'Transferência Especial (Emenda Pix)' | 'Convênio' | 'Fundo a Fundo'
    origin_program            TEXT,
    parliamentarian_name      TEXT,                 -- Autor da Emenda Parlamentar
    parliamentarian_code      TEXT,
    amendment_number          TEXT,                 -- codigo_emenda_parlamentar_formatado_plano_acao
    beneficiary_cnpj          TEXT NOT NULL DEFAULT '46523148000101',
    beneficiary_name          TEXT NOT NULL DEFAULT 'MUNICIPIO DE EMBU-GUACU',
    ibge_code                 TEXT NOT NULL DEFAULT '3515103',
    executor_cnpj             TEXT,
    executor_name             TEXT,
    object_description        TEXT,                 -- Objeto detalhado / finalidade
    public_policy_area        TEXT,                 -- Área de política pública
    amount_custeio_cents      INTEGER NOT NULL DEFAULT 0,
    amount_investimento_cents INTEGER NOT NULL DEFAULT 0,
    amount_total_cents        INTEGER NOT NULL DEFAULT 0,
    amount_paid_cents         INTEGER NOT NULL DEFAULT 0,
    status                    TEXT,                 -- Situação do Plano de Ação / Convênio
    bank_code                 TEXT,
    bank_name                 TEXT,
    bank_agency               TEXT,
    bank_account              TEXT,
    provenance_id             INTEGER REFERENCES parse(id),
    audit_manifest_id         INTEGER NOT NULL REFERENCES audit_manifest(id),
    payload_sha256            TEXT NOT NULL,
    official_verify_url       TEXT NOT NULL,
    collected_at              TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_municipal_transfers_year   ON municipal_transfers (year DESC);
CREATE INDEX IF NOT EXISTS ix_municipal_transfers_author ON municipal_transfers (parliamentarian_name);
CREATE INDEX IF NOT EXISTS ix_municipal_transfers_area   ON municipal_transfers (public_policy_area);

-- ============================================================================
-- 6. EXECUÇÃO ORÇAMENTÁRIA MUNICIPAL: DESPESAS E CONTRATOS (TCE-SP)
-- ============================================================================

CREATE TABLE IF NOT EXISTS municipal_expenses_tcesp (
    id                   INTEGER PRIMARY KEY,
    external_expense_key TEXT NOT NULL UNIQUE, -- Chave determinística de deduplicação
    year                 INTEGER NOT NULL,
    month                INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
    month_name           TEXT,
    agency_name          TEXT NOT NULL,        -- 'PREFEITURA MUNICIPAL DE EMBU-GUAÇU' | 'CÂMARA MUNICIPAL DE EMBU-GUAÇU'
    event_type           TEXT NOT NULL,        -- 'Empenhado' | 'Liquidado' | 'Pago' | 'Anulação' | 'Reforço'
    commitment_number    TEXT NOT NULL,        -- nr_empenho
    supplier_doc_raw     TEXT,                 -- id_fornecedor bruto do TCE-SP
    supplier_cpf_cnpj    TEXT,                 -- 11 ou 14 dígitos numéricos limpos
    company_id           INTEGER REFERENCES companies(id),
    person_id            INTEGER REFERENCES people(id),
    supplier_name        TEXT NOT NULL,        -- nm_fornecedor
    expense_date_iso     TEXT,                 -- YYYY-MM-DD
    amount_cents         INTEGER NOT NULL,     -- Valor em centavos
    budget_function      TEXT,
    history_description  TEXT,
    provenance_id        INTEGER REFERENCES parse(id),
    audit_manifest_id    INTEGER NOT NULL REFERENCES audit_manifest(id),
    payload_sha256       TEXT NOT NULL,
    official_verify_url  TEXT NOT NULL,
    collected_at         TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_mun_exp_year_month ON municipal_expenses_tcesp (year DESC, month DESC);
CREATE INDEX IF NOT EXISTS ix_mun_exp_supplier   ON municipal_expenses_tcesp (supplier_cpf_cnpj);
CREATE INDEX IF NOT EXISTS ix_mun_exp_company    ON municipal_expenses_tcesp (company_id) WHERE company_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_mun_exp_event      ON municipal_expenses_tcesp (event_type);

CREATE TABLE IF NOT EXISTS municipal_contracts_tcesp (
    id                     INTEGER PRIMARY KEY,
    contract_number        TEXT NOT NULL,
    year                   INTEGER NOT NULL,
    bidding_modality       TEXT NOT NULL,      -- 'Pregão Eletrônico' | 'Dispensa de Licitação' | 'Inexigibilidade' | 'Concorrência'
    process_number         TEXT,
    agency_name            TEXT NOT NULL,      -- 'PREFEITURA MUNICIPAL DE EMBU-GUAÇU' | 'CÂMARA MUNICIPAL DE EMBU-GUAÇU'
    supplier_cnpj          TEXT NOT NULL,      -- 14 dígitos
    company_id             INTEGER REFERENCES companies(id),
    supplier_name          TEXT NOT NULL,
    object_description     TEXT NOT NULL,
    initial_amount_cents   INTEGER NOT NULL,
    additives_amount_cents INTEGER NOT NULL DEFAULT 0,
    current_amount_cents   INTEGER NOT NULL,
    signature_date         TEXT NOT NULL,      -- YYYY-MM-DD
    expiration_date        TEXT,               -- YYYY-MM-DD
    status                 TEXT NOT NULL DEFAULT 'VIGENTE',
    provenance_id          INTEGER REFERENCES parse(id),
    audit_manifest_id      INTEGER NOT NULL REFERENCES audit_manifest(id),
    payload_sha256         TEXT NOT NULL,
    official_verify_url    TEXT NOT NULL,
    collected_at           TEXT NOT NULL,
    UNIQUE (agency_name, contract_number, year, supplier_cnpj)
);
CREATE INDEX IF NOT EXISTS ix_mun_cont_supplier ON municipal_contracts_tcesp (supplier_cnpj);
CREATE INDEX IF NOT EXISTS ix_mun_cont_company  ON municipal_contracts_tcesp (company_id) WHERE company_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_mun_cont_year     ON municipal_contracts_tcesp (year DESC);

-- ============================================================================
-- 7. MOTOR DE REGRAS, SINAIS (RED FLAGS) E AUDITORIA (Compatível Elosys)
-- ============================================================================

CREATE TABLE IF NOT EXISTS rule_run (
    id             INTEGER PRIMARY KEY,
    rule           TEXT NOT NULL,
    rule_version   TEXT NOT NULL,
    code_commit    TEXT,
    params         TEXT,
    run_at         TEXT NOT NULL,
    rows_generated INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_rule_run_rule ON rule_run (rule);

CREATE TABLE IF NOT EXISTS signal (
    id           INTEGER PRIMARY KEY,
    rule_run_id  INTEGER NOT NULL REFERENCES rule_run(id),
    type         TEXT NOT NULL,
    severity     TEXT NOT NULL,             -- 'low' | 'medium' | 'high'
    explanation  TEXT NOT NULL,
    amount_cents INTEGER,
    path_length  INTEGER
);
CREATE INDEX IF NOT EXISTS ix_signal_rule_run ON signal (rule_run_id);

CREATE TABLE IF NOT EXISTS signal_actor (
    signal_id INTEGER NOT NULL REFERENCES signal(id),
    type      TEXT NOT NULL,               -- 'person' | 'company'
    actor_id  INTEGER NOT NULL,
    role      TEXT NOT NULL,
    PRIMARY KEY (signal_id, type, actor_id, role)
);
CREATE INDEX IF NOT EXISTS ix_signal_actor_actor ON signal_actor (type, actor_id);

CREATE TABLE IF NOT EXISTS signal_evidence (
    signal_id  INTEGER NOT NULL REFERENCES signal(id),
    table_name TEXT NOT NULL,
    record_id  INTEGER NOT NULL,
    PRIMARY KEY (signal_id, table_name, record_id)
);

CREATE TABLE IF NOT EXISTS signal_ai_review (
    id                INTEGER PRIMARY KEY,
    signal_id         INTEGER NOT NULL REFERENCES signal(id),
    model             TEXT NOT NULL,
    reviewed_at       TEXT NOT NULL,
    verdict           TEXT NOT NULL,
    confidence        TEXT,
    explanation       TEXT NOT NULL,
    facts             TEXT,
    prompt            TEXT NOT NULL,
    raw_response      TEXT NOT NULL,
    tokens_prompt     INTEGER,
    tokens_completion INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_signal_ai_review ON signal_ai_review (signal_id, model);

-- ============================================================================
-- 8. TABELAS DE REDES SOCIAIS E CANAL DE DENÚNCIAS ZERO-LOG (OPSEC)
-- ============================================================================

CREATE TABLE IF NOT EXISTS social_account (
    id                     INTEGER PRIMARY KEY,
    person_id              INTEGER REFERENCES people(id),
    network                TEXT NOT NULL,
    handle                 TEXT NOT NULL,
    handle_declared        TEXT,
    external_id            TEXT,
    declared_provenance_id INTEGER REFERENCES parse(id),
    source_id              INTEGER REFERENCES source(id),
    status                 TEXT,
    first_seen_at          TEXT NOT NULL,
    last_crawled_at        TEXT,
    UNIQUE (network, handle)
);

CREATE TABLE IF NOT EXISTS social_post (
    id                   INTEGER PRIMARY KEY,
    social_account_id    INTEGER NOT NULL REFERENCES social_account(id),
    external_id          TEXT NOT NULL,
    kind                 TEXT NOT NULL,
    lang                 TEXT,
    text                 TEXT NOT NULL,
    in_reply_to_external TEXT,
    reply_to_handle      TEXT,
    posted_at            TEXT,
    like_count           INTEGER,
    repost_count         INTEGER,
    reply_count          INTEGER,
    url                  TEXT,
    matched_terms        TEXT,
    matched_query        TEXT,
    apify_run_id         TEXT,
    raw_json             TEXT NOT NULL,
    raw_sha256           TEXT NOT NULL,
    retrieved_at         TEXT NOT NULL,
    UNIQUE (social_account_id, external_id)
);

CREATE TABLE IF NOT EXISTS social_post_review (
    id                INTEGER PRIMARY KEY,
    social_post_id    INTEGER NOT NULL REFERENCES social_post(id),
    model             TEXT NOT NULL,
    reviewed_at       TEXT NOT NULL,
    categories        TEXT,
    severity          TEXT,
    is_offensive      INTEGER,
    quote             TEXT,
    explanation       TEXT,
    prompt            TEXT,
    raw_response      TEXT,
    tokens_prompt     INTEGER,
    tokens_completion INTEGER,
    UNIQUE (social_post_id, model)
);

-- Canal de Pistas / Denúncias Documentais (Sem armazenamento de IP, User-Agent ou Timestamp preciso)
CREATE TABLE IF NOT EXISTS whistleblower_submissions (
    id                          INTEGER PRIMARY KEY,
    protocol_code               TEXT NOT NULL UNIQUE,
    category                    TEXT NOT NULL,
    title                       TEXT NOT NULL,
    description_sanitized       TEXT NOT NULL,
    related_cnpj_or_contract    TEXT,
    attachment_filename_safe    TEXT,
    attachment_sha256_clean     TEXT,
    exif_stripped_verified      INTEGER NOT NULL DEFAULT 1 CHECK (exif_stripped_verified = 1),
    verification_status         TEXT NOT NULL DEFAULT 'PENDENTE_CONFIRMACAO_DOCUMENTAL',
    is_publicly_visible         INTEGER NOT NULL DEFAULT 0 CHECK (is_publicly_visible IN (0, 1)),
    official_proof_url          TEXT,
    submitted_day_utc           TEXT NOT NULL -- Apenas YYYY-MM-DD para proteção anti-correlação de tráfego
);

-- ============================================================================
-- 9. GESTÃO MUNICIPAL (PREFEITOS, VICES E SECRETÁRIOS - ÚLTIMOS 8+ ANOS) E CÂMARA (SAPL)
-- ============================================================================

CREATE TABLE IF NOT EXISTS municipal_administration (
    id                  INTEGER PRIMARY KEY,
    record_key          TEXT NOT NULL UNIQUE,
    role_group          TEXT NOT NULL,          -- 'PREFEITO' | 'VICE_PREFEITO' | 'SECRETARIO'
    role_title          TEXT NOT NULL,          -- Ex: 'Prefeito Municipal', 'Secretário(a) de Saúde'
    department_name     TEXT NOT NULL,          -- Pasta / Secretaria
    person_name         TEXT NOT NULL,
    party_abbr          TEXT,
    mandate_period      TEXT NOT NULL,          -- '2017-2020' | '2021-2024' | '2025-2028'
    status              TEXT NOT NULL,          -- 'Em exercício' | 'Mandato concluído' | 'Afastado / Extinto' | 'Assumiu titularidade'
    notes               TEXT,
    audit_manifest_id   INTEGER REFERENCES audit_manifest(id),
    payload_sha256      TEXT,
    official_verify_url TEXT NOT NULL,
    collected_at        TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_mun_admin_period ON municipal_administration (mandate_period, role_group);

CREATE TABLE IF NOT EXISTS council_mandates (
    id                  INTEGER PRIMARY KEY,
    mandate_key         TEXT NOT NULL UNIQUE,
    sapl_parlamentar_id INTEGER NOT NULL,
    ballot_name         TEXT NOT NULL,
    full_name           TEXT NOT NULL,
    party_abbr          TEXT,
    legislature_label   TEXT NOT NULL,          -- ex: '15ª (2025 - 2028)'
    start_year          INTEGER NOT NULL,
    end_year            INTEGER NOT NULL,
    is_titular          INTEGER NOT NULL DEFAULT 1,
    total_mandates      INTEGER NOT NULL DEFAULT 1,
    audit_manifest_id   INTEGER REFERENCES audit_manifest(id),
    payload_sha256      TEXT,
    official_verify_url TEXT NOT NULL,
    collected_at        TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_council_mandates_years ON council_mandates (start_year DESC, ballot_name);

CREATE TABLE IF NOT EXISTS municipal_laws (
    id                  INTEGER PRIMARY KEY,
    sapl_norma_id       INTEGER NOT NULL UNIQUE,
    norma_type          TEXT NOT NULL,          -- 'LEI ORDINÁRIA MUNICIPAL' | 'LEI COMPLEMENTAR MUNICIPAL' | ...
    norma_number        TEXT NOT NULL,
    year                INTEGER NOT NULL,
    title               TEXT NOT NULL,          -- ex: 'LEI ORDINÁRIA MUNICIPAL nº 3210, de ...'
    summary             TEXT NOT NULL,          -- ementa oficial
    law_date            TEXT,
    publication_date    TEXT,
    pdf_url             TEXT,
    audit_manifest_id   INTEGER REFERENCES audit_manifest(id),
    payload_sha256      TEXT,
    official_verify_url TEXT NOT NULL,
    collected_at        TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_municipal_laws_year ON municipal_laws (year DESC, norma_type);

CREATE TABLE IF NOT EXISTS legislative_matters (
    id                  INTEGER PRIMARY KEY,
    sapl_materia_id     INTEGER NOT NULL UNIQUE,
    matter_type         TEXT NOT NULL,          -- 'PROJETO DE LEI' | 'REQUERIMENTO' | 'INDICAÇÃO' | ...
    matter_number       TEXT NOT NULL,
    year                INTEGER NOT NULL,
    title               TEXT NOT NULL,
    summary             TEXT NOT NULL,
    presentation_date   TEXT,
    in_tramitation      INTEGER NOT NULL DEFAULT 1,
    author_name         TEXT,
    pdf_url             TEXT,
    audit_manifest_id   INTEGER REFERENCES audit_manifest(id),
    payload_sha256      TEXT,
    official_verify_url TEXT NOT NULL,
    collected_at        TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_legislative_matters_year ON legislative_matters (year DESC, matter_type);

-- ============================================================================
-- 10. HISTÓRICO DE VARREDURAS AUTOMÁTICAS (00H00) E DETECÇÃO DE NOVIDADES
-- ============================================================================

CREATE TABLE IF NOT EXISTS sync_update_log (
    id                    INTEGER PRIMARY KEY,
    run_at_utc            TEXT NOT NULL,
    run_day_brt           TEXT NOT NULL,
    trigger_type          TEXT NOT NULL,
    status                TEXT NOT NULL,
    new_contracts_count   INTEGER NOT NULL DEFAULT 0,
    new_expenses_count    INTEGER NOT NULL DEFAULT 0,
    new_laws_count        INTEGER NOT NULL DEFAULT 0,
    new_matters_count     INTEGER NOT NULL DEFAULT 0,
    new_transfers_count   INTEGER NOT NULL DEFAULT 0,
    new_partners_count    INTEGER NOT NULL DEFAULT 0,
    new_politicians_count INTEGER NOT NULL DEFAULT 0,
    new_redflags_count    INTEGER NOT NULL DEFAULT 0,
    total_new_records     INTEGER NOT NULL DEFAULT 0,
    has_new_data          INTEGER NOT NULL DEFAULT 0,
    highlights_json       TEXT NOT NULL,
    next_scheduled_sync   TEXT
);
CREATE INDEX IF NOT EXISTS ix_sync_update_log_id ON sync_update_log (id DESC);


