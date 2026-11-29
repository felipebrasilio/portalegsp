import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, Building2, History, Landmark, Wallet } from "lucide-react";
import type { CompanyPartnerSummary } from "@/lib/company-qsa";
import { CompanyPartnersBadge } from "@/components/company-partners-badge";
import { OfficialSourceBadge } from "@/components/official-source-badge";
import { ShareExportBar } from "@/components/share-export-bar";
import { formatBRL, formatDateBR, formatDoc } from "@/lib/format";
import { getPoliticianDetail } from "@/lib/queries-eg";
import { getPoliticianElectoralTimeline } from "@/lib/queries-extra";

export const dynamic = "force-dynamic";

export default async function PoliticianDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const personId = Number(id);
  if (!Number.isInteger(personId) || personId <= 0) notFound();

  const detail = getPoliticianDetail(personId);
  if (!detail) notFound();

  const timeline = getPoliticianElectoralTimeline(personId);
  const { candidacy, assets, donations, expenses, partnerLinks, donorSupplierFlags } = detail;
  const totalAssets = assets.reduce((acc, a) => acc + Number(a.value_cents || 0), 0);
  const totalDonations = donations.reduce((acc, d) => acc + Number(d.amount_cents || 0), 0);
  const totalExpenses = expenses.reduce((acc, e) => acc + Number(e.amount_cents || 0), 0);
  const elected = String(candidacy.result || "").toUpperCase().startsWith("ELEITO");

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/politicos"
            className="inline-flex items-center gap-1.5 text-xs text-[#a1a1aa] hover:text-[#fafafa]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar para Prefeitos, Secretários e Vereadores
          </Link>
          <ShareExportBar
            title={`politico-${personId}`}
            shareText={`Relatório público de ${String(candidacy.ballot_name)} (${String(candidacy.office)} · ${String(candidacy.party_abbr)}) em Embu-Guaçu/SP — bens declarados, doações e contratos oficiais.`}
          />
        </div>

        <div className="card-surface mt-3 p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold text-[#fafafa]">
                  {String(candidacy.ballot_name)}
                </h1>
                <span className="mono-num badge-pill">{String(candidacy.party_abbr)}</span>
                <span className={`badge-pill ${elected ? "badge-pill--green" : "badge-pill--gold"}`}>
                  {String(candidacy.result)}
                </span>
              </div>
              <p className="mt-1 text-sm text-[#d4d4d8]">{String(candidacy.full_name)}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#a1a1aa]">
                <span>Cargo mais recente: {String(candidacy.office)}</span>
                <span>·</span>
                <span>Eleição: {String(candidacy.year)} (Embu-Guaçu/SP)</span>
                <span>·</span>
                <span>Profissão declarada: {String(candidacy.occupation || "Não informada")}</span>
              </div>
            </div>
          </div>

          <OfficialSourceBadge
            agency={String(candidacy.source_agency || "Justiça Eleitoral (TSE)")}
            verifyUrl={String(candidacy.official_verify_url || "")}
            sha256={String(candidacy.payload_sha256 || "")}
            collectedAtUtc={candidacy.collected_at_utc ? String(candidacy.collected_at_utc) : null}
            isSeedDemo={Number(candidacy.is_seed_demo ?? 0)}
          />
        </div>
      </div>

      {/* KPIs do Político */}
      <section className="kpi-grid grid-cols-1 sm:grid-cols-3">
        <div className="kpi-cell">
          <div className="flex items-center justify-between text-xs text-[#71717a]">
            <span>Bens Declarados à Justiça Eleitoral</span>
            <Landmark className="h-4 w-4 text-[#a78bfa]" />
          </div>
          <div className="mono-num mt-2 text-2xl font-semibold text-[#fafafa]">
            {formatBRL(totalAssets)}
          </div>
          <div className="mt-1 text-[11px] text-[#a1a1aa]">
            Patrimônio informado pelo próprio candidato ({assets.length} item(ns))
          </div>
        </div>

        <div className="kpi-cell">
          <div className="flex items-center justify-between text-xs text-[#71717a]">
            <span>Dinheiro Recebido para Campanha</span>
            <Wallet className="h-4 w-4 text-[#22c55e]" />
          </div>
          <div className="mono-num mt-2 text-2xl font-semibold text-[#22c55e]">
            {formatBRL(totalDonations)}
          </div>
          <div className="mt-1 text-[11px] text-[#a1a1aa]">
            {donations.length} registro(s) na prestação de contas
          </div>
        </div>

        <div className="kpi-cell">
          <div className="flex items-center justify-between text-xs text-[#71717a]">
            <span>Gastos Declarados na Eleição</span>
            <Building2 className="h-4 w-4 text-[#a1a1aa]" />
          </div>
          <div className="mono-num mt-2 text-2xl font-semibold text-[#fafafa]">
            {formatBRL(totalExpenses)}
          </div>
          <div className="mt-1 text-[11px] text-[#a1a1aa]">
            {expenses.length} pagamento(s) informados
          </div>
        </div>
      </section>

      {/* Histórico de Candidaturas em Embu-Guaçu */}
      {timeline.length > 0 && (
        <section className="card-surface p-5">
          <div className="mb-3 flex items-center gap-2">
            <History className="h-4 w-4 text-[#a78bfa]" />
            <h2 className="text-base font-semibold text-[#fafafa]">
              Trajetória Eleitoral em Embu-Guaçu ({timeline.length} eleição/ões)
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {timeline.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[#27272a] bg-[#0b0b0e] p-3.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="mono-num font-bold text-[#a78bfa]">Eleição {item.year}</span>
                  <span className="badge-pill">{item.party_abbr}</span>
                </div>
                <div className="mt-1.5 font-semibold text-[#fafafa]">{item.office}</div>
                <div className="mt-0.5 text-[#a1a1aa]">Resultado: {item.result}</div>
                {item.official_verify_url && (
                  <div className="mt-2">
                    <OfficialSourceBadge
                      agency="TSE"
                      verifyUrl={item.official_verify_url}
                      sha256={item.payload_sha256 || ""}
                      compact
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Alertas de Cruzamento */}
      {(donorSupplierFlags.length > 0 || partnerLinks.length > 0) && (
        <section className="card-surface p-5">
          <div className="mb-3 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#ef4444]" />
            <h2 className="text-base font-semibold text-[#fafafa]">
              Vínculos com Empresas Contratadas pelo Município
            </h2>
          </div>

          <div className="space-y-3">
            {partnerLinks.map((pl) => (
              <div key={pl.id} className="signal-card signal-card--high p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-[#fafafa]">
                    Candidato aparece como sócio da empresa fornecedora: {pl.legal_name}
                  </span>
                  <span className="mono-num badge-pill badge-pill--red">
                    CNPJ {formatDoc(pl.cnpj)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#d4d4d8]">
                  Função societária: {pl.partner_role} (desde {formatDateBR(pl.partner_since)}). Total
                  recebido: {formatBRL(pl.payments_total_cents)}.
                </p>
                <CompanyPartnersBadge
                  partners={pl.partners}
                  cnpj={pl.cnpj}
                  legalNature={pl.legal_nature}
                  compact
                />
              </div>
            ))}

            {donorSupplierFlags.map((rf, i) => (
              <div key={i} className="signal-card signal-card--high p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-[#fafafa]">
                    Doador {String(rf.donor_name)} é {String(rf.partner_role_in_supplier)} da empresa
                    contratada {String(rf.supplier_name)}
                  </span>
                  <span className="mono-num badge-pill badge-pill--red">
                    Proporção {String(rf.return_multiplier_ratio)}x
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#d4d4d8]">
                  Doou {formatBRL(Number(rf.total_donated_cents))} e a empresa somou{" "}
                  {formatBRL(Number(rf.total_contracted_cents))} em contratos junto a{" "}
                  {String(rf.contracting_agency)} ({String(rf.contracts_summary)}).
                </p>
                <CompanyPartnersBadge
                  partners={rf.partners as CompanyPartnerSummary[] | undefined}
                  cnpj={String(rf.supplier_cnpj)}
                  legalNature={rf.legal_nature as string | null | undefined}
                  compact
                />
                <div className="mt-2">
                  <OfficialSourceBadge
                    agency="TCE-SP / PNCP"
                    verifyUrl={String(rf.contract_verify_url || "")}
                    sha256={String(rf.contract_sha256 || "")}
                    compact
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="signal-note mt-3 text-xs text-[#a1a1aa]">
            <strong className="text-[#fafafa]">Como interpretar com justiça:</strong> Doar para uma
            campanha dentro da lei não proíbe ninguém de disputar licitações depois. O sistema
            apenas destaca a coincidência para que qualquer morador possa verificar se o contrato
            seguiu todas as regras e preços de mercado.
          </div>
        </section>
      )}

      {/* Doações Recebidas */}
      <section className="card-surface p-5">
        <h2 className="mb-3 text-base font-semibold text-[#fafafa]">
          Quem Ajudou a Financiar a Campanha ({donations.length})
        </h2>
        {donations.length === 0 ? (
          <p className="text-xs text-[#71717a]">
            Nenhum lançamento individual de doação carregado na ficha resumida — consulte o portal
            oficial do TSE pelo botão acima para visualizar a prestação integral desta eleição.
          </p>
        ) : (
          <div className="space-y-2.5">
            {donations.map((d) => (
              <div
                key={d.id}
                className="rounded-lg border border-[#27272a] bg-[#0b0b0e] p-3.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-medium text-[#fafafa]">{d.donor_name}</div>
                    <div className="mono-num text-[11px] text-[#71717a]">
                      Documento: {formatDoc(d.donor_cpf_cnpj)} · Data:{" "}
                      {formatDateBR(d.receipt_date)} · {d.species}
                    </div>
                  </div>
                  <div className="mono-num text-sm font-semibold text-[#22c55e]">
                    {formatBRL(d.amount_cents)}
                  </div>
                </div>
                <div className="mt-2">
                  <OfficialSourceBadge
                    agency="TSE"
                    verifyUrl={d.official_verify_url || ""}
                    sha256={d.payload_sha256 || ""}
                    collectedAtUtc={d.collected_at_utc}
                    isSeedDemo={d.is_seed_demo ?? 0}
                    compact
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Despesas de Campanha */}
      <section className="card-surface p-5">
        <h2 className="mb-3 text-base font-semibold text-[#fafafa]">
          Empresas e Gastos Declarados na Campanha ({expenses.length})
        </h2>
        {expenses.length === 0 ? (
          <p className="text-xs text-[#71717a]">
            Nenhum gasto individual detalhado nesta amostra resumida — acesse a fonte oficial do TSE
            acima para conferir a prestação completa.
          </p>
        ) : (
          <div className="space-y-2.5">
            {expenses.map((e) => (
              <div
                key={e.id}
                className="rounded-lg border border-[#27272a] bg-[#0b0b0e] p-3.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-medium text-[#fafafa]">{e.supplier_name}</div>
                    <div className="mono-num text-[11px] text-[#71717a]">
                      CNPJ/CPF: {formatDoc(e.supplier_cpf_cnpj)} · {formatDateBR(e.expense_date)} ·{" "}
                      {e.document_type} {e.document_number}
                    </div>
                    <CompanyPartnersBadge
                      partners={e.partners}
                      cnpj={e.supplier_cpf_cnpj}
                      legalNature={e.legal_nature}
                      compact
                    />
                    <p className="mt-1 text-xs text-[#a1a1aa]">{e.description}</p>
                  </div>
                  <div className="mono-num text-sm font-semibold text-[#fafafa]">
                    {formatBRL(e.amount_cents)}
                  </div>
                </div>
                <div className="mt-2">
                  <OfficialSourceBadge
                    agency="TSE"
                    verifyUrl={e.official_verify_url || ""}
                    sha256={e.payload_sha256 || ""}
                    collectedAtUtc={e.collected_at_utc}
                    isSeedDemo={e.is_seed_demo ?? 0}
                    compact
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
