import {
  AlertTriangle,
  BookOpen,
  Building2,
  Link2,
  Scale,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import type { CompanyPartnerSummary } from "@/lib/company-qsa";
import { CompanyPartnersBadge } from "@/components/company-partners-badge";
import { OfficialSourceBadge } from "@/components/official-source-badge";
import { ShareExportBar } from "@/components/share-export-bar";
import { formatBRL, formatDateBR, formatDoc } from "@/lib/format";
import { getRedFlagsReport } from "@/lib/queries-eg";

export const dynamic = "force-dynamic";

export default function RedFlagsPage() {
  const { rf1, rf2, rf3, rf4, csp } = getRedFlagsReport();

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge-pill badge-pill--red">Cruzamentos Automáticos · Embu-Guaçu/SP</span>
          <span className="badge-pill badge-pill--accent">Linguagem Aberta ao Cidadão</span>
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#fafafa]">
          Alertas de Controle Social (Sinais que Merecem Atenção)
        </h1>
        <p className="mt-1 text-sm text-[#a1a1aa]">
          Em vez de esconder números em planilhas difíceis, cruzamos doações eleitorais, sócios de
          empresas na Receita Federal, listas de empresas punidas e contratos assinados na cidade.
        </p>
        <div className="mt-3">
          <ShareExportBar
            title="alertas-embu-guacu"
            shareText={`Alertas de Controle Social de Embu-Guaçu/SP: ${rf1.length + rf2.length + rf3.length + rf4.length} cruzamentos automáticos entre doações, sócios, contratos e sanções com selos SHA-256.`}
            csvFilename="alertas-controle-social-embu-guacu.csv"
            csvHeaders={["Alerta", "Empresa_ou_Pessoa", "CNPJ", "Orgao_ou_Tipo", "Valor_BRL"]}
            csvRows={[
              ...rf1.map((r) => ["RF01_DOADOR_FORNECEDOR", String(r.supplier_name), String(r.supplier_cnpj), String(r.contracting_agency), (Number(r.total_contracted_cents || 0) / 100).toFixed(2)]),
              ...rf2.map((r) => ["RF02_SANCIONADO", String(r.supplier_name), String(r.supplier_cnpj), String(r.sanction_registry), (Number(r.contract_amount_cents || 0) / 100).toFixed(2)]),
              ...rf3.map((r) => ["RF03_CONCENTRACAO_ADITIVO", String(r.supplier_name), String(r.supplier_cnpj), String(r.concentration_alert_type), (Number(r.sum_current_cents || 0) / 100).toFixed(2)]),
              ...rf4.map((r) => ["RF04_SOCIO_COMUM", String(r.shared_partner_name), `${String(r.company_a_cnpj)} / ${String(r.company_b_cnpj)}`, `${String(r.company_a_name)} + ${String(r.company_b_name)}`, ((Number(r.company_a_contracts_cents || 0) + Number(r.company_b_contracts_cents || 0)) / 100).toFixed(2)]),
            ]}
          />
        </div>

        <div className="signal-note mt-3 text-xs leading-relaxed text-[#d4d4d8]">
          <strong className="text-[#fafafa]">Leia antes de julgar — Indício não é condenação:</strong>{" "}
          um alerta vermelho funciona como uma lupa jornalística: ele apenas mostra coincidências
          matemáticas nos papéis oficiais que precisam de um olhar mais atento do cidadão ou de
          órgãos de fiscalização. Uma empresa citada pode ter vencido a licitação normalmente dentro
          da lei.
        </div>
      </div>

      {/* RED FLAG 01 */}
      <section className="card-surface p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#ef4444]" />
            <h2 className="text-base font-semibold text-[#fafafa]">
              Alerta 1 · Doadores de Campanha Ligados a Empresas Contratadas ({rf1.length})
            </h2>
          </div>
          <span className="badge-pill badge-pill--red">Alta Atenção</span>
        </div>

        <div className="mb-4 rounded-xl border border-[#27272a] bg-[#0b0b0e] p-3.5 text-xs leading-relaxed text-[#a1a1aa]">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#fafafa]">
            <BookOpen className="h-3.5 w-3.5 text-[#a78bfa]" />
            O que esta busca procura e por que acendeu alerta?
          </div>
          <p>
            Procuramos pessoas que doaram dinheiro oficial para candidatos em Embu-Guaçu e conferimos se
            elas aparecem na Receita Federal como donas ou sócias de empresas que depois assinaram
            contratos com a cidade. <strong className="text-[#d4d4d8]">Por que importa:</strong> para
            evitar favorecimento ou retribuição por favor eleitoral com dinheiro dos impostos.
          </p>
        </div>

        <div className="space-y-3">
          {rf1.map((row, idx) => (
            <div key={idx} className="signal-card signal-card--high p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge-pill badge-pill--red">{String(row.match_type)}</span>
                    <span className="mono-num text-xs text-[#a1a1aa]">
                      Eleição {String(row.election_year)} · {String(row.candidate_ballot_name)} (
                      {String(row.candidate_office)} / {String(row.candidate_party)})
                    </span>
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-[#fafafa]">
                    Doador: {String(row.donor_name)} ({formatDoc(String(row.donor_document))}) →{" "}
                    {String(row.partner_role_in_supplier)} de {String(row.supplier_name)}
                  </div>
                  <div className="mono-num mt-1 text-xs text-[#a1a1aa]">
                    CNPJ: {formatDoc(String(row.supplier_cnpj))} · Órgão:{" "}
                    {String(row.contracting_agency)} · Contratos: {String(row.contracts_summary)}
                  </div>
                  <CompanyPartnersBadge
                    partners={row.partners as CompanyPartnerSummary[] | undefined}
                    cnpj={String(row.supplier_cnpj)}
                    legalNature={row.legal_nature as string | null | undefined}
                    compact
                  />
                  <p className="mt-2 text-xs text-[#d4d4d8]">
                    <strong className="text-[#fafafa]">Por que acendeu o alerta:</strong> o mesmo
                    financiador eleitoral integra a sociedade da fornecedora contratada pelo município,
                    com retorno contratual de{" "}
                    <strong className="text-[#ef4444]">
                      {String(row.return_multiplier_ratio)}x
                    </strong>{" "}
                    o valor doado.
                  </p>
                </div>

                <div className="text-right">
                  <div className="mono-num text-sm font-semibold text-[#ef4444]">
                    Contrato: {formatBRL(Number(row.total_contracted_cents))}
                  </div>
                  <div className="mono-num text-xs text-[#22c55e]">
                    Doação: {formatBRL(Number(row.total_donated_cents))}
                  </div>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
                <OfficialSourceBadge
                  agency="TSE (Doação)"
                  verifyUrl="https://divulgacandcontas.tse.jus.br/"
                  sha256={String(row.donation_sha256 || "")}
                  compact
                />
                <OfficialSourceBadge
                  agency="TCE-SP / PNCP (Contrato)"
                  verifyUrl={String(row.contract_verify_url || "")}
                  sha256={String(row.contract_sha256 || "")}
                  compact
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* RED FLAG 02 */}
      <section className="card-surface p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#ef4444]" />
            <h2 className="text-base font-semibold text-[#fafafa]">
              Alerta 2 · Fornecedores na Lista de Empresas Punidas do Governo ({rf2.length})
            </h2>
          </div>
          <span className="badge-pill badge-pill--red">Sanção Registrada</span>
        </div>

        <div className="mb-4 rounded-xl border border-[#27272a] bg-[#0b0b0e] p-3.5 text-xs leading-relaxed text-[#a1a1aa]">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#fafafa]">
            <BookOpen className="h-3.5 w-3.5 text-[#a78bfa]" />
            O que esta busca procura e por que acendeu alerta?
          </div>
          <p>
            Cruzamos todos os CNPJs contratados na cidade contra os cadastros federais de empresas
            punidas ou proibidas de licitar (CEIS e CNEP). <strong className="text-[#d4d4d8]">Por que importa:</strong>{" "}
            se uma firma está impedida de firmar novos contratos com o poder público por punição
            anterior, o cidadão precisa saber se ela assinou ou renovou contrato durante o castigo.
          </p>
        </div>

        <div className="space-y-3">
          {rf2.map((row, idx) => (
            <div key={idx} className="signal-card signal-card--high p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge-pill badge-pill--red">
                      {String(row.risk_classification)}
                    </span>
                    <span className="mono-num badge-pill">
                      {String(row.sanction_registry)} · {String(row.sanction_code)}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-semibold text-[#fafafa]">
                    {String(row.supplier_name)} (CNPJ {formatDoc(String(row.supplier_cnpj))})
                  </h3>
                  <CompanyPartnersBadge
                    partners={row.partners as CompanyPartnerSummary[] | undefined}
                    cnpj={String(row.supplier_cnpj)}
                    legalNature={row.legal_nature as string | null | undefined}
                    compact
                  />
                  <p className="mt-1 text-xs leading-relaxed text-[#d4d4d8]">
                    <strong>Por que deu alerta:</strong> o contrato {String(row.contract_number)} (
                    {String(row.bidding_modality)}) foi assinado em{" "}
                    {formatDateBR(String(row.signature_date))} com {String(row.municipal_agency)}{" "}
                    enquanto constava sanção válida entre{" "}
                    {formatDateBR(String(row.sanction_start_date))} e{" "}
                    {formatDateBR(String(row.sanction_end_date))}. Motivo oficial:{" "}
                    {String(row.sanction_category)}.
                  </p>
                </div>
                <div className="mono-num text-base font-semibold text-[#ef4444]">
                  {formatBRL(Number(row.contract_amount_cents))}
                </div>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
                <OfficialSourceBadge
                  agency="Portal da Transparência (CGU)"
                  verifyUrl={`https://portaldatransparencia.gov.br/sancoes/consulta?cpfCnpj=${String(
                    row.supplier_cnpj
                  )}`}
                  sha256={String(row.sanction_sha256 || "")}
                  compact
                />
                <OfficialSourceBadge
                  agency="TCE-SP / PNCP"
                  verifyUrl={String(row.official_verify_url || "")}
                  sha256={String(row.contract_sha256 || "")}
                  compact
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* RED FLAG 03 */}
      <section className="card-surface p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#eab308]" />
            <h2 className="text-base font-semibold text-[#fafafa]">
              Alerta 3 · Acréscimos Acima de 25%, Concentração ou Empresa Recém-Criada ({rf3.length})
            </h2>
          </div>
          <span className="badge-pill badge-pill--gold">Atenção nos Contratos</span>
        </div>

        <div className="mb-4 rounded-xl border border-[#27272a] bg-[#0b0b0e] p-3.5 text-xs leading-relaxed text-[#a1a1aa]">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#fafafa]">
            <BookOpen className="h-3.5 w-3.5 text-[#a78bfa]" />
            O que esta busca procura e por que acendeu alerta?
          </div>
          <p>
            Calculamos automaticamente quanto cada empresa concentra do total gasto pelo órgão, se o
            contrato engordou 25% ou mais depois de assinado (via aditivos) ou se a firma foi aberta
            muito perto de ganhar o primeiro contrato público.{" "}
            <strong className="text-[#d4d4d8]">Por que importa:</strong> aditivos excessivos e
            empresas recém-nascidas levando valores altos pedem verificação extra sobre a entrega
            real do serviço.
          </p>
        </div>

        <div className="space-y-3">
          {rf3.map((row, idx) => {
            const alertType = String(row.concentration_alert_type || "");
            const reasonText =
              alertType === "ALERTA_ADITIVOS_ACIMA_DE_25_PCT"
                ? `O contrato cresceu ${String(row.additives_growth_pct ?? 0)}% acima do valor inicial assinado.`
                : alertType === "ALERTA_EMPRESA_RECEM_ABERTA"
                ? `A empresa recebeu seu primeiro contrato apenas ${String(
                    row.days_from_opening_to_first_contract ?? "?"
                  )} dias após abrir o CNPJ.`
                : `Esta fornecedora concentra ${String(
                    row.agency_concentration_pct ?? 0
                  )}% do volume analisado neste órgão.`;

            return (
              <div key={idx} className="signal-card signal-card--medium p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="badge-pill badge-pill--gold">{alertType}</span>
                      <span className="mono-num text-xs text-[#a1a1aa]">
                        {String(row.agency_name)}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-[#fafafa]">
                      {String(row.supplier_name)} (CNPJ {formatDoc(String(row.supplier_cnpj))})
                    </h3>
                    <CompanyPartnersBadge
                      partners={row.partners as CompanyPartnerSummary[] | undefined}
                      cnpj={String(row.supplier_cnpj)}
                      legalNature={row.legal_nature as string | null | undefined}
                      compact
                    />
                    <div className="mono-num mt-1 text-xs text-[#a1a1aa]">
                      Contratos: {String(row.total_contracts)} · Acréscimo (aditivos):{" "}
                      {String(row.additives_growth_pct ?? 0)}% · Participação no órgão:{" "}
                      {String(row.agency_concentration_pct ?? 0)}%
                      {row.company_opened_at
                        ? ` · Abertura do CNPJ: ${formatDateBR(String(row.company_opened_at))}`
                        : ""}
                    </div>
                    <p className="mt-1.5 text-xs text-[#d4d4d8]">
                      <strong className="text-[#fafafa]">Por que acendeu o alerta:</strong>{" "}
                      {reasonText}
                    </p>
                  </div>
                  <div className="mono-num text-sm font-semibold text-[#fafafa]">
                    {formatBRL(Number(row.sum_current_cents))}
                  </div>
                </div>

                <div className="mt-2.5">
                  <OfficialSourceBadge
                    agency="PNCP / TCE-SP"
                    verifyUrl={String(row.verify_url || "")}
                    sha256={String(row.sample_sha256 || "")}
                    compact
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* RED FLAG 04 + Candidato Sócio */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="card-surface p-5">
          <div className="mb-3 flex items-center gap-2">
            <Link2 className="h-4 w-4 text-[#ef4444]" />
            <h2 className="text-base font-semibold text-[#fafafa]">
              Alerta 4 · Mesmos Sócios em Empresas Diferentes ({rf4.length})
            </h2>
          </div>
          <p className="mb-3 text-xs leading-relaxed text-[#a1a1aa]">
            <strong className="text-[#fafafa]">Por que acendeu alerta:</strong> quando duas firmas
            distintas contratadas pela cidade têm exatamente o mesmo dono ou administrador na Receita
            Federal, é fundamental conferir se houve competição real entre concorrentes diferentes.
          </p>
          <div className="space-y-3">
            {rf4.map((row, idx) => (
              <div key={idx} className="signal-card signal-card--high p-3.5 text-xs">
                <div className="font-semibold text-[#fafafa]">
                  Sócio em comum: {String(row.shared_partner_name)} (
                  {String(row.shared_partner_doc)})
                </div>
                <ul className="mt-2 space-y-2 text-[#d4d4d8]">
                  <li>
                    <div>
                      1. <strong>{String(row.company_a_name)}</strong> (
                      {formatDoc(String(row.company_a_cnpj))}) · {String(row.role_in_company_a)} ·{" "}
                      <span className="mono-num text-[#fafafa]">
                        {formatBRL(Number(row.company_a_contracts_cents))}
                      </span>
                    </div>
                    <CompanyPartnersBadge
                      partners={row.company_a_partners as CompanyPartnerSummary[] | undefined}
                      cnpj={String(row.company_a_cnpj)}
                      legalNature={row.company_a_legal_nature as string | null | undefined}
                      compact
                    />
                  </li>
                  <li>
                    <div>
                      2. <strong>{String(row.company_b_name)}</strong> (
                      {formatDoc(String(row.company_b_cnpj))}) · {String(row.role_in_company_b)} ·{" "}
                      <span className="mono-num text-[#fafafa]">
                        {formatBRL(Number(row.company_b_contracts_cents))}
                      </span>
                    </div>
                    <CompanyPartnersBadge
                      partners={row.company_b_partners as CompanyPartnerSummary[] | undefined}
                      cnpj={String(row.company_b_cnpj)}
                      legalNature={row.company_b_legal_nature as string | null | undefined}
                      compact
                    />
                  </li>
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className="card-surface p-5">
          <div className="mb-3 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#a78bfa]" />
            <h2 className="text-base font-semibold text-[#fafafa]">
              Alerta 5 · Candidato Sócio de Empresa Fornecedora ({csp.length})
            </h2>
          </div>
          <p className="mb-3 text-xs leading-relaxed text-[#a1a1aa]">
            <strong className="text-[#fafafa]">Por que acendeu alerta:</strong> identifica quando um
            candidato registrado na Justiça Eleitoral figura como sócio de empresa fornecedora em
            registros eleitorais ou contratos locais.
          </p>
          <div className="space-y-3">
            {csp.map((row, idx) => (
              <div key={idx} className="signal-card signal-card--low p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#fafafa]">
                    {String(row.ballot_name)} ({String(row.office)} · {String(row.party_abbr)})
                  </span>
                  <span className="mono-num text-[#fafafa]">
                    {formatBRL(Number(row.payments_total_cents))}
                  </span>
                </div>
                <p className="mt-1 text-[#d4d4d8]">
                  {String(row.partner_role)} da empresa{" "}
                  <strong>{String(row.company_name)}</strong> ({formatDoc(String(row.cnpj))}), com{" "}
                  {String(row.payments_count)} registro(s) associado(s).
                </p>
                <CompanyPartnersBadge
                  partners={row.partners as CompanyPartnerSummary[] | undefined}
                  cnpj={String(row.cnpj)}
                  legalNature={row.legal_nature as string | null | undefined}
                  compact
                />
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-1.5 text-[11px] text-[#71717a]">
            <Scale className="h-3.5 w-3.5" />
            Cruzamento objetivo entre dados da Justiça Eleitoral e da Receita Federal.
          </div>
        </section>
      </div>
    </div>
  );
}
