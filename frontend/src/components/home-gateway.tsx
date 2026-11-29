"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  Building2,
  Clock,
  Coins,
  Eye,
  FileText,
  Fingerprint,
  Landmark,
  LockOpen,
  Network,
  Radar,
  Scale,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { CONSENT_STORAGE_KEY } from "@/components/legal-consent-modal";
import { formatCompactBRL, formatDateTimeBR } from "@/lib/format";
import type { SyncUpdateInfo } from "@/lib/company-qsa";
import type { KpisSummary } from "@/lib/queries-eg";
import type { InvestigativeStory } from "@/lib/queries-extra";

interface CustodySourceItem {
  source_agency: string;
  total: number;
  real_count: number;
  last_collected: string;
}

interface HomeGatewayProps {
  kpis: KpisSummary;
  stories: InvestigativeStory[];
  custodyBreakdown: CustodySourceItem[];
  latestSyncUpdate: SyncUpdateInfo | null;
}

export function HomeGateway({
  kpis,
  stories,
  custodyBreakdown,
  latestSyncUpdate,
}: HomeGatewayProps) {
  const [hydrated, setHydrated] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [unlocking, setUnlocking] = useState(false);

  const totalAlerts =
    kpis.redflags_doador_fornecedor +
    kpis.redflags_fornecedor_sancionado +
    kpis.redflags_concentracao +
    kpis.redflags_socios_comum;

  const totalCamaraDocs = kpis.total_leis_aprovadas + kpis.total_projetos_e_materias;

  useEffect(() => {
    setHydrated(true);
    try {
      if (window.localStorage.getItem(CONSENT_STORAGE_KEY)) {
        setAccepted(true);
      }
    } catch {
      setAccepted(false);
    }

    const onAccepted = () => setAccepted(true);
    window.addEventListener("eg:consent-accepted", onAccepted);
    return () => window.removeEventListener("eg:consent-accepted", onAccepted);
  }, []);

  function handleUnlockPortal() {
    setUnlocking(true);
    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, new Date().toISOString());
    } catch {
      // Ignore strict storage mode
    }
    window.dispatchEvent(new CustomEvent("eg:consent-accepted"));
    setTimeout(() => {
      setAccepted(true);
      setUnlocking(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }, 360);
  }

  // Enquanto não clicar em "Li, compreendi e acessar o Portal", exibe APENAS a Capa Investigativa com o Aviso Constitucional
  if (!hydrated || !accepted) {
    return (
      <div className="card-surface hacker-grid-bg relative overflow-hidden p-5 sm:p-8 lg:p-10">
        <div
          aria-hidden="true"
          className="scan-beam pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-transparent via-[#dc2626]/12 to-transparent"
        />

        <div className="relative z-10 mx-auto max-w-4xl space-y-6">
          <div className="space-y-3 text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#dc2626]/50 bg-[#dc2626]/15 px-4 py-1 text-[11px] font-bold tracking-wider uppercase text-[#fca5a5]">
              <Radar className="h-3.5 w-3.5 animate-pulse text-[#ef4444]" />
              <span>REDES DE FISCALIZAÇÃO · EMBU-GUAÇU / SP</span>
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight text-[#f8fafc] sm:text-4xl">
              Para onde vai o dinheiro público de{" "}
              <span className="bg-gradient-to-r from-[#ef4444] via-[#f8fafc] to-[#a78bfa] bg-clip-text text-transparent">
                Embu-Guaçu
              </span>
              ?
            </h1>

            <p className="mx-auto max-w-2xl text-sm leading-relaxed text-[#cbd5e1]">
              Jornalismo de dados aberto ao cidadão: contratos da Prefeitura, repasses de Brasília,
              prefeitos e secretários dos últimos 8 anos e todas as leis e projetos da Câmara —
              ligados direto às fontes oficiais.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-white/10 bg-black/35 p-3.5 text-center backdrop-blur-md">
              <div className="mono-num text-lg font-bold text-[#22c55e] sm:text-xl">
                {formatCompactBRL(kpis.valor_total_dinheiro_chegou_cents)}
              </div>
              <div className="mt-0.5 text-[11px] text-[#94a3b8]">Em verbas federais rastreadas</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/35 p-3.5 text-center backdrop-blur-md">
              <div className="mono-num text-lg font-bold text-[#f8fafc] sm:text-xl">
                {formatCompactBRL(kpis.valor_total_contratos_cents)}
              </div>
              <div className="mt-0.5 text-[11px] text-[#94a3b8]">Em contratos sob consulta</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/35 p-3.5 text-center backdrop-blur-md">
              <div className="mono-num text-lg font-bold text-[#a78bfa] sm:text-xl">
                {totalCamaraDocs.toLocaleString("pt-BR")}
              </div>
              <div className="mt-0.5 text-[11px] text-[#94a3b8]">Leis e projetos da Câmara</div>
            </div>
            <div className="rounded-xl border border-[#dc2626]/40 bg-[#dc2626]/10 p-3.5 text-center backdrop-blur-md">
              <div className="mono-num text-lg font-bold text-[#fca5a5] sm:text-xl">
                {totalAlerts} alertas
              </div>
              <div className="mt-0.5 text-[11px] text-[#cbd5e1]">Sinais que merecem atenção</div>
            </div>
          </div>

          <section className="overflow-hidden rounded-2xl border border-white/15 bg-[#0b0d14]/90 shadow-[0_24px_80px_rgba(0,0,0,0.75)] backdrop-blur-xl">
            <div className="border-b border-white/10 border-l-4 border-l-[#dc2626] bg-black/40 px-5 py-4 sm:px-6">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#dc2626]/45 bg-[#dc2626]/15 text-[#fca5a5]">
                  <Scale className="h-5 w-5" />
                </div>
                <div>
                  <p className="mono-num text-[11px] font-bold tracking-wider text-[#fca5a5]">
                    AVISO CONSTITUCIONAL E DE CONTROLE SOCIAL · EMBU-GUAÇU/SP
                  </p>
                  <h2 className="mt-0.5 text-base font-bold text-[#f8fafc] sm:text-lg">
                    Transparência Pública, Liberdade de Informação e Custódia Criptográfica
                  </h2>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 sm:p-6">
              <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-[#f8fafc]">
                  <BookOpenCheck className="h-4 w-4 text-[#22c55e]" />
                  Fiscalizar é um Direito Constitucional Seu
                </div>
                <p className="text-xs leading-relaxed text-[#94a3b8]">
                  A{" "}
                  <strong className="text-[#f8fafc]">
                    Constituição Federal (Art. 5º e Art. 220)
                  </strong>{" "}
                  e a{" "}
                  <strong className="text-[#f8fafc]">
                    Lei de Acesso à Informação (Lei nº 12.527/2011)
                  </strong>{" "}
                  garantem a todo cidadão o direito de acompanhar gastos, contratos, leis e campanhas
                  eleitorais. Tudo o que você verá a seguir vem de portais oficiais públicos.
                </p>
              </div>

              <div className="rounded-xl border border-dashed border-white/20 bg-black/30 p-4">
                <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-[#f8fafc]">
                  <Fingerprint className="h-4 w-4 text-[#eab308]" />
                  Como Ler sem Injustiças: Indício Não é Prova
                </div>
                <p className="text-xs leading-relaxed text-[#94a3b8]">
                  Quando o portal aponta um alerta automático (como um doador de campanha que tem
                  empresa fornecedora), isso não significa culpa automática. Cada ficha traz o link{" "}
                  <strong className="text-[#f8fafc]">&ldquo;Verificar na Fonte Oficial&rdquo;</strong>{" "}
                  com código de autenticidade digital para você mesmo conferir no site do governo.
                </p>
              </div>
            </div>

            <div className="flex flex-col items-center justify-between gap-4 border-t border-white/10 bg-black/45 px-5 py-4 sm:flex-row sm:px-6">
              <span className="text-xs text-[#94a3b8]">
                Clique ao lado para destravar a edição completa com as 5 reportagens investigativas.
              </span>
              <button
                type="button"
                onClick={handleUnlockPortal}
                disabled={unlocking}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#b91c1c] to-[#dc2626] px-6 py-3 text-sm font-bold text-white shadow-[0_0_24px_rgba(220,38,38,0.4)] hover:brightness-110 disabled:opacity-70 sm:w-auto"
              >
                <LockOpen className="h-4 w-4" />
                {unlocking
                  ? "Abrindo edição investigativa…"
                  : "Li, compreendi e acessar o Portal"}
              </button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const badgeClasses: Record<InvestigativeStory["badgeVariant"], string> = {
    red: "badge-pill--red",
    gold: "badge-pill--gold",
    green: "badge-pill--green",
    accent: "badge-pill--accent",
  };

  const tickerItems = [
    ...(latestSyncUpdate?.has_new_data
      ? [
          `NOVA ATUALIZAÇÃO (00H00): +${latestSyncUpdate.total_new_records.toLocaleString("pt-BR")} novo(s) registro(s) encontrado(s) em ${latestSyncUpdate.run_day_brt}`,
        ]
      : [
          `MONITORAMENTO AUTOMÁTICO ÀS 00H00: varredura diária ativa nos portais oficiais de Embu-Guaçu`,
        ]),
    `EMENDAS FEDERAIS: ${formatCompactBRL(kpis.valor_total_dinheiro_chegou_cents)} em ${kpis.total_planos_dinheiro_chegou} planos de repasse`,
    `CONTRATOS SOB LUPA: ${formatCompactBRL(kpis.valor_total_contratos_cents)} em ${kpis.total_contratos_municipais} instrumentos`,
    `GASTOS TCE-SP: ${kpis.total_despesas_tcesp.toLocaleString("pt-BR")} empenhos, liquidações e pagamentos`,
    `CÂMARA MUNICIPAL: ${kpis.total_leis_aprovadas} leis e ${kpis.total_projetos_e_materias.toLocaleString("pt-BR")} matérias abertas à busca`,
    `ALERTAS AUTOMÁTICOS: ${totalAlerts} indícios cruzados para conferência cidadã`,
  ];

  return (
    <div className="reveal-up space-y-6">
      {/* Faixa Estilo CNN Breaking Ticker */}
      <div className="flex items-center overflow-hidden rounded-xl border border-white/10 bg-[#0d1017]/90 backdrop-blur-md">
        <div className="flex shrink-0 items-center gap-2 bg-[#cc0000] px-3.5 py-2 text-[11px] font-black tracking-wider uppercase text-white">
          <span className="h-2 w-2 animate-ping rounded-full bg-white" />
          <span>AO VIVO</span>
        </div>
        <div className="min-w-0 flex-1 overflow-hidden py-2">
          <div className="cnn-ticker-track gap-8 text-xs font-medium text-[#cbd5e1]">
            {[...tickerItems, ...tickerItems].map((item, idx) => (
              <span key={idx} className="inline-flex items-center gap-2 whitespace-nowrap">
                <span className="h-1.5 w-1.5 rounded-full bg-[#dc2626]" />
                <span>{item}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Hero Editorial Investigativo (Sem botões duplicados de Denúncia/Doação) */}
      <section className="card-surface hacker-grid-bg relative overflow-hidden border-l-4 border-l-[#dc2626] p-6 sm:p-7">
        <div
          aria-hidden="true"
          className="scan-beam pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-transparent via-[#dc2626]/10 to-transparent"
        />
        <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-3xl space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="badge-pill badge-pill--red">
                <Eye className="h-3 w-3" />
                EDIÇÃO ESPECIAL · EMBU-GUAÇU / SP
              </span>
              <span className="badge-pill badge-pill--accent">
                Jornalismo Cidadão · Fontes Oficiais Verificáveis
              </span>
              <span className="badge-pill badge-pill--green">
                <Clock className="h-3 w-3" />
                Busca automática diária: 00h00 BRT
              </span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#f8fafc] sm:text-3xl">
              Painel Investigativo de Embu-Guaçu
            </h1>
            <p className="text-sm leading-relaxed text-[#cbd5e1]">
              Abaixo estão as <strong className="text-white">5 apurações principais</strong> desta
              edição para qualquer morador entender rapidamente para onde vai o dinheiro público,
              quem são os donos das empresas contratadas e o que está sendo votado na Câmara.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/#investigacoes"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/8 px-4 py-2.5 text-xs font-semibold text-white hover:border-[#dc2626]/60 hover:bg-white/12"
            >
              Ir para as 5 Reportagens
              <ArrowRight className="h-3.5 w-3.5 text-[#ef4444]" />
            </Link>
          </div>
        </div>
      </section>

      {/* Destaque de Nova Atualização Encontrada na Varredura das 00h00 */}
      {latestSyncUpdate?.has_new_data ? (
        <section className="card-surface border-l-4 border-l-[#22c55e] bg-[#0c1610]/85 p-5 shadow-[0_0_28px_rgba(34,197,94,0.08)]">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#22c55e]/50 bg-[#22c55e]/15 px-2.5 py-0.5 text-[11px] font-black tracking-wider uppercase text-[#4ade80]">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#22c55e]" />
                  NOVA ATUALIZAÇÃO ENCONTRADA · VARREDURA DAS 00H00
                </span>
                <span className="mono-num text-[11px] text-[#94a3b8]">
                  Registrada em {latestSyncUpdate.run_day_brt}
                </span>
              </div>
              <h2 className="text-base font-extrabold text-[#f8fafc] sm:text-lg">
                +{latestSyncUpdate.total_new_records.toLocaleString("pt-BR")} novo(s) registro(s)
                oficial(is) capturado(s) para auditoria cidadã
              </h2>
              <p className="text-xs leading-relaxed text-[#cbd5e1]">
                O robô de transparência varre automaticamente todos os portais oficiais diariamente às{" "}
                <strong className="text-white">00h00</strong> (horário de Brasília) e encontrou novidades
                nesta rodada:
              </p>
            </div>

            <div className="flex flex-wrap gap-2 shrink-0">
              {(latestSyncUpdate.new_partners_count > 0 ||
                latestSyncUpdate.new_contracts_count > 0 ||
                latestSyncUpdate.new_expenses_count > 0) && (
                <Link
                  href="/despesas-contratos"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#22c55e]/40 bg-[#22c55e]/15 px-3 py-1.5 text-xs font-bold text-[#86efac] hover:bg-[#22c55e]/25"
                >
                  Conferir Empresas e Sócios
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
              {latestSyncUpdate.new_redflags_count > 0 && (
                <Link
                  href="/red-flags"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#ef4444]/40 bg-[#ef4444]/15 px-3 py-1.5 text-xs font-bold text-[#fca5a5] hover:bg-[#ef4444]/25"
                >
                  +{latestSyncUpdate.new_redflags_count} Novo(s) Alerta(s)
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
              {(latestSyncUpdate.new_laws_count > 0 || latestSyncUpdate.new_matters_count > 0) && (
                <Link
                  href="/camara"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#a78bfa]/40 bg-[#a78bfa]/15 px-3 py-1.5 text-xs font-bold text-[#ddd6fe] hover:bg-[#a78bfa]/25"
                >
                  Novas Leis / Projetos
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </div>

          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {latestSyncUpdate.highlights.map((hl, idx) => (
              <li
                key={idx}
                className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/35 px-3 py-2 text-xs text-[#f8fafc]"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#4ade80]" />
                <span>{hl}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Grade de KPIs Simplificados */}
      <section className="kpi-grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Link href="/politicos" className="kpi-cell hover:bg-white/6">
          <div className="flex items-center justify-between text-xs text-[#94a3b8]">
            <span>Quem Manda e Disputou</span>
            <Users className="h-3.5 w-3.5 text-[#a78bfa]" />
          </div>
          <div className="mono-num mt-2 text-2xl font-bold text-[#f8fafc]">
            {kpis.total_politicos_locais}
          </div>
          <div className="mt-1 text-[11px] text-[#94a3b8]">
            Prefeitos, {kpis.total_vereadores_sapl} vereadores e secretários
          </div>
        </Link>

        <Link href="/camara" className="kpi-cell hover:bg-white/6">
          <div className="flex items-center justify-between text-xs text-[#94a3b8]">
            <span>Câmara Municipal</span>
            <Landmark className="h-3.5 w-3.5 text-[#a78bfa]" />
          </div>
          <div className="mono-num mt-2 text-2xl font-bold text-[#f8fafc]">
            {totalCamaraDocs.toLocaleString("pt-BR")}
          </div>
          <div className="mt-1 text-[11px] text-[#94a3b8]">
            {kpis.total_leis_aprovadas} leis e {kpis.total_projetos_e_materias.toLocaleString("pt-BR")}{" "}
            projetos
          </div>
        </Link>

        <Link href="/dinheiro-que-chegou" className="kpi-cell hover:bg-white/6">
          <div className="flex items-center justify-between text-xs text-[#94a3b8]">
            <span>Dinheiro de Brasília</span>
            <Coins className="h-3.5 w-3.5 text-[#22c55e]" />
          </div>
          <div className="mono-num mt-2 text-2xl font-bold text-[#22c55e]">
            {formatCompactBRL(kpis.valor_total_dinheiro_chegou_cents)}
          </div>
          <div className="mt-1 text-[11px] text-[#94a3b8]">
            {kpis.total_planos_dinheiro_chegou} repasses e emendas
          </div>
        </Link>

        <Link href="/despesas-contratos" className="kpi-cell hover:bg-white/6">
          <div className="flex items-center justify-between text-xs text-[#94a3b8]">
            <span>Contratos Assinados</span>
            <Building2 className="h-3.5 w-3.5 text-[#a78bfa]" />
          </div>
          <div className="mono-num mt-2 text-2xl font-bold text-[#f8fafc]">
            {formatCompactBRL(kpis.valor_total_contratos_cents)}
          </div>
          <div className="mt-1 text-[11px] text-[#94a3b8]">
            {kpis.total_contratos_municipais} contratos e{" "}
            {kpis.total_despesas_tcesp.toLocaleString("pt-BR")} gastos
          </div>
        </Link>

        <Link href="/red-flags" className="kpi-cell hover:bg-white/6">
          <div className="flex items-center justify-between text-xs text-[#94a3b8]">
            <span>Alertas de Atenção</span>
            <AlertTriangle className="h-3.5 w-3.5 text-[#ef4444]" />
          </div>
          <div className="mono-num mt-2 text-2xl font-bold text-[#fca5a5]">{totalAlerts}</div>
          <div className="mt-1 text-[11px] text-[#94a3b8]">Sinais para você conferir</div>
        </Link>

        <Link href="/grafo" className="kpi-cell hover:bg-white/6">
          <div className="flex items-center justify-between text-xs text-[#94a3b8]">
            <span>Mapa de Ligações</span>
            <Network className="h-3.5 w-3.5 text-[#22c55e]" />
          </div>
          <div className="mono-num mt-2 text-2xl font-bold text-[#22c55e]">
            {kpis.total_registros_custodia_sha256.toLocaleString("pt-BR")}
          </div>
          <div className="mt-1 text-[11px] text-[#94a3b8]">Documentos autenticados</div>
        </Link>
      </section>

      {/* 5 CARDS DE NOTÍCIAS INVESTIGATIVAS EM DESTAQUE */}
      <section id="investigacoes" className="space-y-4">
        <div className="flex flex-col gap-2 border-l-4 border-[#dc2626] pl-3.5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold tracking-wider uppercase text-[#fca5a5]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>DESTAQUES DA REDAÇÃO INVESTIGATIVA</span>
            </div>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-[#f8fafc]">
              5 Matérias e Achados que Precisam da Sua Atenção
            </h2>
            <p className="text-xs text-[#94a3b8]">
              Clique em qualquer reportagem abaixo para abrir os números detalhados e links diretos
              para comprovação oficial.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {stories.slice(0, 5).map((story, idx) => (
            <Link
              key={story.slug}
              href={`/materias/${story.slug}`}
              className={`investigative-card card-surface flex flex-col justify-between p-5 ${
                idx === 0
                  ? "lg:col-span-2 border-l-4 border-l-[#dc2626] bg-gradient-to-br from-[#16121b]/90 via-[#11131b]/85 to-[#0d0f16]/90"
                  : ""
              }`}
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="mono-num text-[11px] font-bold text-[#fca5a5]">
                    {story.kicker}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className={`badge-pill ${badgeClasses[story.badgeVariant]}`}>
                      {story.attentionBadge}
                    </span>
                    <span className="text-[11px] text-[#94a3b8]">{story.readTime}</span>
                  </div>
                </div>

                <h3 className="text-base font-bold leading-snug text-[#f8fafc] sm:text-xl">
                  {story.title}
                </h3>

                <p className="text-xs leading-relaxed text-[#cbd5e1] sm:text-[13px]">{story.lead}</p>

                <ul className="space-y-1.5 rounded-xl border border-white/10 bg-black/30 p-3.5 text-xs text-[#94a3b8]">
                  {story.highlights.map((hl, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#dc2626]" />
                      <span className="text-[#cbd5e1]">{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3.5">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-[#94a3b8]">
                    {story.headlineStatLabel}
                  </div>
                  <div className="mono-num text-sm font-bold text-[#22c55e]">
                    {story.headlineStatValue}
                  </div>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3.5 py-2 text-xs font-semibold text-white">
                  Ler apuração completa
                  <ArrowRight className="h-3.5 w-3.5 text-[#ef4444]" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Guia Simples das Fontes Oficiais */}
      <section className="card-surface p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#f8fafc]">
              De onde vêm esses dados e como você pode conferir?
            </h2>
            <p className="text-xs text-[#94a3b8]">
              Não inventamos números: cada painel espelha documentos públicos oficiais com selo
              digital de integridade.
            </p>
          </div>
          <Link
            href="/camara"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#fca5a5] hover:underline"
          >
            <FileText className="h-3.5 w-3.5" />
            Ver Leis da Câmara
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {custodyBreakdown.map((item) => (
            <div
              key={item.source_agency}
              className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-4 py-3"
            >
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-[#f8fafc]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#22c55e]" />
                  <span>{item.source_agency}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-[#64748b]">
                  Atualizado em {formatDateTimeBR(item.last_collected)}
                </div>
              </div>
              <div className="text-right">
                <div className="mono-num text-sm font-bold text-[#22c55e]">
                  {item.total.toLocaleString("pt-BR")}
                </div>
                <div className="text-[10px] text-[#94a3b8]">documentos</div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
