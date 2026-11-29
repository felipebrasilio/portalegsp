import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Building2, Coins, Users } from "lucide-react";
import { ShareExportBar } from "@/components/share-export-bar";
import { getPartnerFullReport } from "@/lib/company-report";
import { formatBRL, formatCompactBRL, formatDateBR, formatDoc } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ nome: string }>;
}): Promise<Metadata> {
  const { nome } = await params;
  const report = getPartnerFullReport(nome);
  if (!report) {
    return { title: "Sócio não localizado — Transparência Embu-Guaçu/SP" };
  }
  const title = `${report.partner_name} — Raio-X de Sócio/Dono · Embu-Guaçu/SP`;
  const description = `Participação societária em ${report.companies.length} empresa(s) contratadas/pagas em Embu-Guaçu/SP, somando ${formatCompactBRL(report.totalContractsCents)} em contratos e ${formatCompactBRL(report.totalExpensesCents)} no TCE-SP.`;
  return {
    title,
    description,
    openGraph: { title, description, type: "article" },
  };
}

export default async function SocioDetailPage({
  params,
}: {
  params: Promise<{ nome: string }>;
}) {
  const { nome } = await params;
  const report = getPartnerFullReport(nome);
  if (!report) notFound();

  const csvRows = report.companies.map((c) => [
    report.partner_name,
    c.cnpj,
    c.legal_name,
    c.role,
    c.entry_date || "",
    c.contracts_count,
    (c.contracts_cents / 100).toFixed(2),
    c.expenses_count,
    (c.expenses_cents / 100).toFixed(2),
  ]);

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
          title={`socio-${report.partner_name}`}
          shareText={`Raio-X do sócio/dono ${report.partner_name} em Embu-Guaçu/SP: ligado a ${report.companies.length} empresa(s) com ${formatBRL(report.totalContractsCents)} em contratos e ${formatBRL(report.totalExpensesCents)} em lançamentos TCE-SP.`}
          csvFilename={`relatorio-socio-${report.partner_name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`}
          csvHeaders={[
            "Socio",
            "CNPJ",
            "Empresa",
            "Cargo_QSA",
            "Data_Entrada",
            "Qtd_Contratos",
            "Total_Contratos_BRL",
            "Qtd_Despesas_TCESP",
            "Total_Despesas_BRL",
          ]}
          csvRows={csvRows}
        />
      </div>

      <section className="card-surface border-l-4 border-l-[#eab308] p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge-pill badge-pill--gold">
            <Users className="h-3 w-3" />
            Raio-X de Sócio / Dono (QSA · Receita Federal)
          </span>
          {report.partner_doc_masked && (
            <span className="mono-num badge-pill">Documento: {report.partner_doc_masked}</span>
          )}
        </div>

        <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-[#f8fafc]">
          {report.partner_name}
        </h1>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-black/35 p-3.5">
            <div className="text-[11px] text-[#94a3b8]">Empresas no Quadro Societário</div>
            <div className="mono-num mt-1 text-xl font-extrabold text-[#fef08a]">
              {report.companies.length}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/35 p-3.5">
            <div className="text-[11px] text-[#94a3b8]">Contratos Municipais do Grupo</div>
            <div className="mono-num mt-1 text-xl font-extrabold text-[#f8fafc]">
              {formatBRL(report.totalContractsCents)}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/35 p-3.5">
            <div className="text-[11px] text-[#94a3b8]">Total em Lançamentos TCE-SP</div>
            <div className="mono-num mt-1 text-xl font-extrabold text-[#22c55e]">
              {formatBRL(report.totalExpensesCents)}
            </div>
          </div>
        </div>
      </section>

      {/* Empresas Ligadas a este Sócio */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-[#eab308]" />
          <h2 className="text-base font-bold text-[#f8fafc]">
            Empresas em que {report.partner_name} figura como Sócio/Dono ({report.companies.length})
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {report.companies.map((c) => (
            <Link
              key={c.cnpj}
              href={`/empresas/${c.cnpj}`}
              className="card-surface flex flex-col justify-between gap-3 p-4 transition-all hover:border-[#eab308]/60"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="badge-pill badge-pill--gold">{c.role}</span>
                  <span className="mono-num text-[11px] text-[#94a3b8]">
                    CNPJ {formatDoc(c.cnpj)}
                  </span>
                </div>
                <h3 className="mt-2 text-sm font-bold text-[#f8fafc]">{c.legal_name}</h3>
                <div className="mt-1 text-[11px] text-[#94a3b8]">
                  {c.legal_nature || "Empresa registrada na Receita Federal"}
                  {c.entry_date ? ` · Entrada na sociedade: ${formatDateBR(c.entry_date)}` : ""}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 border-t border-white/10 pt-2.5 text-xs">
                <div>
                  <div className="text-[10px] text-[#94a3b8]">Contratos ({c.contracts_count})</div>
                  <div className="mono-num font-bold text-[#f8fafc]">
                    {formatBRL(c.contracts_cents)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#94a3b8]">TCE-SP ({c.expenses_count})</div>
                  <div className="mono-num font-bold text-[#22c55e]">
                    {formatBRL(c.expenses_cents)}
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Doações Eleitorais */}
      {report.donations.length > 0 && (
        <section className="card-surface p-5">
          <div className="mb-3 flex items-center gap-2">
            <Coins className="h-4 w-4 text-[#ef4444]" />
            <h2 className="text-base font-bold text-[#f8fafc]">
              Doações Eleitorais em Embu-Guaçu ({report.donations.length} ·{" "}
              {formatBRL(report.totalDonationsCents)})
            </h2>
          </div>
          <div className="space-y-2">
            {report.donations.map((d, idx) => (
              <Link
                key={idx}
                href={`/politicos/${d.person_id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/35 p-3 text-xs hover:border-[#ef4444]/60"
              >
                <div>
                  <span className="font-bold text-[#f8fafc]">{d.candidate_ballot_name}</span>{" "}
                  <span className="text-[#94a3b8]">
                    ({d.candidate_office} · {d.candidate_party} · Eleição {d.year})
                  </span>
                </div>
                <span className="mono-num font-bold text-[#22c55e]">
                  {formatBRL(d.amount_cents)}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

