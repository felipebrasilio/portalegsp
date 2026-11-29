/**
 * Integração leve (zero dependências extras) com Supabase Postgres REST + Storage privado
 * para persistência permanente de denúncias anônimas na nuvem (Render Free).
 * OpSec: Nunca envia nem armazena IP, User-Agent ou cookies.
 */

export interface SupabaseSubmissionRow {
  protocol_code: string;
  category: string;
  title: string;
  description_sanitized?: string;
  related_cnpj_or_contract: string | null;
  attachment_filename_safe?: string | null;
  attachment_sha256_clean: string | null;
  exif_stripped_verified: number | boolean;
  verification_status: string;
  official_proof_url?: string | null;
  is_publicly_visible?: boolean;
  submitted_day_utc: string;
}

function getSupabaseConfig(): { url: string; serviceKey: string; bucket: string } | null {
  const url = (process.env.SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (!url || !serviceKey) return null;
  const bucket = (process.env.SUPABASE_STORAGE_BUCKET ?? "denuncias-sanitizadas").trim();
  return { url, serviceKey, bucket };
}

export function isSupabaseWhistleblowerConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

function authHeaders(serviceKey: string, extra?: Record<string, string>): Record<string, string> {
  return {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    ...extra,
  };
}

export async function supabaseFindByProtocol(
  protocolCode: string
): Promise<SupabaseSubmissionRow | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;

  const qs = new URLSearchParams({
    select:
      "protocol_code,category,title,verification_status,exif_stripped_verified,attachment_sha256_clean,submitted_day_utc",
    protocol_code: `eq.${protocolCode}`,
    limit: "1",
  });
  const res = await fetch(`${cfg.url}/rest/v1/whistleblower_submissions?${qs.toString()}`, {
    method: "GET",
    headers: authHeaders(cfg.serviceKey, { Accept: "application/json" }),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const rows = (await res.json()) as SupabaseSubmissionRow[];
  return rows[0] ?? null;
}

export async function supabaseGetStatsAndConfirmed(): Promise<{
  stats: { total_received: number; pending_verification: number; confirmed_official: number };
  publicConfirmed: Array<{
    protocol_code: string;
    category: string;
    title: string;
    related_cnpj_or_contract: string | null;
    official_proof_url: string | null;
    submitted_day_utc: string;
  }>;
} | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;

  const res = await fetch(
    `${cfg.url}/rest/v1/whistleblower_submissions?select=protocol_code,category,title,related_cnpj_or_contract,official_proof_url,verification_status,is_publicly_visible,submitted_day_utc&order=id.desc&limit=500`,
    {
      method: "GET",
      headers: authHeaders(cfg.serviceKey, { Accept: "application/json" }),
      cache: "no-store",
    }
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as SupabaseSubmissionRow[];

  let pending = 0;
  let confirmed = 0;
  const publicConfirmed: Array<{
    protocol_code: string;
    category: string;
    title: string;
    related_cnpj_or_contract: string | null;
    official_proof_url: string | null;
    submitted_day_utc: string;
  }> = [];

  for (const r of rows) {
    if (r.verification_status === "PENDENTE_CONFIRMACAO_DOCUMENTAL") pending++;
    if (r.verification_status === "CONFIRMADO_FONTE_OFICIAL") confirmed++;
    if (r.is_publicly_visible && r.verification_status === "CONFIRMADO_FONTE_OFICIAL") {
      if (publicConfirmed.length < 10) {
        publicConfirmed.push({
          protocol_code: r.protocol_code,
          category: r.category,
          title: r.title,
          related_cnpj_or_contract: r.related_cnpj_or_contract ?? null,
          official_proof_url: r.official_proof_url ?? null,
          submitted_day_utc: r.submitted_day_utc,
        });
      }
    }
  }

  return {
    stats: {
      total_received: rows.length,
      pending_verification: pending,
      confirmed_official: confirmed,
    },
    publicConfirmed,
  };
}

export async function supabaseUploadCleanAttachment(
  safeFilename: string,
  buffer: Buffer,
  contentType: string
): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;

  const res = await fetch(
    `${cfg.url}/storage/v1/object/${encodeURIComponent(cfg.bucket)}/${encodeURIComponent(safeFilename)}`,
    {
      method: "POST",
      headers: authHeaders(cfg.serviceKey, {
        "Content-Type": contentType,
        "x-upsert": "true",
      }),
      body: new Uint8Array(buffer),
    }
  );
  return res.ok;
}

export async function supabaseInsertSubmission(payload: {
  protocol_code: string;
  category: string;
  title: string;
  description_sanitized: string;
  related_cnpj_or_contract: string | null;
  attachment_filename_safe: string | null;
  attachment_sha256_clean: string | null;
  submitted_day_utc: string;
}): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;

  const res = await fetch(`${cfg.url}/rest/v1/whistleblower_submissions`, {
    method: "POST",
    headers: authHeaders(cfg.serviceKey, {
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    }),
    body: JSON.stringify({
      ...payload,
      exif_stripped_verified: true,
      verification_status: "PENDENTE_CONFIRMACAO_DOCUMENTAL",
      is_publicly_visible: false,
    }),
  });
  return res.ok;
}

