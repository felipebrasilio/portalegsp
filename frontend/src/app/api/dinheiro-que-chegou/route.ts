import { NextRequest, NextResponse } from "next/server";
import { getDinheiroQueChegou } from "@/lib/queries-eg";
import { checkZeroLogBucket } from "@/lib/rate-limit";
import { sanitizeUserText } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!checkZeroLogBucket("api_dinheiro_chegou", 240, 60_000)) {
    return NextResponse.json(
      { error: "Alto volume de consultas no momento. Tente novamente em instantes." },
      { status: 429, headers: { "Retry-After": "15", "Cache-Control": "no-store" } }
    );
  }
  const sp = req.nextUrl.searchParams;
  const q = sanitizeUserText(sp.get("q") ?? "", 120);
  const data = getDinheiroQueChegou({
    q: q || undefined,
    year: sanitizeUserText(sp.get("year") ?? "", 10) || undefined,
    area: sanitizeUserText(sp.get("area") ?? "", 80) || undefined,
    status: sanitizeUserText(sp.get("status") ?? "", 60) || undefined,
  });
  return NextResponse.json(data, {
    headers: { "Cache-Control": "public, max-age=30, s-maxage=60" },
  });
}

