import type { Metadata } from "next";
import { UnifiedSearchPanel } from "@/components/unified-search-panel";
import { getNeighborhoodStats, unifiedFtsSearch } from "@/lib/search-fts";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Busca Unificada & Bairros — Transparência Embu-Guaçu/SP",
  description:
    "Pesquise instantaneamente por empresas, sócios/donos, contratos, despesas, emendas, leis da Câmara e obras por bairro em Embu-Guaçu/SP.",
};

export default async function BuscarPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string; neighborhood?: string }>;
}) {
  const sp = await searchParams;
  const q = sp.q ?? "";
  const type = sp.type ?? "ALL";
  const neighborhood = sp.neighborhood ?? "";

  const initial = unifiedFtsSearch({ q, type, neighborhood, limit: 60 });
  const neighborhoods = getNeighborhoodStats();

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge-pill badge-pill--red">Busca Raio-X Instantânea (FTS5)</span>
          <span className="badge-pill badge-pill--green">
            Filtro por Bairros de Embu-Guaçu/SP
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#f8fafc]">
          Busca Unificada em Todo o Portal
        </h1>
        <p className="mt-1 text-sm text-[#94a3b8]">
          Pesquise qualquer palavra, nome de sócio, empresa, CNPJ, político, lei ou bairro para
          enxergar todas as conexões oficiais em uma única tela.
        </p>
      </div>

      <UnifiedSearchPanel
        initialQuery={q}
        initialType={type}
        initialNeighborhood={neighborhood}
        initialHits={initial.hits}
        initialCounts={initial.countsByType}
        initialTotal={initial.totalCount}
        neighborhoods={neighborhoods}
      />
    </div>
  );
}

