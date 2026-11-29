import { MoneyArrivedPanel } from "@/components/money-arrived-panel";
import { getDinheiroQueChegou } from "@/lib/queries-eg";

export const dynamic = "force-dynamic";

export default async function DinheiroQueChegouPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const sp = await searchParams;
  const initialQuery = sp.q ?? "";
  const data = getDinheiroQueChegou({ q: initialQuery || undefined });

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge-pill badge-pill--green">Verbas Federais · Governo Federal</span>
          <span className="badge-pill">Prefeitura de Embu-Guaçu/SP</span>
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#fafafa]">
          Painel &ldquo;Dinheiro que Chegou&rdquo; — Embu-Guaçu/SP
        </h1>
        <p className="mt-1 text-sm text-[#a1a1aa]">
          Veja em linguagem clara quais deputados mandaram emendas para a cidade, qual banco recebeu
          o dinheiro e o resumo automático de cada pesquisa que você fizer.
        </p>
      </div>

      <MoneyArrivedPanel
        initialRows={data.rows}
        years={data.years}
        areas={data.areas}
        statuses={data.statuses}
        byYear={data.byYear}
        byParliamentarian={data.byParliamentarian}
        initialQuery={initialQuery}
      />
    </div>
  );
}
