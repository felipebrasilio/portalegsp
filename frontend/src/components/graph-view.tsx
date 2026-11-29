"use client";

import "@xyflow/react/dist/style.css";
import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import {
  FileSearch,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { CompanyPartnersBadge } from "@/components/company-partners-badge";
import { formatBRL } from "@/lib/format";
import type { GraphEdgePayload, GraphNodePayload } from "@/lib/queries-eg";

const OBSIDIAN_GROUPS: Record<
  GraphNodePayload["kind"],
  { color: string; glow: string; label: string; short: string }
> = {
  politician: {
    color: "#a882ff",
    glow: "rgba(168, 130, 255, 0.55)",
    label: "Político de Embu-Guaçu",
    short: "Políticos",
  },
  person: {
    color: "#f5b942",
    glow: "rgba(245, 185, 66, 0.5)",
    label: "Pessoa / Doador / Sócio",
    short: "Doadores / Sócios",
  },
  company: {
    color: "#38bdf8",
    glow: "rgba(56, 189, 248, 0.5)",
    label: "Empresa Fornecedora",
    short: "Empresas",
  },
  agency: {
    color: "#34d399",
    glow: "rgba(52, 211, 153, 0.5)",
    label: "Órgão Público Municipal",
    short: "Órgãos Públicos",
  },
};

const FLAGGED_COLOR = "#f43f5e";
const FLAGGED_GLOW = "rgba(244, 63, 94, 0.65)";

type ObsidianNodeData = {
  label: string;
  subtitle: string;
  kind: GraphNodePayload["kind"];
  flagged: boolean;
  degree: number;
  isSelected: boolean;
  isActive: boolean;
  isDimmed: boolean;
  isSearchMatch: boolean;
  showLabel: boolean;
};

type ObsidianFlowNode = Node<ObsidianNodeData, "obsidian">;

function ObsidianNode({ data }: NodeProps<ObsidianFlowNode>) {
  const group = OBSIDIAN_GROUPS[data.kind];
  const fill = data.flagged ? FLAGGED_COLOR : group.color;
  const glow = data.flagged ? FLAGGED_GLOW : group.glow;
  const dotSize = Math.min(28, Math.max(10, 9 + data.degree * 2.5));

  const ringShadow = data.isSelected
    ? `0 0 22px ${glow}, 0 0 0 4px ${fill}44, 0 0 0 1.5px #ffffff`
    : data.isSearchMatch
    ? `0 0 20px rgba(253, 224, 71, 0.75), 0 0 0 3px rgba(253, 224, 71, 0.6)`
    : data.isActive
    ? `0 0 16px ${glow}, 0 0 0 3px ${fill}33`
    : data.flagged
    ? `0 0 12px ${FLAGGED_GLOW}, 0 0 0 2px rgba(244, 63, 94, 0.35)`
    : `0 0 8px ${fill}33`;

  const displayLabel =
    data.label.length > 26 ? `${data.label.slice(0, 24)}…` : data.label;

  return (
    <div
      className="group relative flex flex-col items-center select-none"
      style={{
        opacity: data.isDimmed ? 0.16 : 1,
        transition: "opacity 180ms ease, transform 180ms ease",
        transform: data.isSelected || data.isActive ? "scale(1.14)" : "scale(1)",
      }}
    >
      {/* Container do ponto circular com handles invisíveis no centro */}
      <div
        className="relative flex items-center justify-center rounded-full"
        style={{
          width: dotSize,
          height: dotSize,
          backgroundColor: fill,
          boxShadow: ringShadow,
          transition: "box-shadow 180ms ease, transform 180ms ease",
        }}
      >
        <Handle
          type="target"
          position={Position.Top}
          style={{
            opacity: 0,
            pointerEvents: "none",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            width: 2,
            height: 2,
          }}
        />
        <Handle
          type="source"
          position={Position.Bottom}
          style={{
            opacity: 0,
            pointerEvents: "none",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            width: 2,
            height: 2,
          }}
        />
        {data.flagged && (
          <span
            className="pointer-events-none absolute -inset-1.5 rounded-full border border-[#f43f5e]/55"
            aria-hidden="true"
          />
        )}
      </div>

      {/* Rótulo flutuante estilo Obsidian abaixo do nó */}
      {(data.showLabel || data.isSelected || data.isActive || data.isSearchMatch) && (
        <span
          className="pointer-events-none mt-1.5 max-w-[150px] truncate rounded px-1.5 py-0.5 text-center leading-tight"
          style={{
            fontSize: data.isSelected || data.isActive ? "11px" : "10px",
            fontWeight: data.isSelected || data.isActive ? 600 : 500,
            color:
              data.isSelected || data.isActive || data.isSearchMatch
                ? "#f8fafc"
                : "#9aa4b8",
            backgroundColor:
              data.isSelected || data.isActive
                ? "rgba(13, 14, 20, 0.88)"
                : "rgba(13, 14, 20, 0.45)",
            textShadow: "0 1px 4px rgba(0, 0, 0, 0.9)",
          }}
        >
          {displayLabel}
        </span>
      )}
    </div>
  );
}

const NODE_TYPES = {
  obsidian: ObsidianNode,
};

/**
 * Simulação determinística de força (estilo Obsidian Graph View):
 * repulsão Coulomb + atração elástica Hooke nas arestas + gravidade suave ao centro.
 */
function computeObsidianLayout(
  nodes: GraphNodePayload[],
  edges: GraphEdgePayload[],
  repulsionScale: number
): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>();
  if (nodes.length === 0) return positions;

  const degreeMap = new Map<string, number>();
  for (const n of nodes) degreeMap.set(n.id, 0);
  for (const e of edges) {
    degreeMap.set(e.source, (degreeMap.get(e.source) ?? 0) + 1);
    degreeMap.set(e.target, (degreeMap.get(e.target) ?? 0) + 1);
  }

  // Posição inicial determinística em espiral áurea (nós mais conectados no centro)
  const sorted = [...nodes].sort((a, b) => {
    const da = degreeMap.get(a.id) ?? 0;
    const db = degreeMap.get(b.id) ?? 0;
    if (db !== da) return db - da;
    return a.id.localeCompare(b.id);
  });

  const coords = new Map<string, { x: number; y: number; vx: number; vy: number }>();
  const goldenAngle = 2.399963229728653;
  sorted.forEach((n, idx) => {
    const r = 68 * Math.sqrt(idx + 1) * repulsionScale;
    const angle = idx * goldenAngle;
    coords.set(n.id, {
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      vx: 0,
      vy: 0,
    });
  });

  const ids = sorted.map((n) => n.id);
  const idealLinkLen = 155 * repulsionScale;
  const repulsionK = 19500 * repulsionScale * repulsionScale;
  const iterations = 135;

  for (let iter = 0; iter < iterations; iter++) {
    const cooling = 1 - iter / (iterations + 20);

    // 1. Repulsão entre todos os pares de nós
    for (let i = 0; i < ids.length; i++) {
      const a = coords.get(ids[i])!;
      for (let j = i + 1; j < ids.length; j++) {
        const b = coords.get(ids[j])!;
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let distSq = dx * dx + dy * dy;
        if (distSq < 25) {
          dx = ((i + 1) % 3) - 1 || 0.7;
          dy = ((j + 1) % 3) - 1 || -0.7;
          distSq = 25;
        }
        const dist = Math.sqrt(distSq);
        const force = (repulsionK / distSq) * cooling;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }
    }

    // 2. Atração nas conexões reais
    for (const e of edges) {
      const s = coords.get(e.source);
      const t = coords.get(e.target);
      if (!s || !t) continue;
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const displacement = dist - idealLinkLen;
      const force = displacement * 0.055 * cooling;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      s.vx += fx;
      s.vy += fy;
      t.vx -= fx;
      t.vy -= fy;
    }

    // 3. Gravidade suave para manter constelações coesas no canvas
    for (const id of ids) {
      const p = coords.get(id)!;
      p.vx -= p.x * 0.016 * cooling;
      p.vy -= p.y * 0.016 * cooling;

      // Damping + clamp de passo
      p.vx *= 0.82;
      p.vy *= 0.82;
      const maxStep = 28 * cooling + 2;
      const step = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      if (step > maxStep) {
        p.vx = (p.vx / step) * maxStep;
        p.vy = (p.vy / step) * maxStep;
      }
      p.x += p.vx;
      p.y += p.vy;
    }
  }

  for (const [id, p] of coords.entries()) {
    positions.set(id, { x: Math.round(p.x), y: Math.round(p.y) });
  }
  return positions;
}

function buildInvestigativeChainNarrative(
  selected: GraphNodePayload,
  nodes: GraphNodePayload[],
  edges: GraphEdgePayload[]
): { headline: string; steps: string[]; conclusion: string } {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const relatedEdges = edges.filter(
    (e) => e.source === selected.id || e.target === selected.id
  );

  if (selected.kind === "person") {
    const donEdges = relatedEdges.filter((e) => e.kind === "donation");
    const qsaEdges = relatedEdges.filter((e) => e.kind === "qsa");

    const financedPols = donEdges.map((e) => {
      const target = byId.get(e.target);
      return `${target?.label ?? "candidato"} (${formatBRL(e.amountCents ?? 0)})`;
    });

    const ownedCompanies = qsaEdges.map((e) => ({
      company: byId.get(e.target),
      role: e.label,
    }));

    let totalContractsCents = 0;
    const downstreamDescriptions: string[] = [];

    for (const oc of ownedCompanies) {
      if (!oc.company) continue;
      const compContracts = edges.filter(
        (e) => e.kind === "contract" && e.target === oc.company!.id
      );
      for (const cc of compContracts) {
        totalContractsCents += cc.amountCents ?? 0;
        const ag = byId.get(cc.source);
        downstreamDescriptions.push(
          `${oc.company.label} (${oc.role}) recebeu ${formatBRL(
            cc.amountCents ?? 0
          )} junto a ${ag?.label ?? "órgão municipal"}`
        );
      }
      if (compContracts.length === 0) {
        downstreamDescriptions.push(
          `${oc.company.label} (${oc.role}) integra o quadro societário monitorado`
        );
      }
    }

    return {
      headline: `Relatório completo de ${selected.label}`,
      steps: [
        financedPols.length > 0
          ? `1. Financiamento eleitoral: nos registros oficiais da Justiça Eleitoral, ${selected.label} aparece como doador direto para ${financedPols.join(" e ")}.`
          : `1. Financiamento eleitoral: não há doação direta ligada a este nome nas amostras carregadas deste painel.`,
        ownedCompanies.length > 0
          ? `2. Conexão empresarial (Receita Federal): o cruzamento societário aponta participação em ${ownedCompanies
              .map((c) => `${c.company?.label} (${c.role})`)
              .join("; ")}.`
          : `2. Conexão empresarial: nenhuma empresa vinculada a este CPF foi localizada na amostra atual.`,
        downstreamDescriptions.length > 0
          ? `3. Contrato com dinheiro público: seguindo a pista até os cofres municipais, essas empresas ligam-se a: ${downstreamDescriptions.join(" | ")}.`
          : `3. Contrato com dinheiro público: sem contratos municipais ligados diretamente a esta pessoa.`,
      ],
      conclusion:
        financedPols.length > 0 && totalContractsCents > 0
          ? `Conclusão investigativa: A linha sai da campanha eleitoral, atravessa a junta comercial e desemboca em ${formatBRL(
              totalContractsCents
            )} contratados na cidade. É o típico rastro que exige conferência de licitações, aditivos e entregas na fonte oficial.`
          : `Conclusão investigativa: Use os nós conectados abaixo para navegar ponta a ponta pelos documentos oficiais desta rede.`,
    };
  }

  if (selected.kind === "politician") {
    const incomingDonations = relatedEdges.filter(
      (e) => e.kind === "donation" && e.target === selected.id
    );
    const outgoingQsa = relatedEdges.filter(
      (e) => e.kind === "qsa" && e.source === selected.id
    );

    const donorChains: string[] = [];
    let linkedContractsTotal = 0;

    for (const de of incomingDonations) {
      const donor = byId.get(de.source);
      if (!donor) continue;
      const donorCompanies = edges.filter(
        (e) => e.kind === "qsa" && e.source === donor.id
      );
      const companyTexts: string[] = [];
      for (const qc of donorCompanies) {
        const comp = byId.get(qc.target);
        if (!comp) continue;
        const cEdges = edges.filter(
          (e) => e.kind === "contract" && e.target === comp.id
        );
        const cSum = cEdges.reduce((a, b) => a + (b.amountCents ?? 0), 0);
        linkedContractsTotal += cSum;
        companyTexts.push(
          cSum > 0
            ? `${comp.label} (com ${formatBRL(cSum)} em contratos municipais)`
            : `${comp.label}`
        );
      }
      donorChains.push(
        `${donor.label} doou ${formatBRL(de.amountCents ?? 0)}${
          companyTexts.length > 0
            ? ` e figura como sócio em ${companyTexts.join(" e ")}`
            : ""
        }`
      );
    }

    const ownPartnerText = outgoingQsa.map((e) => {
      const comp = byId.get(e.target);
      return `${e.label} em ${comp?.label ?? "empresa fornecedora"}`;
    });

    return {
      headline: `Cadeia eleitoral e societária de ${selected.label}`,
      steps: [
        `1. Posição mapeada: ${selected.label} figura como ${selected.subtitle} nas eleições de Embu-Guaçu.`,
        donorChains.length > 0
          ? `2. Quem financiou e onde esse dinheiro encosta: ${donorChains.join(" | ")}.`
          : `2. Financiamento mapeado: até o momento, esta candidatura não possui doadores ligados a fornecedores municipais nesta amostra do grafo.`,
        ownPartnerText.length > 0
          ? `3. Vínculo societário próprio: o próprio político aparece no quadro de sócios como ${ownPartnerText.join(", ")}.`
          : `3. Vínculo societário próprio: não foram detectados CNPJs fornecedores diretamente no CPF deste candidato neste recorte.`,
      ],
      conclusion:
        linkedContractsTotal > 0
          ? `Conclusão investigativa: Financiadores ligados a esta candidatura também integram empresas que somam ${formatBRL(
              linkedContractsTotal
            )} em contratos públicos locais — uma ligação legítima para fiscalização aberta, que não prova irregularidade sozinha, mas aponta onde conferir preços e entregas.`
          : `Conclusão investigativa: Consulte o relatório completo deste político para ver bens declarados, prestações de contas oficiais no TSE e histórico de votações.`,
    };
  }

  if (selected.kind === "company") {
    const contractEdges = relatedEdges.filter(
      (e) => e.kind === "contract" && e.target === selected.id
    );
    const partnerEdges = relatedEdges.filter(
      (e) => e.kind === "qsa" && e.target === selected.id
    );

    const totalCents = contractEdges.reduce((a, b) => a + (b.amountCents ?? 0), 0);
    const agenciesList = contractEdges.map(
      (ce) => `${byId.get(ce.source)?.label ?? "Órgão"} (${formatBRL(ce.amountCents ?? 0)})`
    );

    const partnerTrails: string[] = [];
    for (const pe of partnerEdges) {
      const person = byId.get(pe.source);
      if (!person) continue;
      const pDonations = edges.filter(
        (e) => e.kind === "donation" && e.source === person.id
      );
      if (pDonations.length > 0) {
        const polsText = pDonations
          .map((d) => `${byId.get(d.target)?.label ?? "candidato"} (${formatBRL(d.amountCents ?? 0)})`)
          .join(" e ");
        partnerTrails.push(
          `${person.label} (${pe.label}) também doou oficialmente para ${polsText}`
        );
      } else {
        partnerTrails.push(
          `${person.label} (${pe.label}) aparece como sócio ligado a político ou fornecedor local`
        );
      }
    }

    const allQsaSummary =
      selected.partners && selected.partners.length > 0
        ? selected.partners.map((p) => `${p.partner_name} (${p.role})`).join("; ")
        : "";

    return {
      headline: `Rastro público da empresa ${selected.label}`,
      steps: [
        agenciesList.length > 0
          ? `1. Dinheiro público contratado: a empresa soma ${formatBRL(
              totalCents
            )} neste recorte, contratada por: ${agenciesList.join(", ")}.`
          : `1. Contratos mapeados: empresa cadastrada no cruzamento societário e eleitoral de Embu-Guaçu.`,
        partnerTrails.length > 0
          ? `2. Quem está por trás do CNPJ (QSA → Campanha): ${partnerTrails.join(" | ")}.${
              allQsaSummary ? ` Quadro societário completo na Receita: ${allQsaSummary}.` : ""
            }`
          : allQsaSummary
          ? `2. Donos e sócios na Receita Federal (QSA): ${allQsaSummary}.`
          : `2. Quadro societário e campanhas: empresa registrada sem quadro de sócios múltiplos divulgado na amostra da Receita.`,
        selected.flagged
          ? `3. Ponto de atenção cadastrado: este CNPJ está destacado com halo vermelho por aparecer em cruzamento de doação, sociedade compartilhada ou sanção cadastral.`
          : `3. Situação na rede: registro contratual publicado no Portal Nacional de Contratações ou Tribunal de Contas.`,
      ],
      conclusion:
        partnerTrails.length > 0
          ? `Conclusão investigativa: O mapa fecha o triângulo completo entre urna eleitoral, contrato social na Receita Federal e contratação com dinheiro da cidade — indicando exatamente quais processos administrativos o cidadão pode auditar.`
          : `Conclusão investigativa: Clique na ficha de despesas e contratos para verificar objeto, vigência, eventuais aditivos e pagamentos efetuados a este CNPJ.`,
    };
  }

  // agency
  const agencyContracts = relatedEdges.filter(
    (e) => e.kind === "contract" && e.source === selected.id
  );
  const totalAgencyCents = agencyContracts.reduce((a, b) => a + (b.amountCents ?? 0), 0);
  const flaggedCompanies = agencyContracts
    .map((ce) => byId.get(ce.target))
    .filter((c) => c?.flagged);

  return {
    headline: `Rede de contratações de ${selected.label}`,
    steps: [
      `1. Volume no mapa: ${selected.label} aparece ligada a ${agencyContracts.length} empresa(s) fornecedora(s) neste painel, totalizando ${formatBRL(
        totalAgencyCents
      )} em contratos.`,
      flaggedCompanies.length > 0
        ? `2. Fornecedores com alerta de cruzamento: ${flaggedCompanies
            .map((c) => c!.label)
            .join(", ")} possuem ligação mapeada com doadores de campanha, sócios compartilhados ou sanções.`
        : `2. Fornecedores no painel: as contratadas listadas ligam-se aos registros oficiais do PNCP e do Tribunal de Contas.`,
      `3. Como seguir o fio: clique em qualquer empresa listada abaixo para caminhar na direção inversa até seus sócios e eventuais doações eleitorais.`,
    ],
    conclusion: `Conclusão investigativa: Este órgão concentra a ponta final onde o dinheiro do contribuinte sai do orçamento público. Comparar quem vence os contratos com quem financiou campanhas ajuda a dar transparência real às escolhas administrativas.`,
  };
}

export function GraphView({
  nodes,
  edges,
}: {
  nodes: GraphNodePayload[];
  edges: GraphEdgePayload[];
}) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    nodes.find((n) => n.flagged)?.id ?? nodes[0]?.id ?? null
  );
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [showControlsDrawer, setShowControlsDrawer] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showActiveEdgeLabels, setShowActiveEdgeLabels] = useState(true);
  const [repulsion, setRepulsion] = useState(1.1);
  const [visibleKinds, setVisibleKinds] = useState<
    Record<GraphNodePayload["kind"], boolean>
  >({
    politician: true,
    person: true,
    company: true,
    agency: true,
  });

  // Filtra nós pelos grupos marcados no painel Obsidian
  const visibleNodes = useMemo(
    () => nodes.filter((n) => visibleKinds[n.kind]),
    [nodes, visibleKinds]
  );

  const visibleNodeIdSet = useMemo(
    () => new Set(visibleNodes.map((n) => n.id)),
    [visibleNodes]
  );

  const visibleEdges = useMemo(
    () =>
      edges.filter(
        (e) => visibleNodeIdSet.has(e.source) && visibleNodeIdSet.has(e.target)
      ),
    [edges, visibleNodeIdSet]
  );

  // Calcula graus para dimensionar os pontos (estilo Obsidian)
  const degreeById = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of visibleNodes) map.set(n.id, 0);
    for (const e of visibleEdges) {
      map.set(e.source, (map.get(e.source) ?? 0) + 1);
      map.set(e.target, (map.get(e.target) ?? 0) + 1);
    }
    return map;
  }, [visibleNodes, visibleEdges]);

  // Posições determinísticas do algoritmo de força orgânico
  const layoutPositions = useMemo(
    () => computeObsidianLayout(visibleNodes, visibleEdges, repulsion),
    [visibleNodes, visibleEdges, repulsion]
  );

  // Foco ativo (hover tem prioridade visual sobre seleção fixa, como no Obsidian)
  const focusId = hoveredNodeId ?? selectedNodeId;

  const neighborSet = useMemo(() => {
    const set = new Set<string>();
    if (!focusId) return set;
    set.add(focusId);
    for (const e of visibleEdges) {
      if (e.source === focusId) set.add(e.target);
      if (e.target === focusId) set.add(e.source);
    }
    return set;
  }, [focusId, visibleEdges]);

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const searchMatchIds = useMemo(() => {
    if (!normalizedSearch) return new Set<string>();
    return new Set(
      visibleNodes
        .filter(
          (n) =>
            n.label.toLowerCase().includes(normalizedSearch) ||
            n.subtitle.toLowerCase().includes(normalizedSearch)
        )
        .map((n) => n.id)
    );
  }, [visibleNodes, normalizedSearch]);

  const flowData = useMemo(() => {
    const hasSearch = normalizedSearch.length > 0;

    const rfNodes: ObsidianFlowNode[] = visibleNodes.map((n) => {
      const pos = layoutPositions.get(n.id) ?? { x: 0, y: 0 };
      const isSelected = n.id === selectedNodeId;
      const isSearchMatch = searchMatchIds.has(n.id);
      const isActive = focusId ? neighborSet.has(n.id) : false;

      let isDimmed = false;
      if (hasSearch) {
        isDimmed = !isSearchMatch;
      } else if (focusId) {
        isDimmed = !isActive;
      }

      return {
        id: n.id,
        type: "obsidian",
        position: pos,
        data: {
          label: n.label,
          subtitle: n.subtitle,
          kind: n.kind,
          flagged: Boolean(n.flagged),
          degree: degreeById.get(n.id) ?? 1,
          isSelected,
          isActive,
          isDimmed,
          isSearchMatch,
          showLabel: showLabels,
        },
      };
    });

    const rfEdges: Edge[] = visibleEdges.map((e) => {
      const baseStroke =
        e.kind === "donation"
          ? "#22c55e"
          : e.kind === "qsa"
          ? "#f5b942"
          : e.kind === "sanction"
          ? "#f43f5e"
          : "#a882ff";

      const isConnectedToFocus =
        Boolean(focusId) && (e.source === focusId || e.target === focusId);
      const isSearchEdge =
        hasSearch && (searchMatchIds.has(e.source) || searchMatchIds.has(e.target));

      const highlighted = isConnectedToFocus || isSearchEdge;
      const dimmed = (Boolean(focusId) || hasSearch) && !highlighted;

      const labelText = e.amountCents
        ? `${e.label} · ${formatBRL(e.amountCents)}`
        : e.label;

      return {
        id: e.id,
        source: e.source,
        target: e.target,
        type: "straight",
        animated: highlighted,
        label: highlighted && showActiveEdgeLabels ? labelText : undefined,
        style: {
          stroke: highlighted ? baseStroke : "#64748b",
          strokeWidth: highlighted ? 2 : 1,
          opacity: dimmed ? 0.08 : highlighted ? 0.92 : 0.36,
          transition: "opacity 180ms ease, stroke-width 180ms ease",
        },
        labelStyle: {
          fill: "#f8fafc",
          fontSize: 9.5,
          fontWeight: 600,
        },
        labelBgStyle: {
          fill: "#0d0e14",
          fillOpacity: 0.92,
          rx: 4,
          ry: 4,
        },
        labelBgPadding: [4, 2] as [number, number],
        markerEnd: highlighted
          ? { type: MarkerType.ArrowClosed, color: baseStroke, width: 14, height: 14 }
          : undefined,
      };
    });

    return { rfNodes, rfEdges };
  }, [
    visibleNodes,
    visibleEdges,
    layoutPositions,
    selectedNodeId,
    focusId,
    neighborSet,
    degreeById,
    showLabels,
    showActiveEdgeLabels,
    normalizedSearch,
    searchMatchIds,
  ]);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;
  const connectedEdges = edges.filter(
    (e) => e.source === selectedNodeId || e.target === selectedNodeId
  );
  const narrative = selectedNode
    ? buildInvestigativeChainNarrative(selectedNode, nodes, edges)
    : null;

  const kindCounts = useMemo(() => {
    const counts: Record<GraphNodePayload["kind"], number> = {
      politician: 0,
      person: 0,
      company: 0,
      agency: 0,
    };
    for (const n of nodes) counts[n.kind] += 1;
    return counts;
  }, [nodes]);

  function toggleKind(kind: GraphNodePayload["kind"]) {
    setVisibleKinds((prev) => ({ ...prev, [kind]: !prev[kind] }));
  }

  return (
    <div className="space-y-4">
      {/* Barra de Seleção Rápida de Nós */}
      <div className="card-surface flex flex-wrap items-center gap-2 p-3.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#a882ff]">
          <Sparkles className="h-3.5 w-3.5" />
          Focar nó na constelação:
        </span>
        {nodes.slice(0, 10).map((n) => {
          const isSelected = n.id === selectedNodeId;
          const dotColor = n.flagged ? FLAGGED_COLOR : OBSIDIAN_GROUPS[n.kind].color;
          return (
            <button
              key={n.id}
              type="button"
              onClick={() => setSelectedNodeId(n.id)}
              onMouseEnter={() => setHoveredNodeId(n.id)}
              onMouseLeave={() => setHoveredNodeId(null)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                isSelected
                  ? "border-[#a882ff] bg-[#a882ff]/20 text-white"
                  : n.flagged
                  ? "border-[#f43f5e]/40 bg-[#f43f5e]/10 text-[#fda4af] hover:border-[#f43f5e]"
                  : "border-white/10 bg-[#0d0e14] text-[#cbd5e1] hover:border-white/25"
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: dotColor }}
              />
              {n.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Canvas Obsidian Graph View */}
        <div className="relative h-[660px] overflow-hidden rounded-2xl border border-white/10 bg-[#0d0e14] shadow-2xl xl:col-span-8">
          <ReactFlow
            nodes={flowData.rfNodes}
            edges={flowData.rfEdges}
            nodeTypes={NODE_TYPES}
            onNodeClick={(_, node) => setSelectedNodeId(node.id)}
            onNodeMouseEnter={(_, node) => setHoveredNodeId(node.id)}
            onNodeMouseLeave={() => setHoveredNodeId(null)}
            onPaneClick={() => setHoveredNodeId(null)}
            fitView
            fitViewOptions={{ padding: 0.22 }}
            minZoom={0.25}
            maxZoom={2.5}
            proOptions={{ hideAttribution: true }}
            style={{ background: "#0d0e14" }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              color="rgba(168, 130, 255, 0.14)"
              gap={26}
              size={1.2}
            />
            <Controls
              showInteractive={false}
              className="!border !border-white/10 !bg-[#151722]/90 !text-[#cbd5e1] [&>button]:!border-white/10 [&>button]:!bg-[#151722] [&>button]:!fill-[#cbd5e1] hover:[&>button]:!bg-[#222536]"
            />
          </ReactFlow>

          {/* Badge topo-esquerdo estilo Obsidian */}
          <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 rounded-lg border border-white/10 bg-[#14161f]/85 px-3 py-1.5 text-[11px] text-[#cbd5e1] backdrop-blur-md">
            <span className="h-2 w-2 rounded-full bg-[#a882ff] shadow-[0_0_8px_#a882ff]" />
            <span className="font-semibold text-[#f8fafc]">Graph View</span>
            <span className="text-[#64748b]">·</span>
            <span className="mono-num text-[#94a3b8]">
              {visibleNodes.length} nós · {visibleEdges.length} conexões
            </span>
          </div>

          {/* Botão flutuante para abrir/fechar o painel de controles Obsidian */}
          <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-2">
            <button
              type="button"
              onClick={() => setShowControlsDrawer((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#14161f]/90 px-2.5 py-1.5 text-[11px] font-medium text-[#e2e8f0] backdrop-blur-md transition-colors hover:border-[#a882ff]/60 hover:text-white"
            >
              {showControlsDrawer ? (
                <>
                  <X className="h-3.5 w-3.5" />
                  Ocultar controles
                </>
              ) : (
                <>
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#a882ff]" />
                  Controles do Grafo
                </>
              )}
            </button>

            {showControlsDrawer && (
              <div className="w-64 space-y-3 rounded-xl border border-white/12 bg-[#14161f]/92 p-3.5 text-xs text-[#cbd5e1] shadow-2xl backdrop-blur-md">
                {/* Busca de Nós */}
                <div>
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
                    Filtros
                  </div>
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#64748b]" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Localizar nó no grafo..."
                      className="w-full rounded-md border border-white/10 bg-[#0b0c12] py-1.5 pr-7 pl-8 text-[11px] text-[#f8fafc] placeholder:text-[#64748b] focus:border-[#a882ff] focus:outline-none"
                    />
                    {searchTerm && (
                      <button
                        type="button"
                        onClick={() => setSearchTerm("")}
                        className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-[#64748b] hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  {normalizedSearch && (
                    <div className="mt-1 text-[10px] text-[#fde047]">
                      {searchMatchIds.size} nó(s) destacado(s)
                    </div>
                  )}
                </div>

                {/* Grupos de Cores (Obsidian Groups) */}
                <div className="border-t border-white/10 pt-2.5">
                  <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
                    Grupos
                  </div>
                  <div className="space-y-1.5">
                    {(
                      Object.keys(OBSIDIAN_GROUPS) as Array<GraphNodePayload["kind"]>
                    ).map((kind) => {
                      const cfg = OBSIDIAN_GROUPS[kind];
                      const active = visibleKinds[kind];
                      return (
                        <label
                          key={kind}
                          className="flex cursor-pointer items-center justify-between text-[11px] text-[#cbd5e1] hover:text-white"
                        >
                          <span className="inline-flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={active}
                              onChange={() => toggleKind(kind)}
                              className="h-3.5 w-3.5 accent-[#a882ff]"
                            />
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: cfg.color }}
                            />
                            <span>{cfg.short}</span>
                          </span>
                          <span className="mono-num text-[10px] text-[#64748b]">
                            {kindCounts[kind]}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Exibição & Forças (Obsidian Display / Forces) */}
                <div className="space-y-2 border-t border-white/10 pt-2.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
                    Exibição e Forças
                  </div>
                  <label className="flex cursor-pointer items-center justify-between text-[11px]">
                    <span>Mostrar nomes dos nós</span>
                    <input
                      type="checkbox"
                      checked={showLabels}
                      onChange={(e) => setShowLabels(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#a882ff]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between text-[11px]">
                    <span>Rótulos nas linhas ativas</span>
                    <input
                      type="checkbox"
                      checked={showActiveEdgeLabels}
                      onChange={(e) => setShowActiveEdgeLabels(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#a882ff]"
                    />
                  </label>
                  <div className="pt-1">
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span>Força de repulsão</span>
                      <span className="mono-num text-[10px] text-[#a882ff]">
                        {repulsion.toFixed(1)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.7}
                      max={1.8}
                      step={0.1}
                      value={repulsion}
                      onChange={(e) => setRepulsion(Number(e.target.value))}
                      className="w-full cursor-pointer accent-[#a882ff]"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Legenda discreta no rodapé do canvas */}
          <div className="pointer-events-none absolute right-3 bottom-3 left-14 hidden flex-wrap items-center justify-end gap-3 rounded-lg border border-white/8 bg-[#14161f]/80 px-3 py-1.5 text-[10px] text-[#94a3b8] backdrop-blur-md sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#a882ff]" /> Político
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#f5b942]" /> Doador / Sócio
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#38bdf8]" /> Empresa
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#34d399]" /> Órgão Público
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#fda4af]">
              <span className="h-2 w-2 rounded-full bg-[#f43f5e] ring-2 ring-[#f43f5e]/40" />{" "}
              Alerta Cruzado
            </span>
          </div>
        </div>

        {/* Lupa Investigativa de Vínculos (preservada com narrativa completa e QSA) */}
        <aside className="card-surface flex flex-col justify-between p-4 xl:col-span-4">
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[#f8fafc]">
                Lupa Investigativa de Vínculos
              </h2>
              <p className="mt-1 text-xs text-[#94a3b8]">
                Passe o mouse ou clique em qualquer nó da constelação para iluminar suas conexões
                e ler a história completa de ponta a ponta.
              </p>
            </div>

            {selectedNode && narrative ? (
              <div className="space-y-3">
                {/* Nó Selecionado */}
                <div
                  className="rounded-xl border border-white/15 border-l-4 bg-black/40 p-3.5"
                  style={{
                    borderLeftColor: selectedNode.flagged
                      ? FLAGGED_COLOR
                      : OBSIDIAN_GROUPS[selectedNode.kind].color,
                  }}
                >
                  <div
                    className="text-[11px] font-semibold"
                    style={{
                      color: selectedNode.flagged
                        ? "#fda4af"
                        : OBSIDIAN_GROUPS[selectedNode.kind].color,
                    }}
                  >
                    {selectedNode.flagged
                      ? `EM DESTAQUE / ALERTA · ${OBSIDIAN_GROUPS[selectedNode.kind].label}`
                      : OBSIDIAN_GROUPS[selectedNode.kind].label}
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-[#f8fafc]">
                    {selectedNode.label}
                  </div>
                  <div className="mono-num mt-1 text-xs text-[#94a3b8]">
                    {selectedNode.subtitle}
                  </div>
                  {selectedNode.kind === "company" && (
                    <div className="mt-2.5">
                      <CompanyPartnersBadge
                        partners={selectedNode.partners}
                        cnpj={selectedNode.subtitle}
                        legalNature={selectedNode.legalNature}
                      />
                    </div>
                  )}
                  {selectedNode.href && (
                    <Link
                      href={selectedNode.href}
                      className="mt-2.5 inline-block text-xs font-semibold text-[#a882ff] hover:underline"
                    >
                      Abrir ficha completa →
                    </Link>
                  )}
                </div>

                {/* Narrativa Investigativa do Início ao Fim */}
                <div className="rounded-xl border border-[#8b5cf6]/35 bg-[#12101d]/80 p-3.5">
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-[#a78bfa]">
                    <FileSearch className="h-3.5 w-3.5" />
                    {narrative.headline}
                  </div>
                  <div className="space-y-2 text-xs leading-relaxed text-[#e2e8f0]">
                    {narrative.steps.map((step, i) => (
                      <p key={i}>{step}</p>
                    ))}
                  </div>
                  <div className="mt-3 border-t border-white/10 pt-2.5 text-xs font-medium leading-relaxed text-[#fde047]">
                    {narrative.conclusion}
                  </div>
                </div>

                {/* Nós Conectados Clicáveis */}
                <div>
                  <div className="mb-2 text-xs font-semibold text-[#f8fafc]">
                    Conexões diretas deste nó ({connectedEdges.length})
                  </div>
                  <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                    {connectedEdges.map((ce) => {
                      const otherId =
                        ce.source === selectedNode.id ? ce.target : ce.source;
                      const other = nodes.find((x) => x.id === otherId);
                      const dotColor = other?.flagged
                        ? FLAGGED_COLOR
                        : other
                        ? OBSIDIAN_GROUPS[other.kind].color
                        : "#94a3b8";
                      return (
                        <button
                          key={ce.id}
                          type="button"
                          onClick={() => setSelectedNodeId(otherId)}
                          onMouseEnter={() => setHoveredNodeId(otherId)}
                          onMouseLeave={() => setHoveredNodeId(null)}
                          className="w-full cursor-pointer rounded-lg border border-white/10 bg-black/30 p-2.5 text-left text-xs transition-colors hover:border-[#a882ff]/60 hover:bg-black/50"
                        >
                          <div className="font-semibold text-[#cbd5e1]">{ce.label}</div>
                          <div className="mt-0.5 flex items-center gap-1.5 font-bold text-[#f8fafc]">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: dotColor }}
                            />
                            <span>→ {other?.label || otherId}</span>
                          </div>
                          {ce.amountCents ? (
                            <div className="mono-num mt-0.5 text-[11px] font-semibold text-[#22c55e]">
                              {formatBRL(ce.amountCents)}
                            </div>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <div className="mt-4 space-y-1.5 border-t border-white/10 pt-3 text-[11px] text-[#94a3b8]">
            <div className="font-semibold text-[#f8fafc]">O que significam as linhas?</div>
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-4 rounded bg-[#22c55e]" /> Doou dinheiro em campanha eleitoral
            </div>
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-4 rounded bg-[#f5b942]" /> Aparece como sócio da empresa na Receita
            </div>
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-4 rounded bg-[#a882ff]" /> Empresa contratada pela Prefeitura/Câmara
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
