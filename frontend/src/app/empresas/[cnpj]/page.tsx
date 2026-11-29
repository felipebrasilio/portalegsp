import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  FileText,
  Network,
  ShieldAlert,
  TrendingUp,
  Users,
} from "lucide-react";
import { OfficialSourceBadge } from "@/components/official-source-badge";
import { ShareExportBar } from "@/components/share-export-bar";
import { getCompanyFullReport } from "@/lib/company-report";
import { formatBRL, formatCompactBRL, formatDateBR, formatDoc } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ cnpj: string }>;
}): Promise<Metadata> {
  const { cnpj } = await params;
  const report = getCompanyFullReport(cnpj);
  if (!report) {
    return { title: "Empresa não localizada — Transparência Embu-Guaçu/SP" };
  }
  const title = `${report.legal_name} (CNPJ ${formatDoc(report.cnpj)}) — Transparência Embu-Guaçu/SP`;
  const description = `Raio-X público: ${report.partners.length} sócio(s), ${report.contracts.length} contrato(s) (${formatCompactBRL(report.totalContractsCents)}) e ${report.totalExpensesCount} pagamentos TCE-SP (${formatCompactBRL(report.totalExpensesCents)}).`;
  return {
    title,
    description,
    openGraph: { title, description, type: "article" },
  };
}

export default async function EmpresaDetailPage({
  params,
}: {
  params: Promise<{ cnpj: string }>;
}) {
  const { cnpj } = await params;
  const report = getCompanyFullReport(cnpj);
  if (!report) notFound();

  const maxMonthlyCents = Math.max(
    ...report.monthlyExpenses.map((m) => m.total_cents),
    1
  );

  const csvRows = [
    ...report.contracts.map((c) => [
      "CONTRATO",
      c.year,
      c.contract_number,
      c.agency_name,
      c.bidding_modality,
      (c.current_amount_cents / 100).toFixed(2),
      c.object_description,
      c.payload_sha256,
    ]),
    ...report.recentExpenses.map((e) => [
      "DESPESA_TCESP",
      `${String(e.month).padStart(2, "0")}/${e.year}`,
      e.commitment_number,
      e.agency_name,
      e.event_type,
      (e.amount_cents / 100).toFixed(2),
      e.expense_date_iso || "",
      e.payload_sha256,
    ]),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/despesas-contratos"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94a3b8] hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar para Gastos e Contratos
        </Link>

        <ShareExportBar
          title={`empresa-${report.cnpj}`}
          shareText={`Raio-X da empresa ${report.legal_name} (CNPJ ${formatDoc(report.cnpj)}) em Embu-Guaçu/SP: ${formatBRL(report.totalContractsCents)} em contratos e ${formatBRL(report.totalExpensesCents)} em lançamentos TCE-SP.`}
          csvFilename={`relatorio-empresa-${report.cnpj}.csv`}
          csvHeaders={["Tipo", "Periodo", "Numero", "Orgao", "Modalidade_Etapa", "Valor_BRL", "Detalhes", "SHA256"]}
          csvRows={csvRows}
        />
      </div>

      {/* Cabeçalho Raio-X da Empresa */}
      <section className="card-surface border-l-4 border-l-[#dc2626] p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge-pill badge-pill--accent">Raio-X Empresarial · Receita Federal</span>
          <span className="mono-num badge-pill">CNPJ {formatDoc(report.cnpj)}</span>
          {report.registry_status && (
            <span className="badge-pill badge-pill--green">{report.registry_status}</span>
          )}
          {report.redFlagsCount > 0 && (
            <span className="badge-pill badge-pill--red">
              <AlertTriangle className="h-3 w-3" />
              {report.redFlagsCount} alerta(s) vinculado(s)
            </span>
          )}
        </div>

        <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-[#f8fafc]">
          {report.legal_name}
        </h1>
        {report.trade_name && report.trade_name !== report.legal_name && (
          <div className="mt-0.5 text-xs text-[#94a3b8]">Nome fantasia: {report.trade_name}</div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-black/35 p-3.5">
            <div className="text-[11px] text-[#94a3b8]">Contratos Municipais (PNCP)</div>
            <div className="mono-num mt-1 text-lg font-extrabold text-[#f8fafc]">
              {formatBRL(report.totalContractsCents)}
            </div>
            <div className="text-[11px] text-[#64748b]">{report.contracts.length} instrumento(s)</div>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/35 p-3.5">
            <div className="text-[11px] text-[#94a3b8]">Lançamentos no TCE-SP</div>
            <div className="mono-num mt-1 text-lg font-extrabold text-[#22c55e]">
              {formatBRL(report.totalExpensesCents)}
            </div>
            <div className="text-[11px] text-[#64748b]">
              {report.totalExpensesCount.toLocaleString("pt-BR")} lançamento(s)
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/35 p-3.5">
            <div className="text-[11px] text-[#94a3b8]">Capital Social / Abertura</div>
            <div className="mono-num mt-1 text-lg font-extrabold text-[#fde047]">
              {report.share_capital_cents > 0 ? formatBRL(report.share_capital_cents) : "Não informado"}
            </div>
            <div className="text-[11px] text-[#64748b]">
              Abertura: {formatDateBR(report.opened_at)}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/35 p-3.5">
            <div className="text-[11px] text-[#94a3b8]">Sede / Natureza Jurídica</div>
            <div className="mt-1 text-xs font-bold text-[#f8fafc]">
              {report.city ? `${report.city}/${report.state || ""}` : "Brasil"}
            </div>
            <div className="mt-0.5 text-[11px] text-[#64748b]">
              {report.legal_nature || report.primary_cnae || "Cadastro RFB"}
            </div>
          </div>
        </div>
      </section>

      {/* Sanções CEIS / CNEP */}
      {report.sanctions.length > 0 && (
        <section className="card-surface border-l-4 border-l-[#ef4444] p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[#fca5a5]">
            <ShieldAlert className="h-4 w-4 text-[#ef4444]" />
            Sanções Federais Registradas ({report.sanctions.length})
          </div>
          <div className="space-y-2">
            {report.sanctions.map((s, idx) => (
              <div key={idx} className="signal-card signal-card--high p-3 text-xs">
                <div className="font-bold text-white">
                  {s.registry} · {s.category}
                </div>
                <div className="mt-1 text-[#cbd5e1]">
                  Órgão sancionador: {s.sanctioning_agency} · Vigência: {formatDateBR(s.start_date)} até{" "}
                  {formatDateBR(s.end_date)}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Quadro de Sócios e Donos (QSA) */}
      <section className="card-surface p-5">
        <div className="mb-3 flex items-center gap-2">
          <Users className="h-4 w-4 text-[#eab308]" />
          <h2 className="text-base font-bold text-[#f8fafc]">
            Sócios, Administradores e Donos na Receita Federal ({report.partners.length})
          </h2>
        </div>

        {report.partners.length === 0 ? (
          <p className="text-xs text-[#94a3b8]">
            Sem quadro de sócios privados múltiplos listado (ex.: órgão público, autarquia ou entidade sem QSA aberto).
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {report.partners.map((pt, idx) => (
              <Link
                key={`${pt.partner_name}-${idx}`}
                href={`/socios/${encodeURIComponent(pt.partner_name)}`}
                className="rounded-xl border border-[#eab308]/35 bg-[#eab308]/10 p-3.5 transition-all hover:border-[#eab308] hover:bg-[#eab308]/20"
              >
                <div className="text-sm font-bold text-[#fef08a]">{pt.partner_name}</div>
                <div className="mt-0.5 text-xs text-[#e2e8f0]">{pt.role}</div>
                <div className="mono-num mt-1 text-[10px] text-[#94a3b8]">
                  {pt.partner_doc_masked ? `Doc: ${pt.partner_doc_masked}` : "QSA Receita Federal"}
                  {pt.entry_date ? ` · Entrada: ${formatDateBR(pt.entry_date)}` : ""}
                </div>
                <div className="mt-2 text-[11px] font-semibold text-[#fde047]">
                  Abrir Raio-X deste sócio →
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Outras Empresas dos Mesmos Sócios (Grupo Econômico) */}
      {report.relatedCompanies.length > 0 && (
        <section className="card-surface p-5">
          <div className="mb-3 flex items-center gap-2">
            <Network className="h-4 w-4 text-[#a78bfa]" />
            <h2 className="text-base font-bold text-[#f8fafc]">
              Outras Empresas Ligadas aos Mesmos Sócios ({report.relatedCompanies.length})
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {report.relatedCompanies.map((rc, idx) => (
              <Link
                key={`${rc.cnpj}-${idx}`}
                href={`/empresas/${rc.cnpj}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/35 p-3.5 hover:border-[#a78bfa]/60"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-[#f8fafc]">{rc.legal_name}</div>
                  <div className="mono-num text-[11px] text-[#94a3b8]">
                    CNPJ {formatDoc(rc.cnpj)} · Sócio em comum: {rc.shared_partner_name} ({rc.role})
                  </div>
                </div>
                <div className="mono-num shrink-0 text-xs font-bold text-[#22c55e]">
                  {formatCompactBRL(rc.contracts_cents)}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Evolução Mensal no TCE-SP */}
      {report.monthlyExpenses.length > 0 && (
        <section className="card-surface p-5">
          <div className="mb-3 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#22c55e]" />
            <h2 className="text-base font-bold text-[#f8fafc]">
              Evolução Mensal de Valores no Tribunal de Contas (TCE-SP)
            </h2>
          </div>
          <div className="space-y-2">
            {report.monthlyExpenses.map((m) => {
              const pct = Math.max(4, Math.round((m.total_cents / maxMonthlyCents) * 100));
              return (
                <div key={`${m.year}-${m.month}`} className="flex items-center gap-3 text-xs">
                  <span className="mono-num w-16 shrink-0 text-[#94a3b8]">
                    {String(m.month).padStart(2, "0")}/{m.year}
                  </span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#22c55e] to-[#4ade80]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="mono-num w-28 shrink-0 text-right font-semibold text-[#f8fafc]">
                    {formatCompactBRL(m.total_cents)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Contratos Assinados */}
      {report.contracts.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#a78bfa]" />
            <h2 className="text-base font-bold text-[#f8fafc]">
              Contratos Assinados com Embu-Guaçu ({report.contracts.length})
            </h2>
          </div>
          {report.contracts.map((ct) => (
            <article key={ct.id} className="card-surface space-y-2.5 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mono-num badge-pill badge-pill--accent">
                      Contrato {ct.contract_number}
                    </span>
                    <span className="badge-pill">{ct.bidding_modality}</span>
                    <span className="mono-num text-[11px] text-[#94a3b8]">
                      {ct.agency_name} · Assinado {formatDateBR(ct.signature_date)}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#cbd5e1]">
                    {ct.object_description}
                  </p>
                </div>
                <div className="mono-num text-right text-sm font-extrabold text-[#f8fafc]">
                  {formatBRL(ct.current_amount_cents)}
                </div>
              </div>
              <OfficialSourceBadge
                agency="PNCP / TCE-SP"
                verifyUrl={ct.official_verify_url}
                sha256={ct.payload_sha256}
                compact
              />
            </article>
          ))}
        </section>
      )}

      {/* Pagamentos Recentes no TCE-SP */}
      {report.recentExpenses.length > 0 && (
        <section className="card-surface overflow-x-auto">
          <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
            <Building2 className="h-4 w-4 text-[#22c55e]" />
            <h2 className="text-sm font-bold text-[#f8fafc]">
              Últimos Lançamentos no TCE-SP ({report.recentExpenses.length} de{" "}
              {report.totalExpensesCount.toLocaleString("pt-BR")})
            </h2>
          </div>
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-white/10 bg-black/40 text-[11px] text-[#94a3b8]">
              <tr>
                <th className="px-4 py-2.5">Data</th>
                <th className="px-4 py-2.5">Etapa</th>
                <th className="px-4 py-2.5">Empenho</th>
                <th className="px-4 py-2.5">Órgão</th>
                <th className="px-4 py-2.5 text-right">Valor</th>
                <th className="px-4 py-2.5">Selo Oficial</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {report.recentExpenses.map((ex) => (
                <tr key={ex.id}>
                  <td className="mono-num whitespace-nowrap px-4 py-2.5 text-[#cbd5e1]">
                    {formatDateBR(ex.expense_date_iso)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <span className="badge-pill">{ex.event_type}</span>
                  </td>
                  <td className="mono-num whitespace-nowrap px-4 py-2.5 text-[#f8fafc]">
                    {ex.commitment_number}
                  </td>
                  <td className="px-4 py-2.5 text-[#94a3b8]">{ex.agency_name}</td>
                  <td className="mono-num whitespace-nowrap px-4 py-2.5 text-right font-bold text-[#22c55e]">
                    {formatBRL(ex.amount_cents)}
                  </td>
                  <td className="px-4 py-2.5">
                    <OfficialSourceBadge
                      agency="TCE-SP"
                      verifyUrl={ex.official_verify_url}
                      sha256={ex.payload_sha256}
                      compact
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

