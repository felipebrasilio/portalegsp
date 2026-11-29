import { CamaraPanel } from "@/components/camara-panel";
import { getCamaraRecords } from "@/lib/queries-extra";

export const dynamic = "force-dynamic";

export default async function CamaraPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const initialTab = sp.tab === "matters" ? "matters" : "laws";
  const initialQuery = sp.q ?? "";
  const initialData = getCamaraRecords({ q: initialQuery || undefined, limit: 25, offset: 0 });

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge-pill badge-pill--accent">Poder Legislativo · Embu-Guaçu/SP</span>
          <span className="badge-pill badge-pill--green">
            {initialData.lawsTotalCount} Leis · {initialData.mattersTotalCount} Projetos e Pedidos
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#fafafa]">
          Leis, Projetos e Pedidos da Câmara Municipal
        </h1>
        <p className="mt-1 text-sm text-[#a1a1aa]">
          Pesquise qualquer assunto — saúde, escolas, ônibus, orçamento ou asfaltamento — para
          saber o que já virou lei e o que os vereadores estão cobrando ou propondo em Embu-Guaçu.
        </p>
      </div>

      <CamaraPanel
        initialTab={initialTab}
        initialQuery={initialQuery}
        initialData={initialData}
      />
    </div>
  );
}

