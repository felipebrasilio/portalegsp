"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Coins,
  FileText,
  Landmark,
  MapPin,
  Search,
  Users,
  X,
} from "lucide-react";
import { formatBRL, formatCompactBRL } from "@/lib/format";
import type { FtsSearchHit, NeighborhoodSummary } from "@/lib/search-fts";

const TYPE_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  ALL: { label: "Tudo", badgeClass: "badge-pill--accent" },
  company: { label: "Empresas", badgeClass: "badge-pill--gold" },
  partner: { label: "Sócios / Donos", badgeClass: "badge-pill--gold" },
  contract: { label: "Contratos", badgeClass: "badge-pill--accent" },
  expense: { label: "Pagamentos TCE-SP", badgeClass: "badge-pill--green" },
  transfer: { label: "Emendas / Obras", badgeClass: "badge-pill--green" },
  law: { label: "Leis", badgeClass: "" },
  matter: { label: "Projetos Câmara", badgeClass: "" },
  politician: { label: "Políticos", badgeClass: "badge-pill--red" },
  admin: { label: "Prefeitos e Secretários", badgeClass: "badge-pill--red" },
};

const QUICK_SUGGESTIONS = [
  "merenda",
  "pavimentação",
  "saúde",
  "lixo",
  "Cipó",
  "Val Flor",
  "Filipinho",
  "transporte",
];

function renderHighlightedSnippet(snippet: string) {
  if (!snippet) return null;
  const parts = snippet.split(/(\[\[.*?\]\])/g);
  return parts.map((part, idx) => {
    if (part.startsWith("[[") && part.endsWith("]]")) {
      return (
        <mark
          key={idx}
          className="rounded bg-[#eab308]/25 px-1 font-semibold text-[#fef08a]"
        >
          {part.slice(2, -2)}
        </mark>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

interface UnifiedSearchPanelProps {
  initialQuery: string;
  initialType: string;
  initialNeighborhood: string;
  initialHits: FtsSearchHit[];
  initialCounts: Record<string, number>;
  initialTotal: number;
  neighborhoods: NeighborhoodSummary[];
}

export function UnifiedSearchPanel({
  initialQuery,
  initialType,
  initialNeighborhood,
  initialHits,
  initialCounts,
  initialTotal,
  neighborhoods,
}: UnifiedSearchPanelProps) {
  const [q, setQ] = useState(initialQuery);
  const [type, setType] = useState(initialType || "ALL");
  const [neighborhood, setNeighborhood] = useState(initialNeighborhood || "");
  const [hits, setHits] = useState<FtsSearchHit[]>(initialHits);
  const [counts, setCounts] = useState<Record<string, number>>(initialCounts);
  const [total, setTotal] = useState(initialTotal);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const sp = new URLSearchParams();
        if (q.trim()) sp.set("q", q.trim());
        if (type && type !== "ALL") sp.set("type", type);
        if (neighborhood) sp.set("neighborhood", neighborhood);
        const res = await fetch(`/api/buscar?${sp.toString()}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        setHits(data.hits ?? []);
        setCounts(data.countsByType ?? {});
        setTotal(Number(data.totalCount ?? 0));
      } catch {
        // Ignora abort
      } finally {
        setLoading(false);
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, type, neighborhood]);

  const tabKeys = Object.keys(TYPE_META);

  return (
    <div className="space-y-6">
      {/* Caixa de Busca Raio-X */}
      <section className="card-surface space-y-4 border-l-4 border-l-[#dc2626] p-5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[#ef4444]" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Digite qualquer termo: nome de sócio, empresa, CNPJ, bairro, merenda, asfalto, lei ou político..."
            className="w-full rounded-xl border border-white/15 bg-black/45 py-3 pr-10 pl-10 text-sm text-[#f8fafc] placeholder:text-[#64748b] focus:border-[#dc2626] focus:outline-none"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ("")}
              className="absolute top-3 right-3 cursor-pointer text-[#94a3b8] hover:text-white"
              aria-label="Limpar busca"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="text-[#94a3b8]">Sugestões rápidas:</span>
          {QUICK_SUGGESTIONS.map((sug) => (
            <button
              key={sug}
              type="button"
              onClick={() => setQ(sug)}
              className="cursor-pointer rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[#cbd5e1] transition-colors hover:border-[#dc2626]/60 hover:text-white"
            >
              {sug}
            </button>
          ))}
        </div>
      </section>

      {/* Mapa de Bairros e Localidades de Embu-Guaçu (Ordem Alfabética + CEP Oficial) */}
      {neighborhoods.length > 0 && (
        <section className="card-surface space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#22c55e]" />
                <h2 className="text-sm font-bold text-[#f8fafc]">
                  O que foi gasto ou votado no seu bairro? (Embu-Guaçu/SP · {neighborhoods.length} bairros A–Z)
                </h2>
              </div>
              <p className="mt-1 text-xs text-[#94a3b8]">
                Cruzamento por endereço, logradouro e faixa de CEP oficial dos Correios (06900 a 06949)
                para vincular cada obra, contrato ou lei ao bairro correto.
              </p>
            </div>
            {neighborhood && (
              <button
                type="button"
                onClick={() => setNeighborhood("")}
                className="cursor-pointer rounded-lg border border-[#ef4444]/40 bg-[#ef4444]/10 px-3 py-1.5 text-xs font-semibold text-[#fca5a5] hover:bg-[#ef4444]/20"
              >
                Limpar bairro ({neighborhood})
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2 lg:col-span-2">
              <label
                htmlFor="nb-select"
                className="mb-1 block text-[11px] font-semibold text-[#cbd5e1]"
              >
                Selecionar Bairro de Embu-Guaçu (Ordem Alfabética A–Z)
              </label>
              <select
                id="nb-select"
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0b0d14] px-3.5 py-2.5 text-xs text-[#f8fafc] focus:border-[#22c55e] focus:outline-none"
              >
                <option value="">
                  Todos os bairros de Embu-Guaçu/SP ({neighborhoods.length} localidades)
                </option>
                {neighborhoods.map((nb) => (
                  <option key={nb.neighborhood} value={nb.neighborhood}>
                    {nb.neighborhood} — {nb.documents_count} registro(s)
                    {nb.total_amount_cents > 0
                      ? ` · ${formatCompactBRL(nb.total_amount_cents)}`
                      : ""}
                    {` · CEP ${nb.cep_range}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-end rounded-xl border border-white/10 bg-black/30 px-3.5 py-2 text-[11px] text-[#94a3b8]">
              <span>
                Bairros com registros mapeados:{" "}
                <strong className="text-[#4ade80]">
                  {neighborhoods.filter((n) => n.documents_count > 0).length}
                </strong>{" "}
                de <strong className="text-white">{neighborhoods.length}</strong>
              </span>
              <span className="mt-0.5 text-[10px] text-[#64748b]">
                Selecione qualquer bairro acima ou clique nos destaques abaixo
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {neighborhoods
              .filter((nb) => nb.documents_count > 0)
              .map((nb) => {
                const active = neighborhood === nb.neighborhood;
                return (
                  <button
                    key={nb.neighborhood}
                    type="button"
                    onClick={() => setNeighborhood(active ? "" : nb.neighborhood)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition-all ${
                      active
                        ? "border-[#22c55e] bg-[#22c55e]/20 font-bold text-[#86efac]"
                        : "border-white/10 bg-black/35 text-[#cbd5e1] hover:border-white/30 hover:text-white"
                    }`}
                    title={`CEP ${nb.cep_range}`}
                  >
                    <MapPin className="h-3 w-3 text-[#22c55e]" />
                    <span>{nb.neighborhood}</span>
                    <span className="mono-num rounded bg-black/40 px-1.5 py-0.5 text-[10px] text-[#94a3b8]">
                      {nb.documents_count}
                    </span>
                    {nb.total_amount_cents > 0 && (
                      <span className="mono-num text-[10px] font-semibold text-[#4ade80]">
                        {formatCompactBRL(nb.total_amount_cents)}
                      </span>
                    )}
                  </button>
                );
              })}
          </div>
        </section>
      )}

      {/* Abas por Categoria */}
      <div className="flex flex-wrap items-center gap-2">
        {tabKeys.map((key) => {
          const count = key === "ALL" ? total : counts[key] ?? 0;
          const active = type === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setType(key)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "border-[#dc2626] bg-[#dc2626] text-white"
                  : "border-white/10 bg-black/35 text-[#cbd5e1] hover:border-white/25 hover:text-white"
              }`}
            >
              <span>{TYPE_META[key].label}</span>
              <span className="mono-num rounded bg-black/30 px-1.5 py-0.5 text-[10px]">
                {count.toLocaleString("pt-BR")}
              </span>
            </button>
          );
        })}
      </div>

      {/* Lista de Resultados */}
      <section className="space-y-3">
        <div className="flex items-center justify-between text-xs text-[#94a3b8]">
          <span>
            {loading
              ? "Cruzando índice FTS5 em tempo real…"
              : `${hits.length} resultado(s) exibido(s) de ${total.toLocaleString("pt-BR")} encontrado(s)`}
          </span>
          {(q || neighborhood || type !== "ALL") && (
            <button
              type="button"
              onClick={() => {
                setQ("");
                setType("ALL");
                setNeighborhood("");
              }}
              className="cursor-pointer text-[#fca5a5] hover:underline"
            >
              Resetar filtros
            </button>
          )}
        </div>

        {hits.length === 0 ? (
          <div className="card-surface p-8 text-center text-sm text-[#94a3b8]">
            Nenhum documento localizado para esta combinação de busca e bairro. Tente termos mais
            curtos (ex.: nome do bairro, serviço ou sobrenome do sócio).
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {hits.map((hit, idx) => {
              const meta = TYPE_META[hit.entity_type] ?? TYPE_META.ALL;
              return (
                <Link
                  key={`${hit.entity_type}-${hit.entity_id}-${idx}`}
                  href={hit.href}
                  className="card-surface group flex flex-col justify-between gap-2.5 p-4 transition-all hover:border-[#dc2626]/60 hover:bg-white/[0.04]"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`badge-pill ${meta.badgeClass}`}>{meta.label}</span>
                        {hit.year > 0 && (
                          <span className="mono-num badge-pill">{hit.year}</span>
                        )}
                        {hit.neighborhood && (
                          <span className="badge-pill badge-pill--green">
                            <MapPin className="h-3 w-3" />
                            {hit.neighborhood}
                          </span>
                        )}
                      </div>
                      {hit.amount_cents > 0 && (
                        <span className="mono-num text-xs font-extrabold text-[#22c55e]">
                          {formatBRL(hit.amount_cents)}
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-bold text-[#f8fafc] group-hover:text-[#fca5a5]">
                      {hit.title}
                    </h3>
                    <div className="text-xs text-[#94a3b8]">{hit.subtitle}</div>
                    {hit.snippet && (
                      <p className="line-clamp-3 text-xs leading-relaxed text-[#cbd5e1]">
                        {renderHighlightedSnippet(hit.snippet)}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-white/10 pt-2 text-[11px] font-semibold text-[#fca5a5]">
                    <span className="inline-flex items-center gap-1 text-[#94a3b8]">
                      {hit.entity_type === "company" ? (
                        <Building2 className="h-3.5 w-3.5" />
                      ) : hit.entity_type === "partner" ? (
                        <Users className="h-3.5 w-3.5" />
                      ) : hit.entity_type === "transfer" ? (
                        <Coins className="h-3.5 w-3.5" />
                      ) : hit.entity_type === "law" || hit.entity_type === "matter" ? (
                        <Landmark className="h-3.5 w-3.5" />
                      ) : (
                        <FileText className="h-3.5 w-3.5" />
                      )}
                      Abrir ficha detalhada
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

