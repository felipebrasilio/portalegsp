import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Building,
  Filter,
  Landmark,
  ShieldCheck,
  Users,
} from "lucide-react";
import { OfficialSourceBadge } from "@/components/official-source-badge";
import {
  PoliticiansNameFilter,
  type NameOptionGroup,
} from "@/components/politicians-name-filter";
import { formatBRL } from "@/lib/format";
import { getPoliticiansList } from "@/lib/queries-eg";
import { getAdministrationAndCouncil } from "@/lib/queries-extra";
import { foldQueryTerm } from "@/lib/text-search";

export const dynamic = "force-dynamic";

function matchesFilter(needle: string, fields: Array<string | null | undefined>): boolean {
  if (!needle) return true;
  const foldedNeedle = foldQueryTerm(needle);
  return fields.some((f) => (f ? foldQueryTerm(f).includes(foldedNeedle) : false));
}

export default async function PoliticiansPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    nome?: string;
    office?: string;
    result?: string;
    year?: string;
    tab?: string;
  }>;
}) {
  const sp = await searchParams;
  const effectiveNameFilter = (sp.nome ?? sp.q ?? "").trim();
  const office = sp.office ?? "ALL";
  const result = sp.result ?? "ALL";
  const year = sp.year ?? "ALL";
  const activeTab = sp.tab ?? "todos";

  const allCandidates = getPoliticiansList({});
  const rows =
    effectiveNameFilter || office !== "ALL" || result !== "ALL" || year !== "ALL"
      ? getPoliticiansList({ q: effectiveNameFilter, office, result, year })
      : allCandidates;

  const { executives, secretaries, councilMandates, electionYears } =
    getAdministrationAndCouncil();

  const filteredExecutives = executives.filter((ex) =>
    matchesFilter(effectiveNameFilter, [
      ex.person_name,
      ex.role_title,
      ex.party_abbr,
      ex.mandate_period,
      ex.notes,
    ])
  );

  const filteredSecretaries = secretaries.filter((sec) =>
    matchesFilter(effectiveNameFilter, [
      sec.department_name,
      sec.person_name,
      sec.notes,
      sec.status,
    ])
  );

  const filteredCouncilMandates = councilMandates.filter((cm) =>
    matchesFilter(effectiveNameFilter, [
      cm.ballot_name,
      cm.full_name,
      cm.party_abbr,
      cm.legislature_label,
    ])
  );

  // Opções únicas e ordenadas alfabeticamente (pt-BR) para o seletor de nomes nas 4 abas
  const execMap = new Map<string, string>();
  for (const ex of executives) {
    if (!execMap.has(ex.person_name)) {
      execMap.set(
        ex.person_name,
        `${ex.person_name} — ${ex.role_title} (${ex.mandate_period})`
      );
    }
  }
  const execOptions = Array.from(execMap.entries())
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));

  const secOptions = [...secretaries]
    .map((sec) => ({
      value: sec.department_name,
      label: `${sec.department_name} — ${sec.person_name}`,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));

  const councilMap = new Map<string, string>();
  for (const cm of councilMandates) {
    if (!councilMap.has(cm.ballot_name)) {
      const partyPart = cm.party_abbr ? ` (${cm.party_abbr})` : "";
      const fullPart =
        cm.full_name && cm.full_name !== cm.ballot_name ? ` · ${cm.full_name}` : "";
      councilMap.set(cm.ballot_name, `${cm.ballot_name}${partyPart}${fullPart}`);
    }
  }
  const councilOptions = Array.from(councilMap.entries())
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));

  const candidateMap = new Map<string, string>();
  for (const p of allCandidates) {
    if (!candidateMap.has(p.ballot_name)) {
      candidateMap.set(
        p.ballot_name,
        `${p.ballot_name} — ${p.office} (${p.party_abbr})`
      );
    }
  }
  const candidateOptions = Array.from(candidateMap.entries())
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));

  const nameGroups: NameOptionGroup[] = [
    {
      tabId: "prefeitos",
      label: `Prefeitos e Vices (${execOptions.length})`,
      options: execOptions,
    },
    {
      tabId: "secretarias",
      label: `Secretários e 16 Pastas (${secOptions.length})`,
      options: secOptions,
    },
    {
      tabId: "vereadores",
      label: `Vereadores na Câmara (${councilOptions.length})`,
      options: councilOptions,
    },
    {
      tabId: "candidaturas",
      label: `Candidatos TSE (${candidateOptions.length})`,
      options: candidateOptions,
    },
  ];

  const tabs = [
    { id: "todos", label: "Visão Completa" },
    { id: "prefeitos", label: `Prefeitos e Vices (${executives.length})` },
    { id: "secretarias", label: `Secretários e 16 Pastas (${secretaries.length})` },
    { id: "vereadores", label: `Vereadores na Câmara (${councilMandates.length})` },
    { id: "candidaturas", label: `Candidatos TSE (${allCandidates.length})` },
  ];

  const showExecs = activeTab === "todos" || activeTab === "prefeitos";
  const showSecretaries = activeTab === "todos" || activeTab === "secretarias";
  const showCouncil = activeTab === "todos" || activeTab === "vereadores";
  const showCandidates = activeTab === "todos" || activeTab === "candidaturas";

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge-pill badge-pill--accent">Embu-Guaçu/SP · Últimos 8+ Anos</span>
          <span className="badge-pill badge-pill--green">
            Prefeitos · Secretarias · Vereadores · Candidatos
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#fafafa]">
          Quem Manda e Quem Disputou Votos em Embu-Guaçu
        </h1>
        <p className="mt-1 text-sm text-[#a1a1aa]">
          Linha do tempo completa com os prefeitos e vices desde 2017, os responsáveis pelas 16
          secretarias da Prefeitura, os vereadores eleitos na Câmara e todos os candidatos das
          eleições municipais.
        </p>
      </div>

      {/* Explicação em linguagem popular */}
      <section className="rounded-xl border border-[#27272a] bg-[#0b0b0e] p-4">
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[#a78bfa]">
          <BookOpen className="h-4 w-4" />
          Entenda o papel de cada autoridade antes de pesquisar
        </div>
        <div className="grid grid-cols-1 gap-3 text-xs leading-relaxed text-[#a1a1aa] sm:grid-cols-3">
          <div>
            <strong className="text-[#fafafa]">Prefeito e Vice:</strong> administram o orçamento da
            cidade, assinam contratos de asfalto, transporte, limpeza, creches e escolhem os
            secretários.
          </div>
          <div>
            <strong className="text-[#fafafa]">Secretários Municipais:</strong> chefiam cada área no
            dia a dia (Saúde, Educação, Obras, Segurança). São nomeados pelo prefeito, sem eleição.
          </div>
          <div>
            <strong className="text-[#fafafa]">Vereadores:</strong> trabalham na Câmara Municipal
            para criar e votar leis da cidade e têm a obrigação de fiscalizar as contas do prefeito.
          </div>
        </div>
      </section>

      {/* Abas de Navegação Rápida */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const isActive = activeTab === t.id;
          return (
            <Link
              key={t.id}
              href={`/politicos?tab=${t.id}`}
              className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
                isActive
                  ? "border-[#8b5cf6] bg-[#8b5cf6]/15 text-[#fafafa]"
                  : "border-[#27272a] bg-[#131317] text-[#a1a1aa] hover:border-[#3f3f46] hover:text-[#fafafa]"
              }`}
            >
              {t.label}
            </Link>
          );
        })}
      </div>

      {/* Filtro Global e Seletor de Nomes (A–Z) para as 4 Abas */}
      <PoliticiansNameFilter
        key={`${activeTab}-${effectiveNameFilter}`}
        activeTab={activeTab}
        selectedName={effectiveNameFilter}
        groups={nameGroups}
        extraParams={{ office, result, year }}
      />

      {/* 1. PREFEITOS E VICE-PREFEITOS (ÚLTIMOS 8+ ANOS) */}
      {showExecs && (
        <section className="card-surface p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#fafafa]">
                Prefeitos e Vice-Prefeitos (Mandatos 2017–2028)
              </h2>
              <p className="text-xs text-[#a1a1aa]">
                Histórico de quem ocupou o comando do Poder Executivo municipal e trocas no cargo.
              </p>
            </div>
            <span className="badge-pill badge-pill--accent">
              {filteredExecutives.length} de {executives.length} registros
            </span>
          </div>

          {filteredExecutives.length === 0 ? (
            <div className="rounded-xl border border-[#27272a] bg-[#0b0b0e] p-6 text-center text-xs text-[#a1a1aa]">
              Nenhum prefeito ou vice encontrado para &ldquo;{effectiveNameFilter}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {filteredExecutives.map((ex) => {
                const isInOffice =
                  ex.status.toLowerCase().includes("exercício") ||
                  ex.status.toLowerCase().includes("assumiu");
                const isSuspended = ex.status.toLowerCase().includes("afastado");
                return (
                  <article
                    key={ex.id}
                    className="rounded-xl border border-[#27272a] bg-[#0b0b0e] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="mono-num badge-pill">{ex.mandate_period}</span>
                      <span
                        className={`badge-pill ${
                          isSuspended
                            ? "badge-pill--red"
                            : isInOffice
                            ? "badge-pill--green"
                            : ""
                        }`}
                      >
                        {ex.status}
                      </span>
                    </div>
                    <div className="mt-2 text-xs font-medium text-[#a78bfa]">{ex.role_title}</div>
                    <h3 className="mt-0.5 text-sm font-semibold text-[#fafafa]">
                      {ex.person_name}
                    </h3>
                    {ex.party_abbr && (
                      <div className="mt-1 text-[11px] text-[#a1a1aa]">
                        Partido: {ex.party_abbr}
                      </div>
                    )}
                    {ex.notes && (
                      <p className="mt-2 text-xs leading-relaxed text-[#a1a1aa]">{ex.notes}</p>
                    )}
                    <div className="mt-3">
                      <OfficialSourceBadge
                        agency="Prefeitura / TSE"
                        verifyUrl={ex.official_verify_url}
                        sha256={ex.payload_sha256 || ""}
                        compact
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 2. SECRETARIADO E 16 PASTAS MUNICIPAIS */}
      {showSecretaries && (
        <section className="card-surface p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#fafafa]">
                Secretarias Municipais e Comando das Pastas
              </h2>
              <p className="text-xs text-[#a1a1aa]">
                Cada secretaria abaixo gerencia verbas e serviços essenciais da cidade (acesse o
                portal oficial de cada pasta para conferir portarias e nomeações atuais).
              </p>
            </div>
            <span className="badge-pill">
              {filteredSecretaries.length} de {secretaries.length} pastas oficiais
            </span>
          </div>

          {filteredSecretaries.length === 0 ? (
            <div className="rounded-xl border border-[#27272a] bg-[#0b0b0e] p-6 text-center text-xs text-[#a1a1aa]">
              Nenhuma secretaria ou titular encontrado para &ldquo;{effectiveNameFilter}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredSecretaries.map((sec) => (
                <article
                  key={sec.id}
                  className="flex flex-col justify-between rounded-xl border border-[#27272a] bg-[#0b0b0e] p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#a78bfa]">
                        <Building className="h-3.5 w-3.5" />
                        {sec.department_name}
                      </span>
                      <span className="badge-pill badge-pill--green">{sec.status}</span>
                    </div>
                    <div className="mt-1.5 text-sm font-semibold text-[#fafafa]">
                      {sec.person_name}
                    </div>
                    {sec.notes && (
                      <p className="mt-1 text-xs leading-relaxed text-[#a1a1aa]">{sec.notes}</p>
                    )}
                  </div>

                  <div className="mt-3">
                    <OfficialSourceBadge
                      agency="Portal Prefeitura EG"
                      verifyUrl={sec.official_verify_url}
                      sha256={sec.payload_sha256 || ""}
                      compact
                    />
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 3. VEREADORES NA CÂMARA MUNICIPAL (SAPL) */}
      {showCouncil && (
        <section className="card-surface p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#fafafa]">
                Vereadores com Mandato na Câmara Municipal
              </h2>
              <p className="text-xs text-[#a1a1aa]">
                Lista oficial de parlamentares por legislatura (incluindo atuais e legislaturas
                anteriores).
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="badge-pill">
                {filteredCouncilMandates.length} de {councilMandates.length} mandatos
              </span>
              <Link
                href="/camara"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#a78bfa] hover:underline"
              >
                <Landmark className="h-3.5 w-3.5" />
                Ver leis e projetos aprovados
              </Link>
            </div>
          </div>

          {filteredCouncilMandates.length === 0 ? (
            <div className="rounded-xl border border-[#27272a] bg-[#0b0b0e] p-6 text-center text-xs text-[#a1a1aa]">
              Nenhum vereador encontrado para &ldquo;{effectiveNameFilter}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredCouncilMandates
                .slice(0, activeTab === "vereadores" || effectiveNameFilter ? 120 : 12)
                .map((cm) => (
                  <article
                    key={cm.id}
                    className="rounded-xl border border-[#27272a] bg-[#0b0b0e] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="mono-num badge-pill badge-pill--accent">
                        {cm.legislature_label}
                      </span>
                      <span className="badge-pill">
                        {cm.is_titular ? "Titular" : "Suplente / Histórico"}
                      </span>
                    </div>
                    <div className="mt-2 text-sm font-semibold text-[#fafafa]">
                      {cm.ballot_name}
                    </div>
                    <div className="text-xs text-[#a1a1aa]">{cm.full_name}</div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-[#71717a]">
                      <span>Partido: {cm.party_abbr || "Não informado"}</span>
                      <span>·</span>
                      <span>
                        {cm.total_mandates} mandato{cm.total_mandates > 1 ? "s" : ""}
                      </span>
                    </div>
                    <div className="mt-2.5">
                      <OfficialSourceBadge
                        agency="Câmara SAPL"
                        verifyUrl={cm.official_verify_url}
                        sha256={cm.payload_sha256 || ""}
                        compact
                      />
                    </div>
                  </article>
                ))}
            </div>
          )}

          {activeTab !== "vereadores" && !effectiveNameFilter && filteredCouncilMandates.length > 12 && (
            <div className="mt-4 flex justify-center">
              <Link
                href="/politicos?tab=vereadores"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#3f3f46] bg-[#18181b] px-4 py-2 text-xs font-medium text-[#fafafa] hover:border-[#8b5cf6]"
              >
                Ver todos os {councilMandates.length} mandatos de vereadores
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </section>
      )}

      {/* 4. CANDIDATURAS E PRESTAÇÃO DE CONTAS ELEITORAIS (2016, 2020 E 2024) */}
      {showCandidates && (
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-[#fafafa]">
              Candidatos a Prefeito, Vice e Vereador (Eleições 2016, 2020 e 2024)
            </h2>
            <p className="text-xs text-[#a1a1aa]">
              Consulte bens declarados à Justiça Eleitoral, receitas de campanha e verifique a
              ficha oficial no portal do TSE.
            </p>
          </div>

          <form
            method="GET"
            className="card-surface grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            <input type="hidden" name="tab" value="candidaturas" />
            <div>
              <label className="mb-1 block text-[11px] text-[#71717a]" htmlFor="q">
                Buscar por nome ou partido
              </label>
              <input
                id="q"
                name="q"
                defaultValue={effectiveNameFilter}
                placeholder="Ex: Neres, Neguinho, MDB..."
                className="w-full rounded-lg border border-[#27272a] bg-[#0b0b0e] px-3 py-2 text-xs text-[#fafafa] placeholder:text-[#71717a] focus:border-[#8b5cf6] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#71717a]" htmlFor="year">
                Ano da Eleição
              </label>
              <select
                id="year"
                name="year"
                defaultValue={year}
                className="w-full rounded-lg border border-[#27272a] bg-[#0b0b0e] px-3 py-2 text-xs text-[#fafafa] focus:border-[#8b5cf6] focus:outline-none"
              >
                <option value="ALL">Todas (2016–2024)</option>
                {electionYears.map((yr) => (
                  <option key={yr} value={String(yr)}>
                    Eleição {yr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#71717a]" htmlFor="office">
                Cargo Disputado
              </label>
              <select
                id="office"
                name="office"
                defaultValue={office}
                className="w-full rounded-lg border border-[#27272a] bg-[#0b0b0e] px-3 py-2 text-xs text-[#fafafa] focus:border-[#8b5cf6] focus:outline-none"
              >
                <option value="ALL">Todos os cargos</option>
                <option value="PREFEITO">Prefeito</option>
                <option value="VICE-PREFEITO">Vice-Prefeito</option>
                <option value="VEREADOR">Vereador</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#71717a]" htmlFor="result">
                Resultado nas Urnas
              </label>
              <select
                id="result"
                name="result"
                defaultValue={result}
                className="w-full rounded-lg border border-[#27272a] bg-[#0b0b0e] px-3 py-2 text-xs text-[#fafafa] focus:border-[#8b5cf6] focus:outline-none"
              >
                <option value="ALL">Todos os resultados</option>
                <option value="ELEITO">Eleitos</option>
                <option value="NAO_ELEITO">Suplentes / Não Eleitos</option>
              </select>
            </div>

            <div className="flex items-end gap-2">
              <button
                type="submit"
                className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#8b5cf6] px-4 py-2 text-xs font-medium text-white hover:bg-[#7c3aed]"
              >
                <Filter className="h-3.5 w-3.5" />
                Filtrar
              </button>
              <Link
                href="/politicos?tab=candidaturas"
                className="inline-flex items-center justify-center rounded-lg border border-[#27272a] bg-[#0b0b0e] px-3 py-2 text-xs text-[#a1a1aa] hover:text-[#fafafa]"
              >
                Limpar
              </Link>
            </div>
          </form>

          {rows.length === 0 ? (
            <div className="card-surface p-8 text-center text-sm text-[#a1a1aa]">
              Nenhuma candidatura encontrada para os filtros selecionados em Embu-Guaçu.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {rows.slice(0, activeTab === "candidaturas" ? 120 : 24).map((p) => {
                const elected = p.result.toUpperCase().startsWith("ELEITO");
                return (
                  <article
                    key={`${p.person_id}-${p.tse_candidacy_id}-${p.year}`}
                    className="card-surface flex flex-col justify-between p-5 transition-colors hover:border-[#3f3f46]"
                  >
                    <div>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#27272a] bg-[#0b0b0e] text-[#a78bfa]">
                            <Users className="h-5 w-5" />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-semibold text-[#fafafa]">
                                {p.ballot_name}
                              </h3>
                              <span className="mono-num badge-pill">{p.party_abbr}</span>
                              <span
                                className={`badge-pill ${
                                  elected ? "badge-pill--green" : "badge-pill--gold"
                                }`}
                              >
                                {p.result}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs text-[#a1a1aa]">{p.full_name}</div>
                            <div className="mono-num mt-1 text-[11px] text-[#71717a]">
                              {p.office} · Número {p.candidate_number || "—"} · Eleição {p.year}
                            </div>
                          </div>
                        </div>

                        {p.supplier_partner_alerts > 0 ? (
                          <span className="badge-pill badge-pill--red">
                            <AlertTriangle className="h-3 w-3" />
                            Sócio Fornecedor ({p.supplier_partner_alerts})
                          </span>
                        ) : (
                          <span className="badge-pill badge-pill--green">
                            <ShieldCheck className="h-3 w-3" />
                            TSE Oficial
                          </span>
                        )}
                      </div>

                      <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-[#27272a] bg-[#0b0b0e] p-3">
                        <div>
                          <div className="text-[11px] text-[#71717a]">Bens Declarados</div>
                          <div className="mono-num mt-0.5 text-xs font-semibold text-[#fafafa]">
                            {formatBRL(p.total_assets_cents)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-[#71717a]">
                            Doações ({p.donations_count})
                          </div>
                          <div className="mono-num mt-0.5 text-xs font-semibold text-[#22c55e]">
                            {formatBRL(p.total_donations_cents)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-[#71717a]">
                            Despesas ({p.expenses_count})
                          </div>
                          <div className="mono-num mt-0.5 text-xs font-semibold text-[#fafafa]">
                            {formatBRL(p.total_expenses_cents)}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2.5">
                      <OfficialSourceBadge
                        agency={p.source_agency || "TSE"}
                        verifyUrl={p.official_verify_url}
                        sha256={p.payload_sha256}
                        collectedAtUtc={p.collected_at_utc}
                        isSeedDemo={p.is_seed_demo}
                      />

                      <div className="flex justify-end">
                        <Link
                          href={`/politicos/${p.person_id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#3f3f46] bg-[#18181b] px-3 py-1.5 text-xs font-medium text-[#fafafa] transition-colors hover:border-[#8b5cf6] hover:text-[#a78bfa]"
                        >
                          Abrir Relatório Completo
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {activeTab !== "candidaturas" && rows.length > 24 && (
            <div className="flex justify-center pt-2">
              <Link
                href="/politicos?tab=candidaturas"
                className="inline-flex items-center gap-2 rounded-lg bg-[#8b5cf6] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#7c3aed]"
              >
                Explorar todas as {rows.length} candidaturas (2016, 2020 e 2024)
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
