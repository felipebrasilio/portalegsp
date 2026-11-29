"use client";

import { useEffect, useState } from "react";
import { BookOpen, Building2, ChevronDown, ChevronUp, Coins, Landmark, Search, Wallet, X } from "lucide-react";
import { CompanyPartnersBadge } from "@/components/company-partners-badge";
import { OfficialSourceBadge } from "@/components/official-source-badge";
import { formatBRL, formatCompactBRL } from "@/lib/format";
import type { TransferRow } from "@/lib/queries-eg";

function splitLongTextForCitizens(raw: string): Array<{ title?: string; text: string }> {
  const clean = raw.replace(/\s+/g, " ").trim();
  if (!clean) return [];

  // Destaca subtítulos em caixa alta comuns nos Planos de Ação do Transferegov
  const sectionPattern =
    /(?=\b(?:JUSTIFICATIVA TÉCNICA[^.:]*|APRESENTAÇÃO DE DIAGNÓSTICO[^.:]*|INFRAESTRUTURA E OPERACIONALIZAÇÃO[^.:]*|INTEGRAÇÃO FUNCIONAL[^.:]*|ADEQUAÇÃO À PORTARIA[^.:]*|OBJETO DO PLANO[^.:]*|META \d+\b)[^.:]*)/g;

  const rawChunks = clean
    .split(sectionPattern)
    .map((c) => c.trim())
    .filter(Boolean);

  const blocks: Array<{ title?: string; text: string }> = [];
  for (const chunk of rawChunks) {
    // Separa cabeçalho em maiúsculas do corpo da explicação
    const m = /^([A-ZÀ-Ú0-9\s/º°-]{12,75}?)\s+(?=[A-ZÀ-Ú][a-zà-ú])(.+)$/.exec(chunk);
    if (m) {
      blocks.push({ title: m[1].trim(), text: m[2].trim() });
    } else {
      blocks.push({ text: chunk });
    }
  }

  // Se houver listas separadas por ponto-e-vírgula, organiza melhor cada bloco longo
  const expanded: Array<{ title?: string; text: string }> = [];
  for (const b of blocks) {
    if (b.text.length > 320 && b.text.includes(";")) {
      const parts = b.text
        .split(/\s*;\s*/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length > 1) {
        expanded.push({ title: b.title, text: `${parts[0]}.` });
        for (const p of parts.slice(1)) {
          expanded.push({ text: `• ${p.replace(/\.$/, "")}.` });
        }
        continue;
      }
    }
    expanded.push(b);
  }
  return expanded;
}

function FormattedTransferDescription({ raw }: { raw: string }) {
  const [expanded, setExpanded] = useState(false);
  const blocks = splitLongTextForCitizens(raw);
  const isLong = blocks.length > 3 || raw.length > 420;
  const visibleBlocks = isLong && !expanded ? blocks.slice(0, 3) : blocks;

  return (
    <div className="space-y-2.5 text-[13px] leading-relaxed text-[#f1f5f9]">
      {visibleBlocks.map((b, i) => (
        <div key={i} className="space-y-1">
          {b.title && (
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#fca5a5]">
              {b.title}
            </div>
          )}
          <p className={b.text.startsWith("• ") ? "pl-3 text-xs text-[#cbd5e1]" : "text-[#e2e8f0]"}>
            {b.text}
          </p>
        </div>
      ))}
      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-[#a78bfa] hover:bg-white/10"
        >
          {expanded ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              Recolher texto completo
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              Ler plano completo ({blocks.length} tópicos)
            </>
          )}
        </button>
      )}
    </div>
  );
}

interface MoneyArrivedPanelProps {
  initialRows: TransferRow[];
  years: number[];
  areas: string[];
  statuses: string[];
  byYear: Array<{ year: number; count: number; total_cents: number; paid_cents: number }>;
  byParliamentarian: Array<{
    parliamentarian_name: string;
    count: number;
    total_cents: number;
    paid_cents: number;
  }>;
  initialQuery?: string;
}

export function MoneyArrivedPanel({
  initialRows,
  years,
  areas,
  statuses,
  byYear,
  byParliamentarian,
  initialQuery = "",
}: MoneyArrivedPanelProps) {
  const [rows, setRows] = useState<TransferRow[]>(initialRows);
  const [q, setQ] = useState(initialQuery);
  const [year, setYear] = useState("ALL");
  const [area, setArea] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const sp = new URLSearchParams();
        if (q.trim()) sp.set("q", q.trim());
        if (year !== "ALL") sp.set("year", year);
        if (area !== "ALL") sp.set("area", area);
        if (status !== "ALL") sp.set("status", status);

        const res = await fetch(`/api/dinheiro-que-chegou?${sp.toString()}`, {
          signal: controller.signal,
        });
        const data = (await res.json()) as { rows?: TransferRow[] };
        if (data.rows) setRows(data.rows);
      } catch {
        // Abort or transient network error ignored
      } finally {
        setLoading(false);
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, year, area, status]);

  const sumTotal = rows.reduce((acc, r) => acc + r.amount_total_cents, 0);
  const sumPaid = rows.reduce((acc, r) => acc + r.amount_paid_cents, 0);
  const sumCusteio = rows.reduce((acc, r) => acc + r.amount_custeio_cents, 0);
  const sumInvestimento = rows.reduce((acc, r) => acc + r.amount_investimento_cents, 0);
  const maxYearCents = Math.max(...byYear.map((y) => y.total_cents), 1);

  const paidPct = sumTotal > 0 ? Math.round((sumPaid / sumTotal) * 100) : 0;

  const areaTotals = new Map<string, number>();
  for (const r of rows) {
    const k = r.public_policy_area || "Área geral";
    areaTotals.set(k, (areaTotals.get(k) ?? 0) + r.amount_total_cents);
  }
  const topAreaEntry = Array.from(areaTotals.entries()).sort((a, b) => b[1] - a[1])[0];

  const filterSummaryParts: string[] = [];
  if (q.trim()) filterSummaryParts.push(`busca "${q.trim()}"`);
  if (year !== "ALL") filterSummaryParts.push(`ano ${year}`);
  if (area !== "ALL") filterSummaryParts.push(`área ${area}`);
  if (status !== "ALL") filterSummaryParts.push(`situação ${status}`);

  return (
    <div className="space-y-6">
      {/* Dicionário Popular Destacado */}
      <section className="card-surface border-l-4 border-l-[#8b5cf6] p-5">
        <div className="mb-3 flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-[#a78bfa]">
          <BookOpen className="h-4 w-4" />
          Guia Rápido · O que significam esses termos na vida real?
        </div>
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-black/30 p-4 text-xs leading-relaxed text-[#cbd5e1]">
            <div className="mb-1.5 font-bold text-white">Emenda / Repasse Especial</div>
            É uma verba extra que deputados ou senadores mandam de Brasília direto para a conta da
            Prefeitura investir na cidade.
          </div>
          <div className="rounded-xl border border-white/10 bg-black/30 p-4 text-xs leading-relaxed text-[#cbd5e1]">
            <div className="mb-1.5 font-bold text-white">Investimento vs. Custeio</div>
            <strong>Investimento</strong> paga obras, reformas, máquinas e viaturas.{" "}
            <strong>Custeio</strong> paga despesas contínuas (remédios, manutenção e serviços do dia
            a dia).
          </div>
          <div className="rounded-xl border border-white/10 bg-black/30 p-4 text-xs leading-relaxed text-[#cbd5e1]">
            <div className="mb-1.5 font-bold text-[#22c55e]">Liberado / Pago na Conta</div>
            Indica quanto do dinheiro prometido no papel já foi efetivamente depositado por Brasília
            na conta bancária vinculada à Prefeitura.
          </div>
        </div>
      </section>

      {/* Resumo Jornalístico Dinâmico Destacado */}
      <section className="card-surface border-l-4 border-l-[#22c55e] bg-gradient-to-r from-[#0e1d15]/85 via-[#11131b]/85 to-[#11131b]/80 p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="badge-pill badge-pill--green">
            SÍNTESE INVESTIGATIVA DESTA CONSULTA
          </span>
          {filterSummaryParts.length > 0 && (
            <span className="mono-num text-[11px] text-[#94a3b8]">
              Filtros ativos: {filterSummaryParts.join(" · ")}
            </span>
          )}
        </div>

        {rows.length === 0 ? (
          <p className="text-sm leading-relaxed text-[#cbd5e1]">
            Nenhum repasse federal corresponde aos filtros selecionados. Tente apagar o texto da
            busca ou selecionar &ldquo;Todos os anos&rdquo;.
          </p>
        ) : (
          <div className="space-y-2 text-sm leading-relaxed text-[#e2e8f0]">
            <p>
              {filterSummaryParts.length > 0
                ? "Dentro desta pesquisa, encontramos "
                : "No levantamento completo enviado de Brasília para Embu-Guaçu, identificamos "}
              <strong className="text-white">{rows.length} plano(s) de transferência</strong> que
              somam <strong className="text-[#22c55e]">{formatBRL(sumTotal)}</strong>.
            </p>
            <p className="text-xs leading-relaxed text-[#cbd5e1]">
              Desse montante,{" "}
              <strong className="text-white">
                {formatBRL(sumPaid)} ({paidPct}%)
              </strong>{" "}
              já caíram na conta bancária oficial do município.{" "}
              {sumInvestimento >= sumCusteio
                ? `A maior parte (${formatBRL(sumInvestimento)}) foi carimbada para Obras e Equipamentos (Investimento), enquanto ${formatBRL(sumCusteio)} ficaram para Custeio diário.`
                : `A maior parte (${formatBRL(sumCusteio)}) foi carimbada para Custeio de serviços, enquanto ${formatBRL(sumInvestimento)} foram destinados a Investimentos.`}
              {topAreaEntry
                ? ` Área líder nesta seleção: ${topAreaEntry[0]} (${formatCompactBRL(topAreaEntry[1])}).`
                : ""}
            </p>
          </div>
        )}
      </section>

      {/* KPIs dinâmicos do filtro */}
      <section className="kpi-grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <div className="kpi-cell">
          <div className="text-xs text-[#94a3b8]">Total Previsto (Filtro)</div>
          <div className="mono-num mt-1.5 text-2xl font-bold text-[#22c55e]">
            {formatBRL(sumTotal)}
          </div>
          <div className="mono-num mt-1 text-[11px] text-[#cbd5e1]">
            {rows.length} plano(s) de repasse
          </div>
        </div>
        <div className="kpi-cell">
          <div className="text-xs text-[#94a3b8]">Já Depositado na Conta</div>
          <div className="mono-num mt-1.5 text-2xl font-bold text-[#f8fafc]">
            {formatBRL(sumPaid)}
          </div>
          <div className="mono-num mt-1 text-[11px] text-[#94a3b8]">
            {paidPct}% liberado por Brasília
          </div>
        </div>
        <div className="kpi-cell">
          <div className="text-xs text-[#94a3b8]">Para Obras e Equipamentos</div>
          <div className="mono-num mt-1.5 text-2xl font-bold text-[#a78bfa]">
            {formatBRL(sumInvestimento)}
          </div>
          <div className="mt-1 text-[11px] text-[#94a3b8]">Categoria: Investimento</div>
        </div>
        <div className="kpi-cell">
          <div className="text-xs text-[#94a3b8]">Para Manutenção e Serviços</div>
          <div className="mono-num mt-1.5 text-2xl font-bold text-[#f8fafc]">
            {formatBRL(sumCusteio)}
          </div>
          <div className="mt-1 text-[11px] text-[#94a3b8]">Categoria: Custeio diário</div>
        </div>
      </section>

      {/* Evolução Anual + Ranking de Parlamentares */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="card-surface p-5">
          <h2 className="text-sm font-bold text-[#f8fafc]">Evolução por Ano em Embu-Guaçu</h2>
          <div className="mt-4 space-y-3">
            {byYear.map((y) => {
              const widthPct = Math.max(4, Math.round((y.total_cents / maxYearCents) * 100));
              const yrPaidPct =
                y.total_cents > 0 ? Math.round((y.paid_cents / y.total_cents) * 100) : 0;
              return (
                <div key={y.year} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="mono-num font-semibold text-[#f8fafc]">
                      {y.year} ({y.count} emenda{y.count > 1 ? "s" : ""})
                    </span>
                    <span className="mono-num font-semibold text-[#22c55e]">
                      {formatBRL(y.total_cents)} ·{" "}
                      <span className="text-[#94a3b8]">{yrPaidPct}% pago</span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/8">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#dc2626] to-[#8b5cf6]"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="card-surface p-5">
          <h2 className="text-sm font-bold text-[#f8fafc]">
            Deputados e Senadores que Enviaram Recursos
          </h2>
          <p className="mt-0.5 text-xs text-[#94a3b8]">
            Clique em qualquer parlamentar abaixo para filtrar na hora o destino das verbas dele.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {byParliamentarian.map((parl) => (
              <button
                key={parl.parliamentarian_name}
                type="button"
                onClick={() => setQ(parl.parliamentarian_name)}
                className={`cursor-pointer rounded-lg border px-3 py-1.5 text-left text-xs transition-colors ${
                  q.toLowerCase() === parl.parliamentarian_name.toLowerCase()
                    ? "border-[#dc2626] bg-[#dc2626]/20 text-white"
                    : "border-white/10 bg-black/30 text-[#cbd5e1] hover:border-white/25"
                }`}
              >
                <div className="font-semibold">{parl.parliamentarian_name}</div>
                <div className="mono-num text-[11px] text-[#22c55e]">
                  {formatCompactBRL(parl.total_cents)} ({parl.count})
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Barra de Busca e Filtros em Tempo Real */}
      <section className="card-surface p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] text-[#94a3b8]" htmlFor="tg-search">
              Buscar por político, bairro, tipo de obra ou número
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#64748b]" />
              <input
                id="tg-search"
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Ex: asfalto, saúde, Nilto Tatto, creche..."
                className="w-full rounded-lg border border-white/10 bg-black/40 py-2 pr-8 pl-9 text-xs text-[#f8fafc] placeholder:text-[#64748b] focus:border-[#dc2626] focus:outline-none"
              />
              {q && (
                <button
                  type="button"
                  onClick={() => setQ("")}
                  className="absolute top-2 right-2 cursor-pointer text-[#94a3b8] hover:text-white"
                  aria-label="Limpar busca"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-[#94a3b8]" htmlFor="tg-year">
              Ano
            </label>
            <select
              id="tg-year"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0b0d14] px-3 py-2 text-xs text-[#f8fafc] focus:border-[#dc2626] focus:outline-none"
            >
              <option value="ALL">Todos os anos</option>
              {years.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-[#94a3b8]" htmlFor="tg-area">
              Área de Atendimento
            </label>
            <select
              id="tg-area"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0b0d14] px-3 py-2 text-xs text-[#f8fafc] focus:border-[#dc2626] focus:outline-none"
            >
              <option value="ALL">Todas as áreas</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-[#94a3b8]" htmlFor="tg-status">
              Situação do Repasse
            </label>
            <select
              id="tg-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0b0d14] px-3 py-2 text-xs text-[#f8fafc] focus:border-[#dc2626] focus:outline-none"
            >
              <option value="ALL">Todas as situações</option>
              {statuses.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        {(q || year !== "ALL" || area !== "ALL" || status !== "ALL") && (
          <div className="mt-3 flex items-center justify-between text-xs text-[#cbd5e1]">
            <span>
              {loading ? "Atualizando…" : `${rows.length} repasse(s) encontrados`}
            </span>
            <button
              type="button"
              onClick={() => {
                setQ("");
                setYear("ALL");
                setArea("ALL");
                setStatus("ALL");
              }}
              className="cursor-pointer font-semibold text-[#fca5a5] hover:underline"
            >
              Limpar filtros
            </button>
          </div>
        )}
      </section>

      {/* Lista Completa de Planos de Ação com Formatação Arejada */}
      {rows.length === 0 ? (
        <div className="card-surface p-8 text-center text-sm text-[#94a3b8]">
          Nenhuma emenda ou repasse encontrado com esses critérios.
        </div>
      ) : (
        <div className="space-y-4">
          {rows.map((tr) => {
            const cardPaidPct =
              tr.amount_total_cents > 0
                ? Math.round((tr.amount_paid_cents / tr.amount_total_cents) * 100)
                : 0;
            return (
              <article
                key={tr.id}
                className="card-surface space-y-4 border-l-4 border-l-[#dc2626]/70 p-5 hover:border-white/20"
              >
                {/* Cabeçalho do Card */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="mono-num badge-pill badge-pill--accent">
                        <Coins className="h-3 w-3" />
                        Plano {tr.transfer_code}
                      </span>
                      <span className="mono-num badge-pill">{tr.year}</span>
                      <span
                        className={`badge-pill ${
                          tr.amount_paid_cents > 0 ? "badge-pill--green" : "badge-pill--gold"
                        }`}
                      >
                        {tr.status}
                      </span>
                      <span className="badge-pill">{tr.public_policy_area}</span>
                    </div>

                    <h3 className="text-base font-bold text-[#f8fafc] sm:text-lg">
                      Indicado por: {tr.parliamentarian_name}
                    </h3>
                    {tr.amendment_number && (
                      <div className="mono-num text-xs text-[#94a3b8]">
                        Emenda Parlamentar nº {tr.amendment_number}
                      </div>
                    )}
                  </div>

                  {/* Caixa de Valor Bem Definida */}
                  <div className="shrink-0 rounded-xl border border-[#22c55e]/30 bg-[#22c55e]/8 px-4 py-2.5 sm:text-right">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#94a3b8]">
                      Valor Total Destinado
                    </div>
                    <div className="mono-num text-xl font-extrabold text-[#22c55e]">
                      {formatBRL(tr.amount_total_cents)}
                    </div>
                    <div className="mono-num mt-0.5 text-xs text-[#cbd5e1]">
                      Pago na conta: <strong className="text-white">{formatBRL(tr.amount_paid_cents)}</strong>{" "}
                      <span className="text-[#94a3b8]">({cardPaidPct}%)</span>
                    </div>
                  </div>
                </div>

                {/* Texto Explicativo do Objeto em Bloco Destacado e Legível */}
                <div className="rounded-xl border border-white/10 border-l-2 border-l-[#a78bfa] bg-black/35 p-4">
                  <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#a78bfa]">
                    Para o que a Prefeitura prometeu usar este dinheiro
                  </div>
                  <FormattedTransferDescription raw={tr.object_description} />
                </div>

                {/* Grade de Detalhes com Campos Separados e Espaçados */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#94a3b8]">
                      <Wallet className="h-3.5 w-3.5 text-[#a78bfa]" />
                      Divisão da Verba
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[#94a3b8]">Obras / Equipamentos:</span>
                        <span className="mono-num font-semibold text-[#f8fafc]">
                          {formatBRL(tr.amount_investimento_cents)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#94a3b8]">Custeio (dia a dia):</span>
                        <span className="mono-num font-semibold text-[#f8fafc]">
                          {formatBRL(tr.amount_custeio_cents)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#94a3b8]">
                      <Building2 className="h-3.5 w-3.5 text-[#22c55e]" />
                      Órgão Responsável / Executor
                    </div>
                    <div className="text-xs font-semibold leading-snug text-[#f8fafc]">
                      {tr.executor_name || tr.beneficiary_name}
                    </div>
                    <CompanyPartnersBadge
                      partners={
                        tr.executor_partners && tr.executor_partners.length > 0
                          ? tr.executor_partners
                          : tr.beneficiary_partners
                      }
                      cnpj={tr.executor_cnpj || tr.beneficiary_cnpj}
                      legalNature={tr.executor_legal_nature}
                      compact
                    />
                  </div>

                  <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#94a3b8]">
                      <Landmark className="h-3.5 w-3.5 text-[#eab308]" />
                      Conta Específica do Repasse
                    </div>
                    <div className="space-y-1 text-xs">
                      <div className="font-medium text-[#f8fafc]">
                        {tr.bank_name || "Banco Oficial"}
                      </div>
                      <div className="mono-num text-[11px] text-[#cbd5e1]">
                        Agência: <strong className="text-white">{tr.bank_agency || "—"}</strong> ·
                        Conta: <strong className="text-white">{tr.bank_account || "—"}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                <OfficialSourceBadge
                  agency={tr.source_agency || "Transferegov"}
                  verifyUrl={tr.official_verify_url}
                  sha256={tr.payload_sha256}
                  collectedAtUtc={tr.collected_at_utc}
                  isSeedDemo={tr.is_seed_demo}
                />
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
