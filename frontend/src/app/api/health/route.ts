import { NextResponse } from "next/server";
import { getDatabaseHealth } from "@/lib/db";
import { getKpis } from "@/lib/queries-eg";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const health = getDatabaseHealth();
  const kpis = health.connected ? getKpis() : null;
  return NextResponse.json(
    {
      status: health.connected ? "ok" : "error",
      database: health,
      municipality: {
        nome: "Embu-Guaçu/SP",
        tse_sg_ue: "64033",
        ibge: "3515103",
        cnpj_prefeitura: "46523148000101",
      },
      kpis,
    },
    { status: health.connected ? 200 : 500 }
  );
}

