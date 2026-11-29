import { BookOpen, Network } from "lucide-react";
import { GraphView } from "@/components/graph-view";
import { getGraphData } from "@/lib/queries-eg";

export const dynamic = "force-dynamic";

export default function GrafoPage() {
  const { nodes, edges } = getGraphData();

  const personCount = nodes.filter((n) => n.kind === "person").length;
  const politicianCount = nodes.filter((n) => n.kind === "politician").length;
  const companyCount = nodes.filter((n) => n.kind === "company").length;
  const flaggedCount = nodes.filter((n) => n.flagged).length;

  return (
    <div className="space-y-6">
      <div>
        <span className="badge-pill badge-pill--accent">Auditoria Visual em Rede</span>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#fafafa]">
          Mapa de Conexões: Políticos, Doadores, Sócios e Contratos
        </h1>
        <p className="mt-1 text-sm text-[#a1a1aa]">
          Desenho interativo que junta numa mesma tela quem doou para eleições em Embu-Guaçu, de
          quais empresas essas pessoas são sócias e quanto essas empresas contrataram com a cidade.
        </p>
      </div>

      {/* Resumo Jornalístico para Leigos */}
      <section className="rounded-xl border border-[#8b5cf6]/35 bg-[#0b0b0e] p-4">
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[#a78bfa]">
          <BookOpen className="h-4 w-4" />
          Resumo Rápido do Que Você Está Vendo Neste Mapa
        </div>
        <p className="text-xs leading-relaxed text-[#d4d4d8]">
          Este painel reúne <strong className="text-[#fafafa]">{nodes.length} personagens</strong>{" "}
          ({personCount} doadores/sócios, {politicianCount} políticos locais e {companyCount}{" "}
          empresas fornecedoras) interligados por{" "}
          <strong className="text-[#fafafa]">{edges.length} conexões oficiais</strong>. Os{" "}
          <strong className="text-[#f43f5e]">{flaggedCount} nós com halo vermelho</strong>{" "}
          indicam ligações cruzadas entre financiamento de campanha, sócios na Receita Federal ou
          alertas cadastrais — passe o mouse para iluminar a teia de conexões (estilo Obsidian).
        </p>
        <div className="mt-3 grid grid-cols-1 gap-2 text-[11px] text-[#a1a1aa] sm:grid-cols-3">
          <div className="rounded-lg border border-[#27272a] bg-[#131317] p-2.5">
            <strong className="text-[#22c55e]">1. Linha Verde (Doação Eleitoral):</strong> mostra
            pessoas que colocaram dinheiro oficial em campanhas na cidade.
          </div>
          <div className="rounded-lg border border-[#27272a] bg-[#131317] p-2.5">
            <strong className="text-[#f5b942]">2. Linha Dourada (Quadro de Sócios):</strong> mostra
            se esse mesmo doador aparece como dono ou sócio de uma empresa.
          </div>
          <div className="rounded-lg border border-[#27272a] bg-[#131317] p-2.5">
            <strong className="text-[#a882ff]">3. Linha Roxa (Contrato Público):</strong> mostra se
            essa empresa assinou contratos ou recebeu pagamentos municipais.
          </div>
        </div>
      </section>

      <div className="flex items-center gap-2 text-xs text-[#71717a]">
        <Network className="h-3.5 w-3.5 text-[#a882ff]" />
        <span>
          Dica: passe o mouse sobre qualquer ponto para destacar suas conexões, use a roda do mouse
          para dar zoom e clique no nó para ler o relatório completo ao lado.
        </span>
      </div>

      <GraphView nodes={nodes} edges={edges} />
    </div>
  );
}
