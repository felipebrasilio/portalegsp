"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Filter, Search, X } from "lucide-react";

export interface NameOption {
  value: string;
  label: string;
}

export interface NameOptionGroup {
  tabId: string;
  label: string;
  options: NameOption[];
}

export function PoliticiansNameFilter({
  activeTab,
  selectedName,
  groups,
  extraParams,
}: {
  activeTab: string;
  selectedName: string;
  groups: NameOptionGroup[];
  extraParams?: {
    office?: string;
    result?: string;
    year?: string;
  };
}) {
  const router = useRouter();
  const [textQuery, setTextQuery] = useState(selectedName);

  const visibleGroups =
    activeTab === "todos"
      ? groups
      : groups.filter((g) => g.tabId === activeTab);

  const totalOptions = visibleGroups.reduce((acc, g) => acc + g.options.length, 0);

  const activeGroupLabel =
    activeTab === "prefeitos"
      ? "Prefeitos e Vices"
      : activeTab === "secretarias"
      ? "Secretários e 16 Pastas"
      : activeTab === "vereadores"
      ? "Vereadores na Câmara"
      : activeTab === "candidaturas"
      ? "Candidatos TSE"
      : "Todas as Categorias";

  function buildUrl(nextName: string) {
    const sp = new URLSearchParams();
    if (activeTab && activeTab !== "todos") {
      sp.set("tab", activeTab);
    }
    const clean = nextName.trim();
    if (clean) {
      sp.set("nome", clean);
    }
    if (extraParams?.year && extraParams.year !== "ALL") {
      sp.set("year", extraParams.year);
    }
    if (extraParams?.office && extraParams.office !== "ALL") {
      sp.set("office", extraParams.office);
    }
    if (extraParams?.result && extraParams.result !== "ALL") {
      sp.set("result", extraParams.result);
    }
    const qs = sp.toString();
    return qs ? `/politicos?${qs}` : "/politicos";
  }

  function handleSelectChange(value: string) {
    setTextQuery(value);
    router.push(buildUrl(value));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    router.push(buildUrl(textQuery));
  }

  function handleClear() {
    setTextQuery("");
    router.push(buildUrl(""));
  }

  // Verifica se o valor atual bate exatamente com uma opção da lista
  const exactMatchValue = visibleGroups.some((g) =>
    g.options.some((o) => o.value === selectedName)
  )
    ? selectedName
    : "";

  return (
    <form
      onSubmit={handleSubmit}
      className="card-surface grid grid-cols-1 gap-3 p-4 lg:grid-cols-12"
    >
      <div className="lg:col-span-6">
        <label
          htmlFor="politico-nome-select"
          className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#a78bfa]"
        >
          <Filter className="h-3.5 w-3.5" />
          Selecionar nome em {activeGroupLabel} (A–Z · {totalOptions} opções)
        </label>
        <select
          id="politico-nome-select"
          value={exactMatchValue}
          onChange={(e) => handleSelectChange(e.target.value)}
          className="w-full cursor-pointer rounded-lg border border-[#3f3f46] bg-[#0b0b0e] px-3 py-2 text-xs text-[#fafafa] focus:border-[#8b5cf6] focus:outline-none"
        >
          <option value="">
            — Todos em {activeGroupLabel} ({totalOptions} nomes em ordem alfabética) —
          </option>
          {visibleGroups.length === 1
            ? visibleGroups[0].options.map((opt) => (
                <option key={`${visibleGroups[0].tabId}-${opt.value}-${opt.label}`} value={opt.value}>
                  {opt.label}
                </option>
              ))
            : visibleGroups.map((group) => (
                <optgroup key={group.tabId} label={group.label}>
                  {group.options.map((opt) => (
                    <option key={`${group.tabId}-${opt.value}-${opt.label}`} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
              ))}
        </select>
      </div>

      <div className="lg:col-span-4">
        <label
          htmlFor="politico-busca-texto"
          className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#94a3b8]"
        >
          Ou digite parte do nome, pasta ou partido
        </label>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#71717a]" />
          <input
            id="politico-busca-texto"
            type="text"
            value={textQuery}
            onChange={(e) => setTextQuery(e.target.value)}
            placeholder="Ex: Sargento Neres, Saúde, MDB..."
            className="w-full rounded-lg border border-[#27272a] bg-[#0b0b0e] py-2 pr-3 pl-8 text-xs text-[#fafafa] placeholder:text-[#71717a] focus:border-[#8b5cf6] focus:outline-none"
          />
        </div>
      </div>

      <div className="flex items-end gap-2 lg:col-span-2">
        <button
          type="submit"
          className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#8b5cf6] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#7c3aed]"
        >
          Filtrar
        </button>
        {(selectedName || textQuery) && (
          <button
            type="button"
            onClick={handleClear}
            title="Limpar filtro de nome"
            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#3f3f46] bg-[#18181b] px-2.5 py-2 text-xs text-[#cbd5e1] transition-colors hover:border-[#ef4444]/60 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </form>
  );
}
