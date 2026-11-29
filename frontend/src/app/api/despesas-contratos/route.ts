import { NextRequest, NextResponse } from "next/server";
import { getContractsList, getExpensesList } from "@/lib/queries-eg";
import { checkZeroLogBucket } from "@/lib/rate-limit";
import { sanitizeUserText } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!checkZeroLogBucket("api_despesas_contratos", 240, 60_000)) {
    return NextResponse.json(
      { error: "Alto volume de consultas no momento. Tente novamente em instantes." },
      { status: 429, headers: { "Retry-After": "15", "Cache-Control": "no-store" } }
    );
  }
  const sp = req.nextUrl.searchParams;
  const tab = sp.get("tab") === "expenses" ? "expenses" : "contracts";
  const q = sanitizeUserText(sp.get("q") ?? "", 120);
  const year = sanitizeUserText(sp.get("year") ?? "", 10);
  const agency = sanitizeUserText(sp.get("agency") ?? "", 120);
  const sort = sanitizeUserText(sp.get("sort") ?? "", 24);
  const minAmountCents = Math.max(Number(sp.get("minAmountCents") ?? 0) || 0, 0);
  const limit = Math.min(Math.max(Number(sp.get("limit") ?? 50) || 50, 1), 150);
  const offset = Math.max(Number(sp.get("offset") ?? 0) || 0, 0);

  if (tab === "expenses") {
    const data = getExpensesList({
      q: q || undefined,
      year: year || undefined,
      eventType: sanitizeUserText(sp.get("eventType") ?? "", 60) || undefined,
      agency: agency || undefined,
      sort: sort || undefined,
      minAmountCents: minAmountCents || undefined,
      limit,
      offset,
    });
    return NextResponse.json(
      { tab: "expenses", ...data },
      { headers: { "Cache-Control": "public, max-age=30, s-maxage=60" } }
    );
  }

  const data = getContractsList({
    q: q || undefined,
    year: year || undefined,
    agency: agency || undefined,
    modality: sanitizeUserText(sp.get("modality") ?? "", 80) || undefined,
    sort: sort || undefined,
    minAmountCents: minAmountCents || undefined,
    limit: Math.min(limit, 100),
    offset,
  });
  return NextResponse.json(
    { tab: "contracts", ...data },
    { headers: { "Cache-Control": "public, max-age=30, s-maxage=60" } }
  );
}

