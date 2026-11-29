import { NextRequest, NextResponse } from "next/server";
import { searchGlobal } from "@/lib/queries-eg";
import { checkZeroLogBucket } from "@/lib/rate-limit";
import { sanitizeUserText } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!checkZeroLogBucket("api_search", 180, 60_000)) {
    return NextResponse.json(
      { results: [], error: "Muitas buscas simultâneas. Aguarde alguns segundos." },
      { status: 429, headers: { "Retry-After": "15", "Cache-Control": "no-store" } }
    );
  }
  const q = sanitizeUserText(req.nextUrl.searchParams.get("q") ?? "", 100);
  const results = searchGlobal(q);
  return NextResponse.json(
    { results },
    { headers: { "Cache-Control": "public, max-age=30, s-maxage=60" } }
  );
}

