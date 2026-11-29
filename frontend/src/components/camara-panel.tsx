"use client";

import { useEffect, useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Landmark,
  Search,
  X,
} from "lucide-react";
import { OfficialSourceBadge } from "@/components/official-source-badge";
import { formatDateBR } from "@/lib/format";
import type { LegislativeMatterRow, MunicipalLawRow } from "@/lib/queries-extra";

interface CamaraPanelProps {
  initialTab: "laws" | "matters";
  initialQuery: string;
  initialData: {
    laws: MunicipalLawRow[];
    lawsTotalCount: number;
    matters: LegislativeMatterRow[];
    mattersTotalCount: number;
    years: number[];
    normaTypes: string[];
    matterTypes: string[];
  };
}

const TOPIC_SHORTCUTS = ["saúde", "educação", "transporte", "obra", "esporte", "água", "IPTU"];

export function CamaraPanel({ initialTab, initialQuery, initialData }: CamaraPanelProps) {
  const [tab, setTab] = useState<"laws" | "matters">(initialTab);
  const [q, setQ] = useState(initialQuery);
  const [year, setYear] = useState("ALL");
  const [normaType, setNormaType] = useState("ALL");
  const [matterType, setMatterType] = useState("ALL");
  const [tramitation, setTramitation] = useState("ALL");
  const [offset, setOffset] = useState(0);
  const limit = 25;

  const [laws, setLaws] = useState<MunicipalLawRow[]>(initialData.laws);
  const [lawsTotal, setLawsTotal] = useState(initialData.lawsTotalCount);
  const [matters, setMatters] = useState<LegislativeMatterRow[]>(initialData.matters);
  const [mattersTotal, setMattersTotal] = useState(initialData.mattersTotalCount);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const sp = new URLSearchParams({
          limit: String(limit),
          offset: String(offset),
        });
        if (q.trim()) sp.set("q", q.trim());
        if (year !== "ALL") sp.set("year", year);
        if (normaType !== "ALL") sp.set("normaType", normaType);
        if (matterType !== "ALL") sp.set("matterType", matterType);
        if (tramitation !== "ALL") sp.set("tramitation", tramitation);

        const res = await fetch(`/api/camara?${sp.toString()}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        setLaws(data.laws ?? []);
        setLawsTotal(Number(data.lawsTotalCount ?? 0));
        setMatters(data.matters ?? []);
        setMattersTotal(Number(data.mattersTotalCount ?? 0));
      } catch {
        // Abort ignored
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, year, normaType, matterType, tramitation, offset, limit]);

  const activeTotal = tab === "laws" ? lawsTotal : mattersTotal;
  const pageCount = Math.max(1, Math.ceil(activeTotal / limit));
  const currentPage = Math.floor(offset / limit) + 1;

  return (
    <div className="space-y-5">
      {/* Guia em linguagem popular sobre a Câmara */}
      <section className="rounded-xl border border-[#27272a] bg-[#0b0b0e] p-4">
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[#a78bfa]">
          <BookOpen className="h-4 w-4" />
          Entenda o que cada documento da Câmara Municipal significa na prática
        </div>
        <div className="grid grid-cols-1 gap-3 text-xs leading-relaxed text-[#a1a1aa] md:grid-cols-3">
          <div>
            <strong className="text-[#fafafa]">Lei Aprovada (Norma Jurídica):</strong> já foi votada,
            sancionada e está valendo na cidade. Define direitos, regras de construção, impostos ou
            programas municipais.
          </div>
          <div>
            <strong className="text-[#fafafa]">Projeto de Lei:</strong> é uma proposta em discussão.
            Só passa a valer depois que os vereadores votam e o prefeito assina (sanciona).
          </div>
          <div>
            <strong className="text-[#fafafa]">Requerimento vs. Indicação:</strong> no requerimento o
            vereador cobra documentos ou respostas oficiais da Prefeitura; na indicação apenas sugere
            melhorias (como poda de árvore ou asfalto).
          </div>
        </div>
      </section>

      {/* Resumo dinâmico da busca atual */}
      <section className="rounded-xl border border-[#8b5cf6]/35 bg-[#8b5cf6]/8 p-4 text-xs leading-relaxed text-[#d4d4d8]">
        <strong className="text-[#fafafa]">Resumo desta consulta: </strong>
        {q.trim()
          ? `Para o termo "${q.trim()}"${year !== "ALL" ? ` no ano ${year}` : ""}, encontramos ${lawsTotal} lei(s) aprovada(s) e ${mattersTotal} proposta(s)/requerimento(s) na Câmara de Embu-Guaçu.`
          : `Exibindo o acervo aberto da Câmara Municipal${year !== "ALL" ? ` em ${year}` : ""}: são ${lawsTotal} leis ou normas sancionadas e ${mattersTotal} projetos, requerimentos e indicações disponíveis para leitura.`}
      </section>

      {/* Abas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-[#27272a] bg-[#0b0b0e] p-1">
          <button
            type="button"
            onClick={() => {
              setTab("laws");
              setOffset(0);
            }}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium transition-colors ${
              tab === "laws"
                ? "bg-[#1c1c22] text-[#fafafa]"
                : "text-[#a1a1aa] hover:text-[#fafafa]"
            }`}
          >
            <Landmark className="h-3.5 w-3.5 text-[#22c55e]" />
            Leis e Normas Aprovadas ({lawsTotal})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("matters");
              setOffset(0);
            }}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium transition-colors ${
              tab === "matters"
                ? "bg-[#1c1c22] text-[#fafafa]"
                : "text-[#a1a1aa] hover:text-[#fafafa]"
            }`}
          >
            <FileText className="h-3.5 w-3.5 text-[#a78bfa]" />
            Projetos, Requerimentos e Indicações ({mattersTotal})
          </button>
        </div>

        <div className="text-xs text-[#a1a1aa]">
          Clique em um assunto rápido:{" "}
          {TOPIC_SHORTCUTS.map((topic) => (
            <button
              key={topic}
              type="button"
              onClick={() => {
                setQ(topic);
                setOffset(0);
              }}
              className="mr-1.5 mt-1 cursor-pointer rounded border border-[#27272a] bg-[#131317] px-2 py-0.5 text-[11px] text-[#d4d4d8] hover:border-[#8b5cf6] hover:text-[#fafafa]"
            >
              {topic}
            </button>
          ))}
        </div>
      </div>

      {/* Filtros */}
      <section className="card-surface grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <label className="mb-1 block text-[11px] text-[#71717a]" htmlFor="cam-q">
            Pesquisar por palavra-chave, número ou assunto
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#71717a]" />
            <input
              id="cam-q"
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setOffset(0);
              }}
              placeholder="Ex: saúde, escola, transporte, asfalto, orçamento..."
              className="w-full rounded-lg border border-[#27272a] bg-[#0b0b0e] py-2 pr-8 pl-9 text-xs text-[#fafafa] placeholder:text-[#71717a] focus:border-[#8b5cf6] focus:outline-none"
            />
            {q && (
              <button
                type="button"
                onClick={() => {
                  setQ("");
                  setOffset(0);
                }}
                className="absolute top-2 right-2 cursor-pointer text-[#71717a] hover:text-[#fafafa]"
                aria-label="Limpar busca"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] text-[#71717a]" htmlFor="cam-year">
            Ano
          </label>
          <select
            id="cam-year"
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setOffset(0);
            }}
            className="w-full rounded-lg border border-[#27272a] bg-[#0b0b0e] px-3 py-2 text-xs text-[#fafafa] focus:border-[#8b5cf6] focus:outline-none"
          >
            <option value="ALL">Todos os anos</option>
            {initialData.years.map((yr) => (
              <option key={yr} value={String(yr)}>
                {yr}
              </option>
            ))}
          </select>
        </div>

        <div>
          {tab === "laws" ? (
            <>
              <label className="mb-1 block text-[11px] text-[#71717a]" htmlFor="cam-nt">
                Tipo de Lei / Norma
              </label>
              <select
                id="cam-nt"
                value={normaType}
                onChange={(e) => {
                  setNormaType(e.target.value);
                  setOffset(0);
                }}
                className="w-full rounded-lg border border-[#27272a] bg-[#0b0b0e] px-3 py-2 text-xs text-[#fafafa] focus:border-[#8b5cf6] focus:outline-none"
              >
                <option value="ALL">Todos os tipos</option>
                {initialData.normaTypes.map((nt) => (
                  <option key={nt} value={nt}>
                    {nt}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <>
              <label className="mb-1 block text-[11px] text-[#71717a]" htmlFor="cam-mt">
                Tipo de Proposta
              </label>
              <select
                id="cam-mt"
                value={matterType}
                onChange={(e) => {
                  setMatterType(e.target.value);
                  setOffset(0);
                }}
                className="w-full rounded-lg border border-[#27272a] bg-[#0b0b0e] px-3 py-2 text-xs text-[#fafafa] focus:border-[#8b5cf6] focus:outline-none"
              >
                <option value="ALL">Todos os tipos</option>
                {initialData.matterTypes.map((mt) => (
                  <option key={mt} value={mt}>
                    {mt}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      </section>

      {tab === "matters" && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[#71717a]">Situação na Câmara:</span>
          {[
            { v: "ALL", label: "Todas" },
            { v: "1", label: "Em andamento / Tramitação" },
            { v: "0", label: "Concluídas / Arquivadas" },
          ].map((opt) => (
            <button
              key={opt.v}
              type="button"
              onClick={() => {
                setTramitation(opt.v);
                setOffset(0);
              }}
              className={`cursor-pointer rounded-md border px-3 py-1 transition-colors ${
                tramitation === opt.v
                  ? "border-[#8b5cf6] bg-[#8b5cf6]/15 text-[#fafafa]"
                  : "border-[#27272a] bg-[#131317] text-[#a1a1aa]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {loading && <div className="text-xs text-[#a78bfa]">Atualizando documentos da Câmara…</div>}

      {/* Lista de Documentos */}
      {tab === "laws" ? (
        laws.length === 0 ? (
          <div className="card-surface p-8 text-center text-sm text-[#a1a1aa]">
            Nenhuma lei ou norma encontrada para o filtro digitado.
          </div>
        ) : (
          <div className="space-y-3">
            {laws.map((law) => (
              <article key={law.id} className="card-surface p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="badge-pill badge-pill--green">{law.norma_type}</span>
                      <span className="mono-num badge-pill">Nº {law.norma_number}/{law.year}</span>
                      {law.law_date && (
                        <span className="mono-num text-[11px] text-[#71717a]">
                          Data: {formatDateBR(law.law_date)}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-semibold text-[#fafafa] sm:text-base">{law.title}</h3>
                  </div>

                  {law.pdf_url && (
                    <a
                      href={law.pdf_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#22c55e]/45 bg-[#22c55e]/10 px-3 py-1.5 text-xs font-medium text-[#22c55e] hover:bg-[#22c55e]/20"
                    >
                      Ler Texto Oficial (PDF)
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>

                <p className="mt-2.5 rounded-lg border border-[#27272a] bg-[#0b0b0e] p-3 text-xs leading-relaxed text-[#d4d4d8]">
                  <strong className="text-[#fafafa]">Do que trata esta norma: </strong>
                  {law.summary}
                </p>

                <OfficialSourceBadge
                  agency="Câmara Municipal de Embu-Guaçu (SAPL)"
                  verifyUrl={law.official_verify_url}
                  sha256={law.payload_sha256 || ""}
                  compact
                />
              </article>
            ))}
          </div>
        )
      ) : matters.length === 0 ? (
        <div className="card-surface p-8 text-center text-sm text-[#a1a1aa]">
          Nenhum projeto, requerimento ou indicação encontrado para o filtro digitado.
        </div>
      ) : (
        <div className="space-y-3">
          {matters.map((mat) => (
            <article key={mat.id} className="card-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge-pill badge-pill--accent">{mat.matter_type}</span>
                    <span className="mono-num badge-pill">
                      Nº {mat.matter_number}/{mat.year}
                    </span>
                    <span
                      className={`badge-pill ${
                        mat.in_tramitation ? "badge-pill--gold" : "badge-pill--green"
                      }`}
                    >
                      {mat.in_tramitation ? "Em Tramitação" : "Tramitação Encerrada"}
                    </span>
                    {mat.presentation_date && (
                      <span className="mono-num text-[11px] text-[#71717a]">
                        Apresentado em {formatDateBR(mat.presentation_date)}
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-[#fafafa] sm:text-base">{mat.title}</h3>
                  {mat.author_name && (
                    <div className="text-xs text-[#a1a1aa]">Autoria: {mat.author_name}</div>
                  )}
                </div>

                {mat.pdf_url && (
                  <a
                    href={mat.pdf_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#8b5cf6]/45 bg-[#8b5cf6]/10 px-3 py-1.5 text-xs font-medium text-[#a78bfa] hover:bg-[#8b5cf6]/20"
                  >
                    Abrir Documento Original (PDF)
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              <p className="mt-2.5 rounded-lg border border-[#27272a] bg-[#0b0b0e] p-3 text-xs leading-relaxed text-[#d4d4d8]">
                <strong className="text-[#fafafa]">Resumo do pedido/proposta: </strong>
                {mat.summary}
              </p>

              <OfficialSourceBadge
                agency="Câmara Municipal de Embu-Guaçu (SAPL)"
                verifyUrl={mat.official_verify_url}
                sha256={mat.payload_sha256 || ""}
                compact
              />
            </article>
          ))}
        </div>
      )}

      {/* Paginação */}
      {pageCount > 1 && (
        <div className="flex items-center justify-between rounded-lg border border-[#27272a] bg-[#131317] px-4 py-2.5 text-xs text-[#a1a1aa]">
          <span className="mono-num">
            Página {currentPage} de {pageCount} ({activeTotal.toLocaleString("pt-BR")} documentos)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={offset <= 0}
              onClick={() => setOffset((o) => Math.max(0, o - limit))}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#27272a] px-2.5 py-1 hover:border-[#3f3f46] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Anterior
            </button>
            <button
              type="button"
              disabled={offset + limit >= activeTotal}
              onClick={() => setOffset((o) => o + limit)}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#27272a] px-2.5 py-1 hover:border-[#3f3f46] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Próxima
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

