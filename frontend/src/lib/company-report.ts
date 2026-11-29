import { queryAll, queryOne } from "./db";
import { normalizeCnpj14, type CompanyPartnerSummary } from "./company-qsa";
import { foldQueryTerm, sqlAccentFold } from "./text-search";

export interface CompanyFullReport {
  cnpj: string;
  legal_name: string;
  trade_name: string | null;
  opened_at: string | null;
  registry_status: string | null;
  legal_nature: string | null;
  primary_cnae: string | null;
  share_capital_cents: number;
  size: string | null;
  city: string | null;
  state: string | null;
  partners: CompanyPartnerSummary[];
  relatedCompanies: Array<{
    cnpj: string;
    legal_name: string;
    shared_partner_name: string;
    role: string;
    contracts_cents: number;
  }>;
  sanctions: Array<{
    registry: string;
    sanction_code: string;
    category: string;
    sanctioning_agency: string;
    start_date: string | null;
    end_date: string | null;
    payload_sha256: string | null;
  }>;
  contracts: Array<{
    id: number;
    contract_number: string;
    year: number;
    bidding_modality: string;
    agency_name: string;
    object_description: string;
    initial_amount_cents: number;
    additives_amount_cents: number;
    current_amount_cents: number;
    signature_date: string;
    expiration_date: string | null;
    status: string;
    payload_sha256: string;
    official_verify_url: string;
  }>;
  monthlyExpenses: Array<{
    year: number;
    month: number;
    entries_count: number;
    total_cents: number;
  }>;
  recentExpenses: Array<{
    id: number;
    year: number;
    month: number;
    agency_name: string;
    event_type: string;
    commitment_number: string;
    expense_date_iso: string | null;
    amount_cents: number;
    payload_sha256: string;
    official_verify_url: string;
  }>;
  totalContractsCents: number;
  totalExpensesCents: number;
  totalExpensesCount: number;
  redFlagsCount: number;
}

export function getCompanyFullReport(rawCnpj: string): CompanyFullReport | null {
  const cnpj = normalizeCnpj14(rawCnpj);
  if (!cnpj) return null;

  const base = queryOne<{
    id: number;
    cnpj: string;
    legal_name: string;
    trade_name: string | null;
    opened_at: string | null;
    registry_status: string | null;
    legal_nature: string | null;
    primary_cnae: string | null;
    share_capital_cents: number | null;
    size: string | null;
    city: string | null;
    state: string | null;
  }>(
    `SELECT c.id, c.cnpj,
            COALESCE(cr.legal_name, c.legal_name) AS legal_name,
            cr.trade_name, cr.opened_at, cr.registry_status,
            cr.legal_nature, cr.primary_cnae, cr.share_capital_cents,
            cr.size, cr.city, cr.state
     FROM companies c
     LEFT JOIN company_registry cr ON cr.company_id = c.id
     WHERE c.cnpj = ?
     LIMIT 1`,
    cnpj
  );

  const contracts = queryAll<CompanyFullReport["contracts"][number]>(
    `SELECT id, contract_number, year, bidding_modality, agency_name,
            object_description, initial_amount_cents, additives_amount_cents,
            current_amount_cents, signature_date, expiration_date, status,
            payload_sha256, official_verify_url
     FROM municipal_contracts_tcesp
     WHERE supplier_cnpj = ?
     ORDER BY year DESC, current_amount_cents DESC`,
    cnpj
  );

  const expAgg = queryOne<{ cnt: number; total_cents: number; sample_name: string | null }>(
    `SELECT COUNT(*) AS cnt, COALESCE(SUM(amount_cents), 0) AS total_cents,
            MAX(supplier_name) AS sample_name
     FROM municipal_expenses_tcesp
     WHERE supplier_cpf_cnpj = ? OR COALESCE(supplier_doc_raw, '') LIKE ?`,
    cnpj,
    `%${cnpj}%`
  );

  if (!base && contracts.length === 0 && Number(expAgg?.cnt ?? 0) === 0) {
    return null;
  }

  const legalName =
    base?.legal_name ||
    contracts[0]?.agency_name ||
    expAgg?.sample_name ||
    `CNPJ ${cnpj}`;

  const partners = queryAll<CompanyPartnerSummary>(
    `SELECT partner_name, partner_doc_masked, role, entry_date
     FROM company_partner
     WHERE cnpj = ?
     ORDER BY CASE WHEN UPPER(role) LIKE '%ADMINISTRADOR%' OR UPPER(role) LIKE '%TITULAR%' THEN 0 ELSE 1 END, partner_name ASC`,
    cnpj
  );

  const partnerNames = Array.from(new Set(partners.map((p) => p.partner_name)));
  let relatedCompanies: CompanyFullReport["relatedCompanies"] = [];
  if (partnerNames.length > 0) {
    const placeholders = partnerNames.slice(0, 25).map(() => "?").join(", ");
    relatedCompanies = queryAll<CompanyFullReport["relatedCompanies"][number]>(
      `SELECT cp.cnpj,
              c.legal_name,
              cp.partner_name AS shared_partner_name,
              cp.role,
              COALESCE((SELECT SUM(mc.current_amount_cents) FROM municipal_contracts_tcesp mc WHERE mc.supplier_cnpj = cp.cnpj), 0) AS contracts_cents
       FROM company_partner cp
       JOIN companies c ON c.id = cp.company_id
       WHERE cp.partner_name IN (${placeholders})
         AND cp.cnpj != ?
       ORDER BY contracts_cents DESC, c.legal_name ASC
       LIMIT 30`,
      ...partnerNames.slice(0, 25),
      cnpj
    );
  }

  const sanctions = queryAll<CompanyFullReport["sanctions"][number]>(
    `SELECT registry, sanction_code, category, sanctioning_agency, start_date, end_date, payload_sha256
     FROM sanction
     WHERE cpf_cnpj = ?
     ORDER BY start_date DESC`,
    cnpj
  );

  const monthlyExpenses = queryAll<CompanyFullReport["monthlyExpenses"][number]>(
    `SELECT year, month, COUNT(*) AS entries_count, COALESCE(SUM(amount_cents), 0) AS total_cents
     FROM municipal_expenses_tcesp
     WHERE supplier_cpf_cnpj = ? OR COALESCE(supplier_doc_raw, '') LIKE ?
     GROUP BY year, month
     ORDER BY year DESC, month DESC
     LIMIT 18`,
    cnpj,
    `%${cnpj}%`
  );

  const recentExpenses = queryAll<CompanyFullReport["recentExpenses"][number]>(
    `SELECT id, year, month, agency_name, event_type, commitment_number,
            expense_date_iso, amount_cents, payload_sha256, official_verify_url
     FROM municipal_expenses_tcesp
     WHERE supplier_cpf_cnpj = ? OR COALESCE(supplier_doc_raw, '') LIKE ?
     ORDER BY year DESC, month DESC, amount_cents DESC
     LIMIT 40`,
    cnpj,
    `%${cnpj}%`
  );

  const rf1Count =
    queryOne<{ c: number }>(
      "SELECT COUNT(*) AS c FROM vw_redflag_doador_fornecedor WHERE supplier_cnpj = ?",
      cnpj
    )?.c ?? 0;
  const rf3Count =
    queryOne<{ c: number }>(
      "SELECT COUNT(*) AS c FROM vw_redflag_concentracao_contratos WHERE supplier_cnpj = ? AND concentration_alert_type != 'MONITORAMENTO_PADRAO'",
      cnpj
    )?.c ?? 0;
  const rf4Count =
    queryOne<{ c: number }>(
      "SELECT COUNT(*) AS c FROM vw_redflag_socios_em_comum WHERE company_a_cnpj = ? OR company_b_cnpj = ?",
      cnpj,
      cnpj
    )?.c ?? 0;

  return {
    cnpj,
    legal_name: legalName,
    trade_name: base?.trade_name ?? null,
    opened_at: base?.opened_at ?? null,
    registry_status: base?.registry_status ?? null,
    legal_nature: base?.legal_nature ?? null,
    primary_cnae: base?.primary_cnae ?? null,
    share_capital_cents: Number(base?.share_capital_cents ?? 0),
    size: base?.size ?? null,
    city: base?.city ?? null,
    state: base?.state ?? null,
    partners,
    relatedCompanies,
    sanctions,
    contracts,
    monthlyExpenses,
    recentExpenses,
    totalContractsCents: contracts.reduce((acc, c) => acc + Number(c.current_amount_cents || 0), 0),
    totalExpensesCents: Number(expAgg?.total_cents ?? 0),
    totalExpensesCount: Number(expAgg?.cnt ?? 0),
    redFlagsCount: Number(rf1Count) + Number(rf3Count) + Number(rf4Count) + sanctions.length,
  };
}

export interface PartnerFullReport {
  partner_name: string;
  partner_doc_masked: string | null;
  companies: Array<{
    cnpj: string;
    legal_name: string;
    role: string;
    entry_date: string | null;
    legal_nature: string | null;
    contracts_count: number;
    contracts_cents: number;
    expenses_count: number;
    expenses_cents: number;
  }>;
  donations: Array<{
    year: number;
    amount_cents: number;
    receipt_date: string;
    candidate_ballot_name: string;
    candidate_office: string;
    candidate_party: string;
    person_id: number;
  }>;
  totalContractsCents: number;
  totalExpensesCents: number;
  totalDonationsCents: number;
}

export function getPartnerFullReport(rawPartnerName: string): PartnerFullReport | null {
  const cleanName = decodeURIComponent(rawPartnerName).trim();
  if (cleanName.length < 2) return null;

  const folded = foldQueryTerm(cleanName);
  const compRows = queryAll<{
    partner_name: string;
    partner_doc_masked: string | null;
    cnpj: string;
    legal_name: string;
    role: string;
    entry_date: string | null;
    legal_nature: string | null;
  }>(
    `SELECT cp.partner_name, cp.partner_doc_masked, cp.cnpj,
            COALESCE(cr.legal_name, c.legal_name) AS legal_name,
            cp.role, cp.entry_date, cr.legal_nature
     FROM company_partner cp
     JOIN companies c ON c.id = cp.company_id
     LEFT JOIN company_registry cr ON cr.company_id = c.id
     WHERE ${sqlAccentFold("cp.partner_name")} = ?
        OR ${sqlAccentFold("cp.partner_name")} LIKE ?
     ORDER BY c.legal_name ASC`,
    folded,
    `%${folded}%`
  );

  if (compRows.length === 0) return null;

  const canonicalName = compRows[0].partner_name;
  const companies = compRows.map((c) => {
    const ctAgg = queryOne<{ cnt: number; cents: number }>(
      "SELECT COUNT(*) AS cnt, COALESCE(SUM(current_amount_cents), 0) AS cents FROM municipal_contracts_tcesp WHERE supplier_cnpj = ?",
      c.cnpj
    );
    const exAgg = queryOne<{ cnt: number; cents: number }>(
      "SELECT COUNT(*) AS cnt, COALESCE(SUM(amount_cents), 0) AS cents FROM municipal_expenses_tcesp WHERE supplier_cpf_cnpj = ? OR COALESCE(supplier_doc_raw, '') LIKE ?",
      c.cnpj,
      `%${c.cnpj}%`
    );
    return {
      cnpj: c.cnpj,
      legal_name: c.legal_name,
      role: c.role,
      entry_date: c.entry_date,
      legal_nature: c.legal_nature,
      contracts_count: Number(ctAgg?.cnt ?? 0),
      contracts_cents: Number(ctAgg?.cents ?? 0),
      expenses_count: Number(exAgg?.cnt ?? 0),
      expenses_cents: Number(exAgg?.cents ?? 0),
    };
  });

  const donations = queryAll<PartnerFullReport["donations"][number]>(
    `SELECT cd.year, cd.amount_cents, cd.receipt_date,
            ph.ballot_name AS candidate_ballot_name,
            ph.office AS candidate_office,
            ph.party_abbr AS candidate_party,
            ph.person_id
     FROM campaign_donation cd
     JOIN politician_history ph ON ph.year = cd.year AND ph.tse_candidacy_id = cd.tse_candidacy_id
     WHERE ph.electoral_unit = '64033'
       AND ${sqlAccentFold("cd.donor_name")} LIKE ?
     ORDER BY cd.amount_cents DESC`,
    `%${folded}%`
  );

  return {
    partner_name: canonicalName,
    partner_doc_masked: compRows.find((r) => r.partner_doc_masked)?.partner_doc_masked ?? null,
    companies,
    donations,
    totalContractsCents: companies.reduce((s, c) => s + c.contracts_cents, 0),
    totalExpensesCents: companies.reduce((s, c) => s + c.expenses_cents, 0),
    totalDonationsCents: donations.reduce((s, d) => s + Number(d.amount_cents || 0), 0),
  };
}

