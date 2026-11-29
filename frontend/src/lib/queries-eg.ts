import { queryAll, queryOne } from "./db";
import { foldQueryTerm, sqlAccentFold } from "./text-search";
import {
  CompanyPartnerSummary,
  getCompanyProfilesMap,
  normalizeCnpj14,
} from "./company-qsa";

export interface KpisSummary {
  total_politicos_locais: number;
  total_candidaturas_eg: number;
  total_gestores_8anos: number;
  total_vereadores_sapl: number;
  total_leis_aprovadas: number;
  total_projetos_e_materias: number;
  total_planos_dinheiro_chegou: number;
  valor_total_dinheiro_chegou_cents: number;
  total_contratos_municipais: number;
  valor_total_contratos_cents: number;
  total_despesas_tcesp: number;
  redflags_doador_fornecedor: number;
  redflags_fornecedor_sancionado: number;
  redflags_concentracao: number;
  redflags_socios_comum: number;
  total_registros_custodia_sha256: number;
}

export interface TransferRow {
  id: number;
  transfer_code: string;
  external_plan_id: number | null;
  year: number;
  sphere: string;
  transfer_modality: string;
  origin_program: string | null;
  parliamentarian_name: string;
  amendment_number: string | null;
  beneficiary_cnpj: string;
  beneficiary_name: string;
  executor_cnpj: string | null;
  executor_name: string | null;
  object_description: string;
  public_policy_area: string;
  amount_custeio_cents: number;
  amount_investimento_cents: number;
  amount_total_cents: number;
  amount_paid_cents: number;
  status: string;
  bank_name: string | null;
  bank_agency: string | null;
  bank_account: string | null;
  payload_sha256: string;
  official_verify_url: string;
  collected_at: string;
  source_agency: string;
  collected_at_utc: string;
  is_seed_demo: number;
  executor_partners?: CompanyPartnerSummary[];
  executor_legal_nature?: string | null;
  beneficiary_partners?: CompanyPartnerSummary[];
}

export interface PoliticianSummary {
  person_id: number;
  ballot_name: string;
  full_name: string;
  office: string;
  party_abbr: string;
  party_name: string | null;
  year: number;
  candidate_number: string | null;
  tse_candidacy_id: string;
  electoral_unit: string;
  municipality: string;
  result: string;
  candidacy_status: string;
  occupation: string | null;
  education: string | null;
  total_assets_cents: number;
  total_donations_cents: number;
  donations_count: number;
  total_expenses_cents: number;
  expenses_count: number;
  supplier_partner_alerts: number;
  payload_sha256: string;
  official_verify_url: string;
  collected_at_utc: string | null;
  source_agency: string | null;
  is_seed_demo: number;
}

export interface ContractRow {
  id: number;
  contract_number: string;
  year: number;
  bidding_modality: string;
  process_number: string | null;
  agency_name: string;
  supplier_cnpj: string;
  company_id: number | null;
  supplier_name: string;
  object_description: string;
  initial_amount_cents: number;
  additives_amount_cents: number;
  current_amount_cents: number;
  signature_date: string;
  expiration_date: string | null;
  status: string;
  payload_sha256: string;
  official_verify_url: string;
  collected_at: string;
  source_agency: string;
  collected_at_utc: string;
  is_seed_demo: number;
  partners?: CompanyPartnerSummary[];
  legal_nature?: string | null;
  registry_status?: string | null;
}

export interface ExpenseRow {
  id: number;
  year: number;
  month: number;
  month_name: string | null;
  agency_name: string;
  event_type: string;
  commitment_number: string;
  supplier_doc_raw: string | null;
  supplier_cpf_cnpj: string | null;
  supplier_name: string;
  expense_date_iso: string | null;
  amount_cents: number;
  budget_function: string | null;
  history_description: string | null;
  payload_sha256: string;
  official_verify_url: string;
  collected_at: string;
  source_agency: string;
  collected_at_utc: string;
  is_seed_demo: number;
  partners?: CompanyPartnerSummary[];
  legal_nature?: string | null;
}

export function getKpis(): KpisSummary {
  const row = queryOne<Record<string, number>>("SELECT * FROM vw_embu_guacu_kpis");
  return {
    total_politicos_locais: Number(row?.total_politicos_locais ?? 0),
    total_candidaturas_eg: Number(row?.total_candidaturas_eg ?? 0),
    total_gestores_8anos: Number(row?.total_gestores_8anos ?? 0),
    total_vereadores_sapl: Number(row?.total_vereadores_sapl ?? 0),
    total_leis_aprovadas: Number(row?.total_leis_aprovadas ?? 0),
    total_projetos_e_materias: Number(row?.total_projetos_e_materias ?? 0),
    total_planos_dinheiro_chegou: Number(row?.total_planos_dinheiro_chegou ?? 0),
    valor_total_dinheiro_chegou_cents: Number(row?.valor_total_dinheiro_chegou_cents ?? 0),
    total_contratos_municipais: Number(row?.total_contratos_municipais ?? 0),
    valor_total_contratos_cents: Number(row?.valor_total_contratos_cents ?? 0),
    total_despesas_tcesp: Number(row?.total_despesas_tcesp ?? 0),
    redflags_doador_fornecedor: Number(row?.redflags_doador_fornecedor ?? 0),
    redflags_fornecedor_sancionado: Number(row?.redflags_fornecedor_sancionado ?? 0),
    redflags_concentracao: Number(row?.redflags_concentracao ?? 0),
    redflags_socios_comum: Number(row?.redflags_socios_comum ?? 0),
    total_registros_custodia_sha256: Number(row?.total_registros_custodia_sha256 ?? 0),
  };
}

export function getDashboardOverview() {
  const kpis = getKpis();
  const recentTransfers = queryAll<TransferRow>(
    `SELECT mt.*, am.source_agency, am.collected_at_utc, am.is_seed_demo
     FROM municipal_transfers mt
     JOIN audit_manifest am ON am.id = mt.audit_manifest_id
     ORDER BY mt.year DESC, mt.amount_total_cents DESC
     LIMIT 6`
  );

  const topContracts = queryAll<ContractRow>(
    `SELECT mc.*, am.source_agency, am.collected_at_utc, am.is_seed_demo
     FROM municipal_contracts_tcesp mc
     JOIN audit_manifest am ON am.id = mc.audit_manifest_id
     ORDER BY mc.current_amount_cents DESC
     LIMIT 6`
  );

  const custodyBreakdown = queryAll<{
    source_agency: string;
    total: number;
    real_count: number;
    last_collected: string;
  }>(
    `SELECT source_agency,
            COUNT(*) AS total,
            SUM(CASE WHEN is_seed_demo = 0 THEN 1 ELSE 0 END) AS real_count,
            MAX(collected_at_utc) AS last_collected
     FROM audit_manifest
     GROUP BY source_agency
     ORDER BY total DESC`
  );

  const recentSignals = queryAll<{
    id: number;
    rule: string;
    type: string;
    severity: string;
    explanation: string;
    amount_cents: number | null;
  }>(
    `SELECT s.id, rr.rule, s.type, s.severity, s.explanation, s.amount_cents
     FROM signal s
     JOIN rule_run rr ON rr.id = s.rule_run_id
     ORDER BY CASE s.severity WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
              COALESCE(s.amount_cents, 0) DESC
     LIMIT 5`
  );

  return { kpis, recentTransfers, topContracts, custodyBreakdown, recentSignals };
}

export function getPoliticiansList(filters?: {
  q?: string;
  office?: string;
  party?: string;
  result?: string;
  year?: string;
}): PoliticianSummary[] {
  const clauses = [
    "ph.electoral_unit = '64033'",
    "COALESCE(am.is_seed_demo, 0) = 0",
  ];
  const params: Array<string | number> = [];

  if (filters?.q && filters.q.trim()) {
    const like = `%${foldQueryTerm(filters.q.trim())}%`;
    clauses.push(
      `(${sqlAccentFold("ph.ballot_name")} LIKE ? OR ${sqlAccentFold("ph.full_name")} LIKE ? OR ${sqlAccentFold("ph.party_abbr")} LIKE ?)`
    );
    params.push(like, like, like);
  }
  if (filters?.year && filters.year !== "ALL") {
    const yr = Number(filters.year);
    if (Number.isInteger(yr)) {
      clauses.push("ph.year = ?");
      params.push(yr);
    }
  }
  if (filters?.office && filters.office !== "ALL") {
    clauses.push("ph.office = ?");
    params.push(filters.office);
  }
  if (filters?.party && filters.party !== "ALL") {
    clauses.push("ph.party_abbr = ?");
    params.push(filters.party);
  }
  if (filters?.result && filters.result !== "ALL") {
    if (filters.result === "ELEITO") {
      clauses.push("ph.result LIKE 'ELEITO%'");
    } else {
      clauses.push("ph.result NOT LIKE 'ELEITO%'");
    }
  }

  const sql = `
    SELECT
      ph.person_id,
      ph.ballot_name,
      ph.full_name,
      ph.office,
      ph.party_abbr,
      ph.party_name,
      ph.year,
      ph.candidate_number,
      ph.tse_candidacy_id,
      ph.electoral_unit,
      ph.municipality,
      ph.result,
      ph.candidacy_status,
      ph.occupation,
      ph.education,
      COALESCE(ph.payload_sha256, am.payload_sha256, '') AS payload_sha256,
      COALESCE(ph.official_verify_url, am.endpoint_or_url, '') AS official_verify_url,
      am.collected_at_utc,
      am.source_agency,
      COALESCE(am.is_seed_demo, 1) AS is_seed_demo,
      COALESCE((SELECT SUM(da.value_cents) FROM declared_assets da WHERE da.person_id = ph.person_id AND da.year = ph.year), 0) AS total_assets_cents,
      COALESCE((SELECT SUM(cd.amount_cents) FROM campaign_donation cd WHERE cd.tse_candidacy_id = ph.tse_candidacy_id AND cd.year = ph.year), 0) AS total_donations_cents,
      COALESCE((SELECT COUNT(*) FROM campaign_donation cd WHERE cd.tse_candidacy_id = ph.tse_candidacy_id AND cd.year = ph.year), 0) AS donations_count,
      COALESCE((SELECT SUM(ce.amount_cents) FROM campaign_expense ce WHERE ce.tse_candidacy_id = ph.tse_candidacy_id AND ce.year = ph.year), 0) AS total_expenses_cents,
      COALESCE((SELECT COUNT(*) FROM campaign_expense ce WHERE ce.tse_candidacy_id = ph.tse_candidacy_id AND ce.year = ph.year), 0) AS expenses_count,
      COALESCE((SELECT COUNT(*) FROM candidate_supplier_partner csp WHERE csp.person_id = ph.person_id), 0) AS supplier_partner_alerts
    FROM politician_history ph
    LEFT JOIN audit_manifest am ON am.id = ph.audit_manifest_id
    WHERE ${clauses.join(" AND ")}
    ORDER BY
      ph.year DESC,
      CASE ph.office WHEN 'PREFEITO' THEN 1 WHEN 'VICE-PREFEITO' THEN 2 WHEN 'VEREADOR' THEN 3 ELSE 4 END,
      CASE WHEN ph.result LIKE 'ELEITO%' THEN 0 ELSE 1 END,
      ph.ballot_name ASC
  `;

  return queryAll<PoliticianSummary>(sql, ...params);
}

export function getPoliticianDetail(personId: number) {
  const candidacy = queryOne<Record<string, unknown>>(
    `SELECT ph.*, am.source_agency, am.collected_at_utc, am.is_seed_demo
     FROM politician_history ph
     LEFT JOIN audit_manifest am ON am.id = ph.audit_manifest_id
     WHERE ph.person_id = ? AND ph.electoral_unit = '64033'
     ORDER BY ph.year DESC
     LIMIT 1`,
    personId
  );

  if (!candidacy) return null;

  const assets = queryAll<{
    asset_order: number;
    asset_type: string;
    description: string;
    value_cents: number;
    source_updated_at: string;
  }>(
    `SELECT asset_order, asset_type, description, value_cents, source_updated_at
     FROM declared_assets
     WHERE person_id = ?
     ORDER BY year DESC, value_cents DESC`,
    personId
  );

  const donations = queryAll<{
    id: number;
    year: number;
    tse_receipt_id: string;
    receipt_date: string;
    amount_cents: number;
    origin: string;
    species: string;
    donor_cpf_cnpj: string;
    donor_name: string;
    donor_municipality: string | null;
    payload_sha256: string | null;
    official_verify_url: string | null;
    collected_at_utc: string | null;
    is_seed_demo: number | null;
  }>(
    `SELECT cd.id, cd.year, cd.tse_receipt_id, cd.receipt_date, cd.amount_cents,
            cd.origin, cd.species, cd.donor_cpf_cnpj, cd.donor_name, cd.donor_municipality,
            cd.payload_sha256, am.endpoint_or_url AS official_verify_url, am.collected_at_utc, am.is_seed_demo
     FROM campaign_donation cd
     LEFT JOIN audit_manifest am ON am.id = cd.audit_manifest_id
     WHERE cd.tse_candidacy_id = ?
     ORDER BY cd.amount_cents DESC`,
    String(candidacy.tse_candidacy_id)
  );

  const rawExpenses = queryAll<{
    id: number;
    year: number;
    tse_expense_id: string;
    document_type: string | null;
    document_number: string | null;
    expense_date: string | null;
    amount_cents: number;
    origin: string | null;
    description: string | null;
    supplier_cpf_cnpj: string;
    supplier_name: string;
    payload_sha256: string | null;
    official_verify_url: string | null;
    collected_at_utc: string | null;
    is_seed_demo: number | null;
  }>(
    `SELECT ce.id, ce.year, ce.tse_expense_id, ce.document_type, ce.document_number,
            ce.expense_date, ce.amount_cents, ce.origin, ce.description,
            ce.supplier_cpf_cnpj, ce.supplier_name, ce.payload_sha256,
            am.endpoint_or_url AS official_verify_url, am.collected_at_utc, am.is_seed_demo
     FROM campaign_expense ce
     LEFT JOIN audit_manifest am ON am.id = ce.audit_manifest_id
     WHERE ce.tse_candidacy_id = ?
     ORDER BY ce.amount_cents DESC`,
    String(candidacy.tse_candidacy_id)
  );

  const rawPartnerLinks = queryAll<{
    id: number;
    company_id: number;
    cnpj: string;
    legal_name: string;
    partner_role: string;
    partner_since: string | null;
    payments_total_cents: number;
    payments_count: number;
    paid_by_self: number;
  }>(
    `SELECT csp.*, c.cnpj, c.legal_name
     FROM candidate_supplier_partner csp
     JOIN companies c ON c.id = csp.company_id
     WHERE csp.person_id = ?`,
    personId
  );

  const qsaMap = getCompanyProfilesMap([
    ...rawExpenses.map((e) => e.supplier_cpf_cnpj),
    ...rawPartnerLinks.map((p) => p.cnpj),
  ]);

  const expenses = rawExpenses.map((e) => {
    const profile = qsaMap.get(normalizeCnpj14(e.supplier_cpf_cnpj));
    return {
      ...e,
      partners: profile?.partners ?? [],
      legal_nature: profile?.legal_nature ?? null,
    };
  });

  const partnerLinks = rawPartnerLinks.map((p) => {
    const profile = qsaMap.get(normalizeCnpj14(p.cnpj));
    return {
      ...p,
      partners: profile?.partners ?? [],
      legal_nature: profile?.legal_nature ?? null,
    };
  });

  const rawDonorSupplierFlags = queryAll<Record<string, unknown>>(
    `SELECT *
     FROM vw_redflag_doador_fornecedor
     WHERE UPPER(candidate_ballot_name) = UPPER(?)`,
    String(candidacy.ballot_name)
  );

  const flagProfiles = getCompanyProfilesMap(
    rawDonorSupplierFlags.map((r) => String(r.supplier_cnpj ?? ""))
  );
  const donorSupplierFlags = rawDonorSupplierFlags.map((r): Record<string, unknown> => {
    const profile = flagProfiles.get(normalizeCnpj14(String(r.supplier_cnpj ?? "")));
    return {
      ...r,
      partners: profile?.partners ?? [],
      legal_nature: profile?.legal_nature ?? null,
    };
  });

  return {
    candidacy,
    assets,
    donations,
    expenses,
    partnerLinks,
    donorSupplierFlags,
  };
}

export function getDinheiroQueChegou(filters?: {
  q?: string;
  year?: string;
  area?: string;
  status?: string;
}) {
  const clauses = ["1=1"];
  const params: Array<string | number> = [];

  if (filters?.q && filters.q.trim()) {
    const like = `%${foldQueryTerm(filters.q.trim())}%`;
    clauses.push(
      `(${sqlAccentFold("mt.parliamentarian_name")} LIKE ? OR ${sqlAccentFold("mt.object_description")} LIKE ? OR ${sqlAccentFold("mt.transfer_code")} LIKE ? OR ${sqlAccentFold("COALESCE(mt.amendment_number, '')")} LIKE ?)`
    );
    params.push(like, like, like, like);
  }
  if (filters?.year && filters.year !== "ALL") {
    const yr = Number(filters.year);
    if (Number.isInteger(yr)) {
      clauses.push("mt.year = ?");
      params.push(yr);
    }
  }
  if (filters?.area && filters.area !== "ALL") {
    clauses.push("mt.public_policy_area = ?");
    params.push(filters.area);
  }
  if (filters?.status && filters.status !== "ALL") {
    clauses.push("mt.status = ?");
    params.push(filters.status);
  }

  const rawRows = queryAll<TransferRow>(
    `SELECT mt.*, am.source_agency, am.collected_at_utc, am.is_seed_demo
     FROM municipal_transfers mt
     JOIN audit_manifest am ON am.id = mt.audit_manifest_id
     WHERE ${clauses.join(" AND ")}
     ORDER BY mt.year DESC, mt.amount_total_cents DESC`,
    ...params
  );

  const transferProfiles = getCompanyProfilesMap(
    rawRows.flatMap((r) => [r.executor_cnpj, r.beneficiary_cnpj])
  );

  const rows = rawRows.map((r) => {
    const execProfile = transferProfiles.get(normalizeCnpj14(r.executor_cnpj));
    const benProfile = transferProfiles.get(normalizeCnpj14(r.beneficiary_cnpj));
    return {
      ...r,
      executor_partners: execProfile?.partners ?? [],
      executor_legal_nature: execProfile?.legal_nature ?? null,
      beneficiary_partners: benProfile?.partners ?? [],
    };
  });

  const years = queryAll<{ year: number }>(
    "SELECT DISTINCT year FROM municipal_transfers ORDER BY year DESC"
  ).map((r) => r.year);

  const areas = queryAll<{ public_policy_area: string }>(
    "SELECT DISTINCT public_policy_area FROM municipal_transfers WHERE public_policy_area IS NOT NULL ORDER BY public_policy_area"
  ).map((r) => r.public_policy_area);

  const statuses = queryAll<{ status: string }>(
    "SELECT DISTINCT status FROM municipal_transfers WHERE status IS NOT NULL ORDER BY status"
  ).map((r) => r.status);

  const byYear = queryAll<{
    year: number;
    count: number;
    total_cents: number;
    paid_cents: number;
  }>(
    `SELECT year,
            COUNT(*) AS count,
            SUM(amount_total_cents) AS total_cents,
            SUM(amount_paid_cents) AS paid_cents
     FROM municipal_transfers
     GROUP BY year
     ORDER BY year ASC`
  );

  const byParliamentarian = queryAll<{
    parliamentarian_name: string;
    count: number;
    total_cents: number;
    paid_cents: number;
  }>(
    `SELECT parliamentarian_name,
            COUNT(*) AS count,
            SUM(amount_total_cents) AS total_cents,
            SUM(amount_paid_cents) AS paid_cents
     FROM municipal_transfers
     GROUP BY parliamentarian_name
     ORDER BY total_cents DESC
     LIMIT 10`
  );

  return { rows, years, areas, statuses, byYear, byParliamentarian };
}

function findCompanyMatchesByPartnerName(like: string): {
  companyIds: number[];
  cnpjs: string[];
} {
  const rows = queryAll<{ company_id: number; cnpj: string }>(
    `SELECT DISTINCT company_id, cnpj
     FROM company_partner
     WHERE ${sqlAccentFold("partner_name")} LIKE ?
     LIMIT 60`,
    like
  );
  return {
    companyIds: Array.from(
      new Set(rows.map((r) => r.company_id).filter((id) => Number.isInteger(id)))
    ),
    cnpjs: Array.from(new Set(rows.map((r) => r.cnpj).filter(Boolean))),
  };
}

export function getContractsList(filters?: {
  q?: string;
  year?: string;
  agency?: string;
  modality?: string;
  sort?: string;
  minAmountCents?: number;
  limit?: number;
  offset?: number;
}) {
  const clauses = ["1=1"];
  const params: Array<string | number> = [];

  if (filters?.q && filters.q.trim()) {
    const like = `%${foldQueryTerm(filters.q.trim())}%`;
    const partnerMatch = findCompanyMatchesByPartnerName(like);
    const searchParts = [
      `${sqlAccentFold("mc.supplier_name")} LIKE ?`,
      `mc.supplier_cnpj LIKE ?`,
      `${sqlAccentFold("mc.object_description")} LIKE ?`,
      `${sqlAccentFold("mc.contract_number")} LIKE ?`,
    ];
    params.push(like, like, like, like);

    if (partnerMatch.companyIds.length > 0) {
      searchParts.push(`mc.company_id IN (${partnerMatch.companyIds.map(() => "?").join(", ")})`);
      params.push(...partnerMatch.companyIds);
    }
    if (partnerMatch.cnpjs.length > 0) {
      searchParts.push(`mc.supplier_cnpj IN (${partnerMatch.cnpjs.map(() => "?").join(", ")})`);
      params.push(...partnerMatch.cnpjs);
    }
    clauses.push(`(${searchParts.join(" OR ")})`);
  }
  if (filters?.year && filters.year !== "ALL") {
    const yr = Number(filters.year);
    if (Number.isInteger(yr)) {
      clauses.push("mc.year = ?");
      params.push(yr);
    }
  }
  if (filters?.agency && filters.agency !== "ALL") {
    clauses.push("mc.agency_name = ?");
    params.push(filters.agency);
  }
  if (filters?.modality && filters.modality !== "ALL") {
    clauses.push("mc.bidding_modality = ?");
    params.push(filters.modality);
  }
  if (filters?.minAmountCents && filters.minAmountCents > 0) {
    clauses.push("mc.current_amount_cents >= ?");
    params.push(Math.floor(filters.minAmountCents));
  }

  const orderBy =
    filters?.sort === "recent"
      ? "mc.signature_date DESC, mc.year DESC, mc.current_amount_cents DESC"
      : filters?.sort === "additives_desc"
      ? "mc.additives_amount_cents DESC, mc.current_amount_cents DESC"
      : "mc.current_amount_cents DESC, mc.year DESC";

  const limit = Math.min(Math.max(Number(filters?.limit ?? 40), 1), 150);
  const offset = Math.max(Number(filters?.offset ?? 0), 0);

  const agg = queryOne<{ total_count: number; total_cents: number }>(
    `SELECT COUNT(*) AS total_count, COALESCE(SUM(mc.current_amount_cents), 0) AS total_cents
     FROM municipal_contracts_tcesp mc
     WHERE ${clauses.join(" AND ")}`,
    ...params
  );

  const rawRows = queryAll<ContractRow>(
    `SELECT mc.*, am.source_agency, am.collected_at_utc, am.is_seed_demo
     FROM municipal_contracts_tcesp mc
     JOIN audit_manifest am ON am.id = mc.audit_manifest_id
     WHERE ${clauses.join(" AND ")}
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset
  );

  const contractProfiles = getCompanyProfilesMap(rawRows.map((r) => r.supplier_cnpj));
  const rows = rawRows.map((r) => {
    const profile = contractProfiles.get(normalizeCnpj14(r.supplier_cnpj));
    return {
      ...r,
      partners: profile?.partners ?? [],
      legal_nature: profile?.legal_nature ?? null,
      registry_status: profile?.registry_status ?? null,
    };
  });

  const years = queryAll<{ year: number }>(
    "SELECT DISTINCT year FROM municipal_contracts_tcesp ORDER BY year DESC"
  ).map((r) => r.year);

  const agencies = queryAll<{ agency_name: string }>(
    "SELECT DISTINCT agency_name FROM municipal_contracts_tcesp ORDER BY agency_name"
  ).map((r) => r.agency_name);

  const modalities = queryAll<{ bidding_modality: string }>(
    "SELECT DISTINCT bidding_modality FROM municipal_contracts_tcesp ORDER BY bidding_modality"
  ).map((r) => r.bidding_modality);

  return {
    rows,
    totalCount: Number(agg?.total_count ?? 0),
    totalCents: Number(agg?.total_cents ?? 0),
    years,
    agencies,
    modalities,
  };
}

export function getExpensesList(filters?: {
  q?: string;
  year?: string;
  eventType?: string;
  agency?: string;
  sort?: string;
  minAmountCents?: number;
  limit?: number;
  offset?: number;
}) {
  const clauses = ["1=1"];
  const params: Array<string | number> = [];

  if (filters?.q && filters.q.trim()) {
    const like = `%${foldQueryTerm(filters.q.trim())}%`;
    const partnerMatch = findCompanyMatchesByPartnerName(like);
    const searchParts = [
      `${sqlAccentFold("me.supplier_name")} LIKE ?`,
      `${sqlAccentFold("me.commitment_number")} LIKE ?`,
      `COALESCE(me.supplier_doc_raw, '') LIKE ?`,
      `${sqlAccentFold("COALESCE(me.history_description, '')")} LIKE ?`,
    ];
    params.push(like, like, like, like);

    if (partnerMatch.companyIds.length > 0) {
      searchParts.push(`me.company_id IN (${partnerMatch.companyIds.map(() => "?").join(", ")})`);
      params.push(...partnerMatch.companyIds);
    }
    if (partnerMatch.cnpjs.length > 0) {
      searchParts.push(`me.supplier_cpf_cnpj IN (${partnerMatch.cnpjs.map(() => "?").join(", ")})`);
      params.push(...partnerMatch.cnpjs);
      for (const cnpj of partnerMatch.cnpjs.slice(0, 25)) {
        searchParts.push(`COALESCE(me.supplier_doc_raw, '') LIKE ?`);
        params.push(`%${cnpj}%`);
      }
    }
    clauses.push(`(${searchParts.join(" OR ")})`);
  }
  if (filters?.year && filters.year !== "ALL") {
    const yr = Number(filters.year);
    if (Number.isInteger(yr)) {
      clauses.push("me.year = ?");
      params.push(yr);
    }
  }
  if (filters?.eventType && filters.eventType !== "ALL") {
    clauses.push("me.event_type = ?");
    params.push(filters.eventType);
  }
  if (filters?.agency && filters.agency !== "ALL") {
    clauses.push("me.agency_name = ?");
    params.push(filters.agency);
  }
  if (filters?.minAmountCents && filters.minAmountCents > 0) {
    clauses.push("me.amount_cents >= ?");
    params.push(Math.floor(filters.minAmountCents));
  }

  const orderBy =
    filters?.sort === "amount_desc"
      ? "me.amount_cents DESC, me.year DESC, me.month DESC"
      : "me.year DESC, me.month DESC, me.amount_cents DESC";

  const limit = Math.min(Math.max(Number(filters?.limit ?? 50), 1), 150);
  const offset = Math.max(Number(filters?.offset ?? 0), 0);

  const agg = queryOne<{ total_count: number; total_cents: number }>(
    `SELECT COUNT(*) AS total_count, COALESCE(SUM(me.amount_cents), 0) AS total_cents
     FROM municipal_expenses_tcesp me
     WHERE ${clauses.join(" AND ")}`,
    ...params
  );

  const rawRows = queryAll<ExpenseRow>(
    `SELECT me.*, am.source_agency, am.collected_at_utc, am.is_seed_demo
     FROM municipal_expenses_tcesp me
     JOIN audit_manifest am ON am.id = me.audit_manifest_id
     WHERE ${clauses.join(" AND ")}
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset
  );

  const expenseProfiles = getCompanyProfilesMap(
    rawRows.map((r) => normalizeCnpj14(r.supplier_cpf_cnpj) || normalizeCnpj14(r.supplier_doc_raw))
  );
  const rows = rawRows.map((r) => {
    const cnpj14 = normalizeCnpj14(r.supplier_cpf_cnpj) || normalizeCnpj14(r.supplier_doc_raw);
    const profile = cnpj14 ? expenseProfiles.get(cnpj14) : undefined;
    return {
      ...r,
      partners: profile?.partners ?? [],
      legal_nature: profile?.legal_nature ?? null,
    };
  });

  const eventTypes = queryAll<{ event_type: string }>(
    "SELECT DISTINCT event_type FROM municipal_expenses_tcesp ORDER BY event_type"
  ).map((r) => r.event_type);

  const agencies = queryAll<{ agency_name: string }>(
    "SELECT DISTINCT agency_name FROM municipal_expenses_tcesp ORDER BY agency_name"
  ).map((r) => r.agency_name);

  return {
    rows,
    totalCount: Number(agg?.total_count ?? 0),
    totalCents: Number(agg?.total_cents ?? 0),
    eventTypes,
    agencies,
  };
}

export function getRedFlagsReport() {
  const rf1Raw = queryAll<Record<string, unknown>>(
    "SELECT * FROM vw_redflag_doador_fornecedor ORDER BY total_contracted_cents DESC"
  );
  const rf2Raw = queryAll<Record<string, unknown>>(
    "SELECT * FROM vw_redflag_fornecedor_sancionado ORDER BY contract_amount_cents DESC"
  );
  const rf3Raw = queryAll<Record<string, unknown>>(
    `SELECT * FROM vw_redflag_concentracao_contratos
     WHERE concentration_alert_type != 'MONITORAMENTO_PADRAO'
     ORDER BY sum_current_cents DESC`
  );
  const rf4Raw = queryAll<Record<string, unknown>>(
    "SELECT * FROM vw_redflag_socios_em_comum ORDER BY company_a_contracts_cents DESC"
  );
  const cspRaw = queryAll<Record<string, unknown>>(
    `SELECT csp.*, p.canonical_name AS politician_name, ph.ballot_name, ph.office, ph.party_abbr,
            c.cnpj, c.legal_name AS company_name
     FROM candidate_supplier_partner csp
     JOIN people p ON p.id = csp.person_id
     JOIN politician_history ph ON ph.person_id = csp.person_id AND ph.electoral_unit = '64033'
     JOIN companies c ON c.id = csp.company_id`
  );

  const allCnpjs: Array<string | null | undefined> = [
    ...rf1Raw.map((r) => String(r.supplier_cnpj ?? "")),
    ...rf2Raw.map((r) => String(r.supplier_cnpj ?? "")),
    ...rf3Raw.map((r) => String(r.supplier_cnpj ?? "")),
    ...rf4Raw.flatMap((r) => [String(r.company_a_cnpj ?? ""), String(r.company_b_cnpj ?? "")]),
    ...cspRaw.map((r) => String(r.cnpj ?? "")),
  ];
  const profiles = getCompanyProfilesMap(allCnpjs);

  const enrichSingle = (
    row: Record<string, unknown>,
    cnpjField: string
  ): Record<string, unknown> => {
    const profile = profiles.get(normalizeCnpj14(String(row[cnpjField] ?? "")));
    return {
      ...row,
      partners: profile?.partners ?? [],
      legal_nature: profile?.legal_nature ?? null,
      registry_status: profile?.registry_status ?? null,
    };
  };

  const rf1 = rf1Raw.map((r) => enrichSingle(r, "supplier_cnpj"));
  const rf2 = rf2Raw.map((r) => enrichSingle(r, "supplier_cnpj"));
  const rf3 = rf3Raw.map((r) => enrichSingle(r, "supplier_cnpj"));
  const csp = cspRaw.map((r) => enrichSingle(r, "cnpj"));
  const rf4 = rf4Raw.map((r): Record<string, unknown> => {
    const profA = profiles.get(normalizeCnpj14(String(r.company_a_cnpj ?? "")));
    const profB = profiles.get(normalizeCnpj14(String(r.company_b_cnpj ?? "")));
    return {
      ...r,
      company_a_partners: profA?.partners ?? [],
      company_b_partners: profB?.partners ?? [],
      company_a_legal_nature: profA?.legal_nature ?? null,
      company_b_legal_nature: profB?.legal_nature ?? null,
    };
  });

  return { rf1, rf2, rf3, rf4, csp };
}

export interface GraphNodePayload {
  id: string;
  kind: "politician" | "person" | "company" | "agency";
  label: string;
  subtitle: string;
  amountCents?: number;
  flagged?: boolean;
  href?: string;
  partners?: CompanyPartnerSummary[];
  legalNature?: string | null;
}

export interface GraphEdgePayload {
  id: string;
  source: string;
  target: string;
  label: string;
  kind: "donation" | "qsa" | "contract" | "sanction";
  amountCents?: number;
}

export function getGraphData(): { nodes: GraphNodePayload[]; edges: GraphEdgePayload[] } {
  const nodesMap = new Map<string, GraphNodePayload>();
  const edges: GraphEdgePayload[] = [];

  const pols = queryAll<{
    person_id: number;
    ballot_name: string;
    office: string;
    party_abbr: string;
    result: string;
  }>(
    `SELECT ph.person_id, ph.ballot_name, ph.office, ph.party_abbr, ph.result
     FROM politician_history ph
     WHERE ph.electoral_unit = '64033'
       AND (
         ph.person_id IN (SELECT DISTINCT person_id FROM campaign_org WHERE person_id IS NOT NULL)
         OR ph.person_id IN (SELECT DISTINCT person_id FROM candidate_supplier_partner)
         OR (ph.office IN ('PREFEITO', 'VICE-PREFEITO') AND ph.result LIKE 'ELEITO%')
       )
     ORDER BY ph.year DESC
     LIMIT 24`
  );

  for (const p of pols) {
    nodesMap.set(`person-${p.person_id}`, {
      id: `person-${p.person_id}`,
      kind: "politician",
      label: p.ballot_name,
      subtitle: `${p.office} · ${p.party_abbr}`,
      href: `/politicos/${p.person_id}`,
    });
  }

  const dons = queryAll<{
    donor_person_id: number | null;
    donor_name: string;
    donor_cpf_cnpj: string;
    amount_cents: number;
    candidate_person_id: number;
  }>(
    `SELECT cd.donor_person_id, cd.donor_name, cd.donor_cpf_cnpj, cd.amount_cents,
            ph.person_id AS candidate_person_id
     FROM campaign_donation cd
     JOIN politician_history ph ON ph.year = cd.year AND ph.tse_candidacy_id = cd.tse_candidacy_id
     WHERE ph.electoral_unit = '64033'`
  );

  for (const d of dons) {
    const donorId = d.donor_person_id ? `person-${d.donor_person_id}` : `donor-${d.donor_cpf_cnpj}`;
    if (!nodesMap.has(donorId)) {
      nodesMap.set(donorId, {
        id: donorId,
        kind: "person",
        label: d.donor_name,
        subtitle: "Doador de Campanha",
        flagged: true,
      });
    }
    edges.push({
      id: `don-${donorId}-person-${d.candidate_person_id}`,
      source: donorId,
      target: `person-${d.candidate_person_id}`,
      label: "Doou em campanha",
      kind: "donation",
      amountCents: d.amount_cents,
    });
  }

  const topContracts = queryAll<{
    company_id: number | null;
    supplier_cnpj: string;
    supplier_name: string;
    agency_name: string;
    total_cents: number;
  }>(
    `SELECT mc.company_id, mc.supplier_cnpj, mc.supplier_name, mc.agency_name,
            SUM(mc.current_amount_cents) AS total_cents
     FROM municipal_contracts_tcesp mc
     GROUP BY mc.company_id, mc.supplier_cnpj, mc.supplier_name, mc.agency_name
     ORDER BY total_cents DESC
     LIMIT 10`
  );

  const topCompanyIds = new Set<number>(
    topContracts.map((c) => c.company_id).filter((id): id is number => id != null)
  );

  const qsaRows = queryAll<{
    company_id: number;
    cnpj: string;
    legal_name: string;
    partner_name: string;
    partner_person_id: number | null;
    role: string;
    has_sanction: number;
    has_candidate_link: number;
  }>(
    `SELECT cp.company_id, cp.cnpj, c.legal_name, cp.partner_name, cp.partner_person_id, cp.role,
            EXISTS(SELECT 1 FROM sanction s WHERE s.company_id = cp.company_id) AS has_sanction,
            EXISTS(SELECT 1 FROM candidate_supplier_partner csp WHERE csp.company_id = cp.company_id) AS has_candidate_link
     FROM company_partner cp
     JOIN companies c ON c.id = cp.company_id
     ORDER BY cp.partner_person_id DESC NULLS LAST,
       CASE WHEN UPPER(cp.role) LIKE '%ADMINISTRADOR%' OR UPPER(cp.role) LIKE '%TITULAR%' THEN 0 ELSE 1 END,
       cp.partner_name ASC`
  );

  const addedPartnersPerCompany = new Map<number, number>();
  for (const q of qsaRows) {
    const isPriority =
      q.partner_person_id !== null ||
      Boolean(q.has_sanction) ||
      Boolean(q.has_candidate_link) ||
      topCompanyIds.has(q.company_id);
    if (!isPriority) continue;

    const prevCount = addedPartnersPerCompany.get(q.company_id) ?? 0;
    if (q.partner_person_id === null && prevCount >= 2) continue;
    addedPartnersPerCompany.set(q.company_id, prevCount + 1);

    const compId = `company-${q.company_id}`;
    if (!nodesMap.has(compId)) {
      nodesMap.set(compId, {
        id: compId,
        kind: "company",
        label: q.legal_name,
        subtitle: q.has_sanction ? `CNPJ ${q.cnpj} · SANÇÃO CEIS` : `CNPJ ${q.cnpj}`,
        flagged: Boolean(q.has_sanction),
      });
    }
    const partnerId = q.partner_person_id ? `person-${q.partner_person_id}` : `partner-${q.partner_name}`;
    if (!nodesMap.has(partnerId)) {
      nodesMap.set(partnerId, {
        id: partnerId,
        kind: "person",
        label: q.partner_name,
        subtitle: q.role,
      });
    }
    edges.push({
      id: `qsa-${partnerId}-${compId}`,
      source: partnerId,
      target: compId,
      label: q.role || "Sócio (QSA)",
      kind: "qsa",
    });
  }

  for (const c of topContracts) {
    const agencyId = c.agency_name.includes("CÂMARA") ? "agency-camara" : "agency-prefeitura";
    if (!nodesMap.has(agencyId)) {
      nodesMap.set(agencyId, {
        id: agencyId,
        kind: "agency",
        label: agencyId === "agency-camara" ? "Câmara Municipal" : "Prefeitura de Embu-Guaçu",
        subtitle: "Órgão Contratante",
      });
    }
    const compId = c.company_id ? `company-${c.company_id}` : `cnpj-${c.supplier_cnpj}`;
    if (!nodesMap.has(compId)) {
      nodesMap.set(compId, {
        id: compId,
        kind: "company",
        label: c.supplier_name,
        subtitle: `CNPJ ${c.supplier_cnpj}`,
        amountCents: c.total_cents,
      });
    }
    edges.push({
      id: `contract-${agencyId}-${compId}`,
      source: agencyId,
      target: compId,
      label: "Contrato Municipal",
      kind: "contract",
      amountCents: c.total_cents,
    });
  }

  const companyCnpjs = Array.from(nodesMap.values())
    .filter((n) => n.kind === "company")
    .map((n) => normalizeCnpj14(n.subtitle))
    .filter(Boolean);
  const graphProfiles = getCompanyProfilesMap(companyCnpjs);

  for (const node of nodesMap.values()) {
    if (node.kind === "company") {
      const profile = graphProfiles.get(normalizeCnpj14(node.subtitle));
      if (profile) {
        node.partners = profile.partners;
        node.legalNature = profile.legal_nature;
      }
    }
  }

  const connectedIds = new Set<string>();
  for (const e of edges) {
    connectedIds.add(e.source);
    connectedIds.add(e.target);
  }

  return {
    nodes: Array.from(nodesMap.values()).filter((n) => connectedIds.has(n.id)),
    edges,
  };
}

export function searchGlobal(query: string) {
  const q = query.trim();
  if (q.length < 2) return [];
  const like = `%${foldQueryTerm(q)}%`;

  const politicians = queryAll<{
    person_id: number;
    ballot_name: string;
    office: string;
    party_abbr: string;
    year: number;
  }>(
    `SELECT person_id, ballot_name, office, party_abbr, year
     FROM politician_history
     WHERE electoral_unit = '64033' AND (${sqlAccentFold("ballot_name")} LIKE ? OR ${sqlAccentFold("full_name")} LIKE ?)
     ORDER BY year DESC
     LIMIT 5`,
    like,
    like
  );

  const admins = queryAll<{
    person_name: string;
    role_title: string;
    department_name: string;
    mandate_period: string;
  }>(
    `SELECT person_name, role_title, department_name, mandate_period
     FROM municipal_administration
     WHERE ${sqlAccentFold("person_name")} LIKE ? OR ${sqlAccentFold("department_name")} LIKE ? OR ${sqlAccentFold("role_title")} LIKE ?
     ORDER BY mandate_period DESC
     LIMIT 4`,
    like,
    like,
    like
  );

  const laws = queryAll<{
    title: string;
    summary: string;
    norma_type: string;
    year: number;
  }>(
    `SELECT title, summary, norma_type, year
     FROM municipal_laws
     WHERE ${sqlAccentFold("title")} LIKE ? OR ${sqlAccentFold("summary")} LIKE ? OR ${sqlAccentFold("norma_number")} LIKE ?
     ORDER BY year DESC
     LIMIT 4`,
    like,
    like,
    like
  );

  const matters = queryAll<{
    title: string;
    summary: string;
    matter_type: string;
    year: number;
  }>(
    `SELECT title, summary, matter_type, year
     FROM legislative_matters
     WHERE ${sqlAccentFold("title")} LIKE ? OR ${sqlAccentFold("summary")} LIKE ? OR ${sqlAccentFold("author_name")} LIKE ?
     ORDER BY year DESC
     LIMIT 4`,
    like,
    like,
    like
  );

  const transfers = queryAll<{
    transfer_code: string;
    parliamentarian_name: string;
    year: number;
    amount_total_cents: number;
  }>(
    `SELECT transfer_code, parliamentarian_name, year, amount_total_cents
     FROM municipal_transfers
     WHERE ${sqlAccentFold("parliamentarian_name")} LIKE ? OR ${sqlAccentFold("object_description")} LIKE ? OR ${sqlAccentFold("transfer_code")} LIKE ?
     LIMIT 5`,
    like,
    like,
    like
  );

  const contracts = queryAll<{
    contract_number: string;
    supplier_name: string;
    supplier_cnpj: string;
    current_amount_cents: number;
  }>(
    `SELECT contract_number, supplier_name, supplier_cnpj, current_amount_cents
     FROM municipal_contracts_tcesp
     WHERE ${sqlAccentFold("supplier_name")} LIKE ? OR supplier_cnpj LIKE ? OR ${sqlAccentFold("object_description")} LIKE ?
     LIMIT 5`,
    like,
    like,
    like
  );

  const partners = queryAll<{
    partner_name: string;
    role: string;
    cnpj: string;
    legal_name: string;
  }>(
    `SELECT cp.partner_name, cp.role, cp.cnpj, c.legal_name
     FROM company_partner cp
     JOIN companies c ON c.id = cp.company_id
     WHERE ${sqlAccentFold("cp.partner_name")} LIKE ?
     LIMIT 5`,
    like
  );

  return [
    ...partners.map((pt) => ({
      type: "Sócio / Dono (QSA)",
      title: pt.partner_name,
      subtitle: `${pt.role} · ${pt.legal_name} (CNPJ ${pt.cnpj})`,
      href: `/socios/${encodeURIComponent(pt.partner_name)}`,
    })),
    ...admins.map((a) => ({
      type: "Gestão Municipal",
      title: a.person_name,
      subtitle: `${a.role_title} · ${a.department_name} (${a.mandate_period})`,
      href: `/politicos?tab=gestao`,
    })),
    ...politicians.map((p) => ({
      type: "Político / Candidatura",
      title: p.ballot_name,
      subtitle: `${p.office} (${p.party_abbr}) · ${p.year}`,
      href: `/politicos/${p.person_id}`,
    })),
    ...laws.map((l) => ({
      type: "Lei / Norma Aprovada",
      title: l.title,
      subtitle: `${l.norma_type} · ${l.year}`,
      href: `/camara?tab=laws&q=${encodeURIComponent(l.title.slice(0, 40))}`,
    })),
    ...matters.map((m) => ({
      type: "Projeto / Matéria",
      title: m.title,
      subtitle: `${m.matter_type} · ${m.year}`,
      href: `/camara?tab=matters&q=${encodeURIComponent(m.title.slice(0, 40))}`,
    })),
    ...transfers.map((t) => ({
      type: "Dinheiro que Chegou",
      title: `${t.transfer_code} — ${t.parliamentarian_name}`,
      subtitle: `Emenda ${t.year}`,
      href: `/dinheiro-que-chegou?q=${encodeURIComponent(t.transfer_code)}`,
    })),
    ...contracts.map((c) => ({
      type: "Contrato Municipal",
      title: `${c.supplier_name}`,
      subtitle: `Contrato ${c.contract_number} · CNPJ ${c.supplier_cnpj}`,
      href: `/despesas-contratos?q=${encodeURIComponent(c.supplier_cnpj)}`,
    })),
  ];
}
