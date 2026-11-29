import { hasTable, queryAll, queryOne } from "./db";

export interface CompanyPartnerSummary {
  partner_name: string;
  partner_doc_masked?: string | null;
  role: string;
  entry_date?: string | null;
}

export interface CompanyProfileInfo {
  cnpj: string;
  legal_name: string | null;
  trade_name: string | null;
  legal_nature: string | null;
  share_capital_cents: number;
  registry_status: string | null;
  opened_at: string | null;
  partners: CompanyPartnerSummary[];
}

export interface SyncUpdateInfo {
  id: number;
  run_at_utc: string;
  run_day_brt: string;
  trigger_type: string;
  status: string;
  new_contracts_count: number;
  new_expenses_count: number;
  new_laws_count: number;
  new_matters_count: number;
  new_transfers_count: number;
  new_partners_count: number;
  new_politicians_count: number;
  new_redflags_count: number;
  total_new_records: number;
  has_new_data: boolean;
  highlights: string[];
  next_scheduled_sync: string | null;
}

const CNPJ_FORMATTED_RE = /\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/;

/**
 * Extrai exatamente os 14 dígitos de um CNPJ informado em texto ou coluna numérica.
 */
export function normalizeCnpj14(raw: string | null | undefined): string {
  const input = String(raw ?? "").trim();
  if (!input) return "";
  const formattedMatch = input.match(CNPJ_FORMATTED_RE);
  if (formattedMatch) {
    const digits = formattedMatch[0].replace(/\D+/g, "");
    if (digits.length === 14) return digits;
  }
  const onlyDigits = input.replace(/\D+/g, "");
  return onlyDigits.length === 14 ? onlyDigits : "";
}

/**
 * Busca em lote a composição societária (QSA) e natureza jurídica na Receita Federal
 * para uma coleção de CNPJs consultados no portal.
 */
export function getCompanyProfilesMap(
  rawCnpjs: Array<string | null | undefined>
): Map<string, CompanyProfileInfo> {
  const map = new Map<string, CompanyProfileInfo>();
  if (!hasTable("company_partner") || !hasTable("companies")) {
    return map;
  }

  const uniqueCnpjs = Array.from(
    new Set(rawCnpjs.map((item) => normalizeCnpj14(item)).filter(Boolean))
  );
  if (uniqueCnpjs.length === 0) return map;

  const hasRegistry = hasTable("company_registry");
  const chunkSize = 300;

  for (let i = 0; i < uniqueCnpjs.length; i += chunkSize) {
    const slice = uniqueCnpjs.slice(i, i + chunkSize);
    const placeholders = slice.map(() => "?").join(", ");

    if (hasRegistry) {
      const regRows = queryAll<{
        cnpj: string;
        legal_name: string | null;
        trade_name: string | null;
        legal_nature: string | null;
        share_capital_cents: number | null;
        registry_status: string | null;
        opened_at: string | null;
      }>(
        `SELECT
           c.cnpj,
           COALESCE(cr.legal_name, c.legal_name) AS legal_name,
           cr.trade_name,
           cr.legal_nature,
           COALESCE(cr.share_capital_cents, 0) AS share_capital_cents,
           cr.registry_status,
           cr.opened_at
         FROM companies c
         LEFT JOIN company_registry cr ON cr.company_id = c.id
         WHERE c.cnpj IN (${placeholders})`,
        ...slice
      );
      for (const row of regRows) {
        map.set(row.cnpj, {
          cnpj: row.cnpj,
          legal_name: row.legal_name ?? null,
          trade_name: row.trade_name ?? null,
          legal_nature: row.legal_nature ?? null,
          share_capital_cents: Number(row.share_capital_cents ?? 0),
          registry_status: row.registry_status ?? null,
          opened_at: row.opened_at ?? null,
          partners: [],
        });
      }
    }

    const partnerRows = queryAll<{
      cnpj: string;
      partner_name: string;
      partner_doc_masked: string | null;
      role: string;
      entry_date: string | null;
    }>(
      `SELECT
         cnpj,
         partner_name,
         partner_doc_masked,
         role,
         entry_date
       FROM company_partner
       WHERE cnpj IN (${placeholders})
       ORDER BY
         CASE
           WHEN UPPER(role) LIKE '%ADMINISTRADOR%'
             OR UPPER(role) LIKE '%TITULAR%'
             OR UPPER(role) LIKE '%PRESIDENTE%'
             OR UPPER(role) LIKE '%DIRETOR%'
           THEN 0
           ELSE 1
         END,
         partner_name ASC`,
      ...slice
    );

    for (const row of partnerRows) {
      let existing = map.get(row.cnpj);
      if (!existing) {
        existing = {
          cnpj: row.cnpj,
          legal_name: null,
          trade_name: null,
          legal_nature: null,
          share_capital_cents: 0,
          registry_status: null,
          opened_at: null,
          partners: [],
        };
        map.set(row.cnpj, existing);
      }
      if (!existing.partners.some((p) => p.partner_name === row.partner_name && p.role === row.role)) {
        existing.partners.push({
          partner_name: row.partner_name,
          partner_doc_masked: row.partner_doc_masked ?? null,
          role: row.role,
          entry_date: row.entry_date ?? null,
        });
      }
    }
  }

  return map;
}

/**
 * Retorna o resumo da varredura automática mais recente (00h00 BRT),
 * permitindo destacar na capa novos contratos, sócios, leis ou alertas encontrados.
 */
export function getLatestSyncUpdate(): SyncUpdateInfo | null {
  if (!hasTable("sync_update_log")) return null;
  try {
    const row = queryOne<Record<string, unknown>>(
      "SELECT * FROM sync_update_log ORDER BY id DESC LIMIT 1"
    );
    if (!row) return null;

    let highlights: string[] = [];
    if (typeof row.highlights_json === "string" && row.highlights_json.trim()) {
      try {
        const parsed = JSON.parse(row.highlights_json);
        if (Array.isArray(parsed)) {
          highlights = parsed.map((item) => String(item));
        }
      } catch {
        highlights = [];
      }
    }

    return {
      id: Number(row.id ?? 0),
      run_at_utc: String(row.run_at_utc ?? ""),
      run_day_brt: String(row.run_day_brt ?? ""),
      trigger_type: String(row.trigger_type ?? "midnight_auto"),
      status: String(row.status ?? "success"),
      new_contracts_count: Number(row.new_contracts_count ?? 0),
      new_expenses_count: Number(row.new_expenses_count ?? 0),
      new_laws_count: Number(row.new_laws_count ?? 0),
      new_matters_count: Number(row.new_matters_count ?? 0),
      new_transfers_count: Number(row.new_transfers_count ?? 0),
      new_partners_count: Number(row.new_partners_count ?? 0),
      new_politicians_count: Number(row.new_politicians_count ?? 0),
      new_redflags_count: Number(row.new_redflags_count ?? 0),
      total_new_records: Number(row.total_new_records ?? 0),
      has_new_data: Boolean(row.has_new_data),
      highlights,
      next_scheduled_sync: row.next_scheduled_sync ? String(row.next_scheduled_sync) : null,
    };
  } catch {
    return null;
  }
}

