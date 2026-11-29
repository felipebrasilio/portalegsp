"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Building2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Search,
  TrendingUp,
  X,
} from "lucide-react";
import { CompanyPartnersBadge } from "@/components/company-partners-badge";
import { OfficialSourceBadge } from "@/components/official-source-badge";
import { ShareExportBar } from "@/components/share-export-bar";
import { formatBRL, formatCompactBRL, formatDateBR, formatDoc } from "@/lib/format";
import type { ContractRow, ExpenseRow } from "@/lib/queries-eg";
import type {
  ExpenseStageSummary,
  MonthlyExpenseCoverage,
  TopSupplierSummary,
} from "@/lib/queries-extra";

interface ExpensesContractsPanelProps {
  initialTab: "contracts" | "expenses";
  initialQuery: string;
  contractsData: {
    rows: ContractRow[];
    totalCount: number;
    totalCents: number;
    years: number[];
    agencies: string[];
    modalities: string[];
  };
  expensesData: {
    rows: ExpenseRow[];
    totalCount: number;
    totalCents: number;
    eventTypes: string[];
    agencies: string[];
  };
  aggregatedSummary: {
    byStage: ExpenseStageSummary[];
    byMonth: MonthlyExpenseCoverage[];
    topSuppliers: TopSupplierSummary[];
  };
}

export function ExpensesContractsPanel({
  initialTab,
  initialQuery,
  contractsData,
  expensesData,
  aggregatedSummary,
}: ExpensesContractsPanelProps) {
  const resultsAnchorRef = useRef<HTMLDivElement | null>(null);
  const [tab, setTab] = useState<"contracts" | "expenses">(initialTab);
  const [q, setQ] = useState(initialQuery);
  const [year, setYear] = useState("ALL");
  const [agency, setAgency] = useState("ALL");
  const [modality, setModality] = useState("ALL");
  const [eventType, setEventType] = useState("ALL");
  const [sort, setSort] = useState("amount_desc");
  const [minAmountCents, setMinAmountCents] = useState("0");
  const [offset, setOffset] = useState(0);
  const limit = tab === "contracts" ? 25 : 35;

  const [contracts, setContracts] = useState(contractsData.rows);
  const [contractsTotal, setContractsTotal] = useState(contractsData.totalCount);
  const [contractsCents, setContractsCents] = useState(contractsData.totalCents);

  const [expenses, setExpenses] = useState(expensesData.rows);
  const [expensesTotal, setExpensesTotal] = useState(expensesData.totalCount);
  const [expensesCents, setExpensesCents] = useState(expensesData.totalCents);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setQ(initialQuery);
    setTab(initialTab);
    setOffset(0);
  }, [initialQuery, initialTab]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const sp = new URLSearchParams({
          tab,
          limit: String(limit),
          offset: String(offset),
        });
        if (q.trim()) sp.set("q", q.trim());
        if (year !== "ALL") sp.set("year", year);
        if (agency !== "ALL") sp.set("agency", agency);
        if (sort) sp.set("sort", sort);
        if (minAmountCents !== "0") sp.set("minAmountCents", minAmountCents);
        if (tab === "contracts" && modality !== "ALL") sp.set("modality", modality);
        if (tab === "expenses" && eventType !== "ALL") sp.set("eventType", eventType);

        const res = await fetch(`/api/despesas-contratos?${sp.toString()}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        if (tab === "contracts") {
          setContracts(data.rows ?? []);
          setContractsTotal(Number(data.totalCount ?? 0));
          setContractsCents(Number(data.totalCents ?? 0));
        } else {
          setExpenses(data.rows ?? []);
          setExpensesTotal(Number(data.totalCount ?? 0));
          setExpensesCents(Number(data.totalCents ?? 0));
        }
      } catch {
        // Ignore abort
      } finally {
        setLoading(false);
      }
    }, 140);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [tab, q, year, agency, modality, eventType, sort, minAmountCents, offset, limit]);

  function switchTab(next: "contracts" | "expenses") {
    setTab(next);
    setOffset(0);
    setAgency("ALL");
  }

  function handleSelectTopSupplier(supplierName: string) {
    // Recebedores do ranking TCE-SP ficam na aba de Pagamentos e Despesas Diárias
    setTab("expenses");
    setYear("ALL");
    setAgency("ALL");
    setModality("ALL");
    setEventType("ALL");
    setQ(supplierName);
    setOffset(0);
    setTimeout(() => {
      resultsAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  }

  const activeTotal = tab === "contracts" ? contractsTotal : expensesTotal;
  const activeCents = tab === "contracts" ? contractsCents : expensesCents;
  const pageCount = Math.max(1, Math.ceil(activeTotal / limit));
  const currentPage = Math.floor(offset / limit) + 1;

  return (
    <div className="space-y-6">
      {/* Guia Popular: Ciclo do Dinheiro Público */}
      <section className="card-surface border-l-4 border-l-[#dc2626] p-5">
        <div className="mb-3 flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-[#fca5a5]">
          <BookOpen className="h-4 w-4" />
          Entenda o caminho do dinheiro público (Empenhado → Liquidado → Pago)
        </div>
        <div className="grid grid-cols-1 gap-3 text-xs leading-relaxed text-[#cbd5e1] md:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-black/30 p-3.5">
            <strong className="mb-1 block text-white">1. Empenhado (Dinheiro Reservado)</strong>
            A Prefeitura ou a Câmara separam a verba no orçamento para garantir uma compra ou contrato.
          </div>
          <div className="rounded-xl border border-white/10 bg-black/30 p-3.5">
            <strong className="mb-1 block text-white">2. Liquidado (Serviço Conferido)</strong>
            Um fiscal confirma que o produto chegou no almoxarifado ou a etapa da obra foi entregue.
          </div>
          <div className="rounded-xl border border-white/10 bg-black/30 p-3.5">
            <strong className="mb-1 block text-[#22c55e]">3. Pago (Saiu do Banco)</strong>
            É a transferência efetiva do cofre público para a conta da empresa ou beneficiário.
          </div>
        </div>

        {/* Resumo dos Totais por Estágio */}
        {aggregatedSummary.byStage.length > 0 && (
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {aggregatedSummary.byStage.map((st) => (
              <button
                key={st.event_type}
                type="button"
                onClick={() => {
                  setTab("expenses");
                  setEventType(st.event_type);
                  setOffset(0);
                  resultsAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className={`cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                  tab === "expenses" && eventType === st.event_type
                    ? "border-[#dc2626] bg-[#dc2626]/15"
                    : "border-white/10 bg-black/35 hover:border-white/25"
                }`}
              >
                <div className="text-[11px] font-semibold text-[#94a3b8]">{st.event_type}</div>
                <div className="mono-num mt-1 text-sm font-bold text-[#f8fafc]">
                  {formatCompactBRL(st.total_cents)}
                </div>
                <div className="text-[10px] text-[#64748b]">
                  {st.count.toLocaleString("pt-BR")} lançamentos (clique p/ ver)
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Top Fornecedores (Detalhamento do Tribunal de Contas) */}
      {aggregatedSummary.topSuppliers.length > 0 && (
        <section className="card-surface p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#22c55e]" />
              <h2 className="text-sm font-bold text-[#f8fafc]">
                Maiores Recebedores nos Gastos Recentes do Tribunal de Contas
              </h2>
            </div>
            <span className="text-[11px] text-[#94a3b8]">
              Clique em qualquer recebedor abaixo para abrir todos os pagamentos dele no TCE-SP
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {aggregatedSummary.topSuppliers.slice(0, 9).map((sup, idx) => {
              const selected =
                tab === "expenses" &&
                q.trim().toUpperCase() === sup.supplier_name.trim().toUpperCase();
              return (
                <div
                  key={`${sup.supplier_name}-${idx}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSelectTopSupplier(sup.supplier_name)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleSelectTopSupplier(sup.supplier_name);
                    }
                  }}
                  className={`flex cursor-pointer flex-col justify-between gap-2 rounded-xl border p-3.5 text-left transition-all ${
                    selected
                      ? "border-[#22c55e] bg-[#22c55e]/12 shadow-[0_0_20px_rgba(34,197,94,0.12)]"
                      : "border-white/10 bg-black/30 hover:border-white/25 hover:bg-black/45"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-[#f8fafc]">
                        {idx + 1}. {sup.supplier_name}
                      </div>
                      <div className="mono-num mt-0.5 truncate text-[10px] text-[#94a3b8]">
                        {sup.entries_count} lançamentos · {sup.agency_name}
                      </div>
                    </div>
                    <div className="mono-num shrink-0 text-xs font-extrabold text-[#22c55e]">
                      {formatCompactBRL(sup.total_cents)}
                    </div>
                  </div>
                  <div onClick={(e) => e.stopPropagation()}>
                    <CompanyPartnersBadge
                      partners={sup.partners}
                      cnpj={sup.supplier_doc}
                      legalNature={sup.legal_nature}
                      compact
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Âncora de Resultados + Abas */}
      <div ref={resultsAnchorRef} className="scroll-mt-20 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-white/10 bg-black/40 p-1">
            <button
              type="button"
              onClick={() => switchTab("contracts")}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                tab === "contracts"
                  ? "bg-[#dc2626] text-white"
                  : "text-[#94a3b8] hover:text-white"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Contratos Assinados ({contractsData.totalCount})
            </button>
            <button
              type="button"
              onClick={() => switchTab("expenses")}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                tab === "expenses"
                  ? "bg-[#dc2626] text-white"
                  : "text-[#94a3b8] hover:text-white"
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Pagamentos e Despesas Diárias ({expensesData.totalCount.toLocaleString("pt-BR")})
            </button>
          </div>

          <div className="mono-num text-xs text-[#cbd5e1]">
            Resultado desta busca:{" "}
            <strong className="text-white">{activeTotal.toLocaleString("pt-BR")}</strong>{" "}
            registro(s) · Soma:{" "}
            <strong className="text-[#22c55e]">{formatBRL(activeCents)}</strong>
          </div>
        </div>

        {/* Filtros Avançados + Ordenação */}
        <section className="card-surface grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-7">
          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] text-[#94a3b8]" htmlFor="dc-search">
              Buscar empresa, sócio/dono, CNPJ, serviço ou número do contrato/empenho
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#64748b]" />
              <input
                id="dc-search"
                type="text"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setOffset(0);
                }}
                placeholder="Ex: nome do sócio, lixo, merenda, Transportadora..."
                className="w-full rounded-lg border border-white/10 bg-black/40 py-2 pr-8 pl-9 text-xs text-[#f8fafc] placeholder:text-[#64748b] focus:border-[#dc2626] focus:outline-none"
              />
              {q && (
                <button
                  type="button"
                  onClick={() => {
                    setQ("");
                    setOffset(0);
                  }}
                  className="absolute top-2 right-2 cursor-pointer text-[#94a3b8] hover:text-white"
                  aria-label="Limpar busca"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-[#94a3b8]" htmlFor="dc-year">
              Ano
            </label>
            <select
              id="dc-year"
              value={year}
              onChange={(e) => {
                setYear(e.target.value);
                setOffset(0);
              }}
              className="w-full rounded-lg border border-white/10 bg-[#0b0d14] px-3 py-2 text-xs text-[#f8fafc] focus:border-[#dc2626] focus:outline-none"
            >
              <option value="ALL">Todos os anos</option>
              {contractsData.years.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-[#94a3b8]" htmlFor="dc-agency">
              Quem Contratou / Pagou
            </label>
            <select
              id="dc-agency"
              value={agency}
              onChange={(e) => {
                setAgency(e.target.value);
                setOffset(0);
              }}
              className="w-full rounded-lg border border-white/10 bg-[#0b0d14] px-3 py-2 text-xs text-[#f8fafc] focus:border-[#dc2626] focus:outline-none"
            >
              <option value="ALL">Prefeitura e Câmara</option>
              {(tab === "contracts" ? contractsData.agencies : expensesData.agencies).map((ag) => (
                <option key={ag} value={ag}>
                  {ag}
                </option>
              ))}
            </select>
          </div>

          <div>
            {tab === "contracts" ? (
              <>
                <label className="mb-1 block text-[11px] text-[#94a3b8]" htmlFor="dc-mod">
                  Forma de Compra / Modalidade
                </label>
                <select
                  id="dc-mod"
                  value={modality}
                  onChange={(e) => {
                    setModality(e.target.value);
                    setOffset(0);
                  }}
                  className="w-full rounded-lg border border-white/10 bg-[#0b0d14] px-3 py-2 text-xs text-[#f8fafc] focus:border-[#dc2626] focus:outline-none"
                >
                  <option value="ALL">Todas</option>
                  {contractsData.modalities.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <>
                <label className="mb-1 block text-[11px] text-[#94a3b8]" htmlFor="dc-ev">
                  Etapa do Gasto
                </label>
                <select
                  id="dc-ev"
                  value={eventType}
                  onChange={(e) => {
                    setEventType(e.target.value);
                    setOffset(0);
                  }}
                  className="w-full rounded-lg border border-white/10 bg-[#0b0d14] px-3 py-2 text-xs text-[#f8fafc] focus:border-[#dc2626] focus:outline-none"
                >
                  <option value="ALL">Todas as etapas</option>
                  {expensesData.eventTypes.map((ev) => (
                    <option key={ev} value={ev}>
                      {ev}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-[#94a3b8]" htmlFor="dc-sort">
              Ordenar por
            </label>
            <select
              id="dc-sort"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setOffset(0);
              }}
              className="w-full rounded-lg border border-white/10 bg-[#0b0d14] px-3 py-2 text-xs text-[#f8fafc] focus:border-[#dc2626] focus:outline-none"
            >
              <option value="amount_desc">Maior Valor</option>
              <option value="recent">Mais Recente</option>
              {tab === "contracts" && <option value="additives_desc">Maior Aditivo</option>}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-[#94a3b8]" htmlFor="dc-min">
              Valor Mínimo
            </label>
            <select
              id="dc-min"
              value={minAmountCents}
              onChange={(e) => {
                setMinAmountCents(e.target.value);
                setOffset(0);
              }}
              className="w-full rounded-lg border border-white/10 bg-[#0b0d14] px-3 py-2 text-xs text-[#f8fafc] focus:border-[#dc2626] focus:outline-none"
            >
              <option value="0">Qualquer valor</option>
              <option value="1000000">Acima de R$ 10 mil</option>
              <option value="10000000">Acima de R$ 100 mil</option>
              <option value="50000000">Acima de R$ 500 mil</option>
            </select>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <ShareExportBar
            title={`embu-guacu-${tab}`}
            shareText={`Auditoria de ${tab === "contracts" ? "Contratos Municipais" : "Gastos TCE-SP"} em Embu-Guaçu/SP (${activeTotal.toLocaleString("pt-BR")} registros somando ${formatBRL(activeCents)}).`}
            csvFilename={`embu-guacu-${tab}.csv`}
            csvHeaders={
              tab === "contracts"
                ? ["Contrato", "Ano", "Orgao", "CNPJ", "Fornecedor", "Modalidade", "Valor_BRL", "Aditivos_BRL", "SHA256"]
                : ["Data", "Etapa", "Empenho", "Orgao", "Documento", "Recebedor", "Valor_BRL", "SHA256"]
            }
            csvRows={
              tab === "contracts"
                ? contracts.map((c) => [
                    c.contract_number,
                    c.year,
                    c.agency_name,
                    c.supplier_cnpj,
                    c.supplier_name,
                    c.bidding_modality,
                    (c.current_amount_cents / 100).toFixed(2),
                    (c.additives_amount_cents / 100).toFixed(2),
                    c.payload_sha256,
                  ])
                : expenses.map((e) => [
                    e.expense_date_iso || `${e.month}/${e.year}`,
                    e.event_type,
                    e.commitment_number,
                    e.agency_name,
                    e.supplier_cpf_cnpj || e.supplier_doc_raw || "",
                    e.supplier_name,
                    (e.amount_cents / 100).toFixed(2),
                    e.payload_sha256,
                  ])
            }
          />
        </div>

        {(q || year !== "ALL" || agency !== "ALL" || modality !== "ALL" || eventType !== "ALL") && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 px-4 py-2 text-xs">
            <span className="text-[#cbd5e1]">
              {loading
                ? "Atualizando registros…"
                : `Mostrando ${activeTotal.toLocaleString("pt-BR")} registro(s) filtrados${
                    q ? ` para "${q}"` : ""
                  }.`}
            </span>
            <button
              type="button"
              onClick={() => {
                setQ("");
                setYear("ALL");
                setAgency("ALL");
                setModality("ALL");
                setEventType("ALL");
                setOffset(0);
              }}
              className="cursor-pointer font-semibold text-[#fca5a5] hover:underline"
            >
              Limpar todos os filtros
            </button>
          </div>
        )}

        {/* Conteúdo */}
        {tab === "contracts" ? (
          <div className="space-y-3">
            {contracts.length === 0 ? (
              <div className="card-surface p-8 text-center text-sm text-[#94a3b8]">
                Nenhum contrato encontrado para essa pesquisa.{" "}
                {q && (
                  <button
                    type="button"
                    onClick={() => setTab("expenses")}
                    className="ml-1 cursor-pointer font-semibold text-[#22c55e] underline"
                  >
                    Ver em Pagamentos e Despesas Diárias →
                  </button>
                )}
              </div>
            ) : (
              contracts.map((ct) => (
                <article key={ct.id} className="card-surface space-y-3 p-4.5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="mono-num badge-pill badge-pill--accent">
                          Contrato {ct.contract_number}
                        </span>
                        <span className="badge-pill">{ct.bidding_modality}</span>
                        <span className="badge-pill">{ct.status}</span>
                        <span className="mono-num text-[11px] text-[#94a3b8]">
                          Assinado: {formatDateBR(ct.signature_date)}
                          {ct.expiration_date
                            ? ` · Válido até: ${formatDateBR(ct.expiration_date)}`
                            : ""}
                        </span>
                      </div>
                      <h3 className="mt-2 text-sm font-bold text-[#f8fafc]">
                        <Link
                          href={`/empresas/${ct.supplier_cnpj}`}
                          className="hover:text-[#fca5a5] hover:underline"
                          title="Abrir Raio-X completo desta empresa"
                        >
                          {ct.supplier_name}
                        </Link>
                      </h3>
                      <div className="mono-num text-[11px] text-[#94a3b8]">
                        CNPJ: {formatDoc(ct.supplier_cnpj)} · Órgão: {ct.agency_name}
                        {ct.process_number ? ` · Processo: ${ct.process_number}` : ""}
                      </div>
                      <CompanyPartnersBadge
                        partners={ct.partners}
                        cnpj={ct.supplier_cnpj}
                        legalNature={ct.legal_nature}
                      />
                    </div>
                    <div className="shrink-0 sm:text-right">
                      <div className="mono-num text-base font-extrabold text-[#f8fafc]">
                        {formatBRL(ct.current_amount_cents)}
                      </div>
                      {ct.additives_amount_cents > 0 && (
                        <div className="mono-num text-[11px] text-[#eab308]">
                          Começou em {formatBRL(ct.initial_amount_cents)} (+
                          {formatBRL(ct.additives_amount_cents)} de acréscimo/aditivo)
                        </div>
                      )}
                    </div>
                  </div>

                  <p className="rounded-lg border border-white/10 bg-black/30 p-3 text-xs leading-relaxed text-[#cbd5e1]">
                    <strong className="text-white">O que foi contratado: </strong>
                    {ct.object_description}
                  </p>

                  <OfficialSourceBadge
                    agency={ct.source_agency || "Portal Nacional de Contratações (PNCP)"}
                    verifyUrl={ct.official_verify_url}
                    sha256={ct.payload_sha256}
                    collectedAtUtc={ct.collected_at_utc}
                    isSeedDemo={ct.is_seed_demo}
                  />
                </article>
              ))
            )}
          </div>
        ) : expenses.length === 0 ? (
          <div className="card-surface p-8 text-center text-sm text-[#94a3b8]">
            Nenhum lançamento contábil encontrado no Tribunal de Contas para essa seleção.
          </div>
        ) : (
          <div className="card-surface overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-white/10 bg-black/45 text-[11px] text-[#94a3b8]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Data / Mês</th>
                  <th className="px-4 py-3 font-semibold">Etapa</th>
                  <th className="px-4 py-3 font-semibold">Nº Empenho</th>
                  <th className="px-4 py-3 font-semibold">Empresa / Recebedor</th>
                  <th className="px-4 py-3 font-semibold">Órgão</th>
                  <th className="px-4 py-3 text-right font-semibold">Valor</th>
                  <th className="px-4 py-3 font-semibold">Conferência Oficial</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {expenses.map((ex) => (
                  <tr key={ex.id} className="hover:bg-white/5">
                    <td className="mono-num whitespace-nowrap px-4 py-3 text-[#cbd5e1]">
                      <div>{formatDateBR(ex.expense_date_iso)}</div>
                      <div className="text-[10px] text-[#64748b]">
                        {String(ex.month).padStart(2, "0")}/{ex.year}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`badge-pill ${
                          ex.event_type.toLowerCase().includes("pago")
                            ? "badge-pill--green"
                            : ex.event_type.toLowerCase().includes("anula")
                            ? "badge-pill--red"
                            : ""
                        }`}
                      >
                        {ex.event_type}
                      </span>
                    </td>
                    <td className="mono-num whitespace-nowrap px-4 py-3 text-[#f8fafc]">
                      {ex.commitment_number}
                    </td>
                    <td className="max-w-xs px-4 py-3">
                      <div className="truncate font-semibold text-[#f8fafc]" title={ex.supplier_name}>
                        {ex.supplier_name}
                      </div>
                      <div className="mono-num truncate text-[10px] text-[#64748b]">
                        {ex.supplier_doc_raw || formatDoc(ex.supplier_cpf_cnpj)}
                      </div>
                      <CompanyPartnersBadge
                        partners={ex.partners}
                        cnpj={ex.supplier_cpf_cnpj || ex.supplier_doc_raw}
                        legalNature={ex.legal_nature}
                        compact
                      />
                    </td>
                    <td className="max-w-[200px] truncate px-4 py-3 text-[#94a3b8]">
                      {ex.agency_name}
                    </td>
                    <td className="mono-num whitespace-nowrap px-4 py-3 text-right font-bold text-[#22c55e]">
                      {formatBRL(ex.amount_cents)}
                    </td>
                    <td className="px-4 py-3">
                      <OfficialSourceBadge
                        agency={ex.source_agency || "TCE-SP"}
                        verifyUrl={ex.official_verify_url}
                        sha256={ex.payload_sha256}
                        compact
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Paginação */}
        {pageCount > 1 && (
          <div className="card-surface flex items-center justify-between px-4 py-2.5 text-xs text-[#94a3b8]">
            <span className="mono-num">
              Página {currentPage} de {pageCount}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={offset <= 0}
                onClick={() => setOffset((o) => Math.max(0, o - limit))}
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/15 px-2.5 py-1 hover:border-white/30 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Anterior
              </button>
              <button
                type="button"
                disabled={offset + limit >= activeTotal}
                onClick={() => setOffset((o) => o + limit)}
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/15 px-2.5 py-1 hover:border-white/30 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Próxima
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
