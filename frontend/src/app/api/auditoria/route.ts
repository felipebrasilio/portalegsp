import { NextRequest, NextResponse } from "next/server";
import { queryAll, queryOne } from "@/lib/db";
import { checkZeroLogBucket } from "@/lib/rate-limit";
import { sanitizeUserText } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!checkZeroLogBucket("api_auditoria", 240, 60_000)) {
    return NextResponse.json(
      { verified: false, message: "Alto volume de consultas. Aguarde alguns segundos." },
      { status: 429, headers: { "Retry-After": "15", "Cache-Control": "no-store" } }
    );
  }
  const rawSha = sanitizeUserText(req.nextUrl.searchParams.get("sha256") ?? "", 64).toLowerCase();
  const sha = rawSha.replace(/[^0-9a-f]/g, "");

  if (rawSha && sha.length < 4) {
    return NextResponse.json(
      { verified: false, message: "Informe ao menos 4 caracteres hexadecimais do hash SHA-256." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (sha) {
    const row = queryOne<{
      id: number;
      source_agency: string;
      endpoint_or_url: string;
      entity_type: string;
      external_record_id: string;
      http_status: number;
      collected_at_utc: string;
      payload_sha256: string;
      collector_version: string;
      is_seed_demo: number;
    }>(
      `SELECT id, source_agency, endpoint_or_url, entity_type, external_record_id,
              http_status, collected_at_utc, payload_sha256, collector_version, is_seed_demo
       FROM audit_manifest
       WHERE LOWER(payload_sha256) = ? OR LOWER(payload_sha256) LIKE ?
       LIMIT 1`,
      sha,
      `${sha}%`
    );

    if (!row) {
      return NextResponse.json(
        { verified: false, message: "Hash SHA-256 não localizado na cadeia de custódia." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      verified: true,
      manifest: {
        ...row,
        endpoint_or_url: row.endpoint_or_url.startsWith("local://")
          ? "pipeline://internal-build"
          : row.endpoint_or_url,
      },
    });
  }

  const recent = queryAll<{
    id: number;
    source_agency: string;
    entity_type: string;
    external_record_id: string;
    collected_at_utc: string;
    payload_sha256: string;
    is_seed_demo: number;
  }>(
    `SELECT id, source_agency, entity_type, external_record_id,
            collected_at_utc, payload_sha256, is_seed_demo
     FROM audit_manifest
     ORDER BY id DESC
     LIMIT 25`
  );

  return NextResponse.json({ recent });
}

