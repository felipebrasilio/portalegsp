import { NextRequest, NextResponse } from "next/server";
import { checkZeroLogBucket } from "@/lib/rate-limit";
import { unifiedFtsSearch } from "@/lib/search-fts";
import { sanitizeUserText } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!checkZeroLogBucket("api_buscar", 180, 60_000)) {
    return NextResponse.json(
      { hits: [], countsByType: {}, totalCount: 0, error: "Muitas buscas simultâneas." },
      { status: 429, headers: { "Retry-After": "15", "Cache-Control": "no-store" } }
    );
  }

  const sp = req.nextUrl.searchParams;
  const q = sanitizeUserText(sp.get("q") ?? "", 120);
  const type = sanitizeUserText(sp.get("type") ?? "ALL", 24) || "ALL";
  const neighborhood = sanitizeUserText(sp.get("neighborhood") ?? "", 60);
  const limit = Math.min(Math.max(Number(sp.get("limit") ?? 60) || 60, 1), 120);

  const result = unifiedFtsSearch({ q, type, neighborhood, limit });
  return NextResponse.json(result, {
    headers: { "Cache-Control": "public, max-age=30, s-maxage=60" },
  });
}

