import { NextRequest, NextResponse } from "next/server";
import { getCamaraRecords } from "@/lib/queries-extra";
import { checkZeroLogBucket } from "@/lib/rate-limit";
import { sanitizeUserText } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!checkZeroLogBucket("api_camara", 240, 60_000)) {
    return NextResponse.json(
      { error: "Alto volume de consultas no momento. Tente novamente em instantes." },
      { status: 429, headers: { "Retry-After": "15", "Cache-Control": "no-store" } }
    );
  }
  const sp = req.nextUrl.searchParams;
  const q = sanitizeUserText(sp.get("q") ?? "", 120);
  const data = getCamaraRecords({
    q: q || undefined,
    year: sanitizeUserText(sp.get("year") ?? "", 10) || undefined,
    normaType: sanitizeUserText(sp.get("normaType") ?? "", 60) || undefined,
    matterType: sanitizeUserText(sp.get("matterType") ?? "", 60) || undefined,
    tramitation: sanitizeUserText(sp.get("tramitation") ?? "", 20) || undefined,
    limit: Math.min(Math.max(Number(sp.get("limit") ?? 30) || 30, 1), 100),
    offset: Math.max(Number(sp.get("offset") ?? 0) || 0, 0),
  });
  return NextResponse.json(data, {
    headers: { "Cache-Control": "public, max-age=30, s-maxage=60" },
  });
}

