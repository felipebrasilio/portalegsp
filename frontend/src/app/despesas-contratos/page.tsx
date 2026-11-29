import { ExpensesContractsPanel } from "@/components/expenses-contracts-panel";
import { getContractsList, getExpensesList } from "@/lib/queries-eg";
import { getExpensesAggregatedSummary } from "@/lib/queries-extra";

export const dynamic = "force-dynamic";

export default async function DespesasContratosPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const initialTab = sp.tab === "expenses" ? "expenses" : "contracts";
  const initialQuery = sp.q ?? "";

  const contractsData = getContractsList({ q: initialQuery || undefined, limit: 25, offset: 0 });
  const expensesData = getExpensesList({ q: initialQuery || undefined, limit: 35, offset: 0 });
  const aggregatedSummary = getExpensesAggregatedSummary();

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge-pill badge-pill--accent">
            Contratos e Contas Públicas · Embu-Guaçu/SP
          </span>
          <span className="badge-pill badge-pill--green">
            Tribunal de Contas (TCE-SP) e Portal Nacional (PNCP)
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#fafafa]">
          Gastos, Pagamentos e Contratos Municipais
        </h1>
        <p className="mt-1 text-sm text-[#a1a1aa]">
          Acompanhe quem foi contratado pela Prefeitura e pela Câmara, veja quais fornecedores
          receberam os maiores valores recentes e entenda a diferença entre dinheiro reservado e
          pago.
        </p>
      </div>

      <ExpensesContractsPanel
        initialTab={initialTab}
        initialQuery={initialQuery}
        contractsData={contractsData}
        expensesData={expensesData}
        aggregatedSummary={aggregatedSummary}
      />
    </div>
  );
}
