import Link from "next/link";
import { Users } from "lucide-react";

export interface CompanyPartnerSummary {
  partner_name: string;
  partner_doc_masked?: string | null;
  role: string;
  entry_date?: string | null;
}

interface CompanyPartnersBadgeProps {
  partners?: CompanyPartnerSummary[];
  cnpj?: string | null;
  legalNature?: string | null;
  compact?: boolean;
}

export function CompanyPartnersBadge({
  partners = [],
  cnpj,
  legalNature,
  compact = false,
}: CompanyPartnersBadgeProps) {
  const cleanCnpj = (cnpj ?? "").replace(/\D+/g, "");

  if (cleanCnpj.length !== 14 && partners.length === 0) {
    return null;
  }

  const isPublicEntity =
    cleanCnpj === "46523148000101" ||
    cleanCnpj === "50528983000101" ||
    (legalNature ?? "").toUpperCase().includes("PÚBLICO") ||
    (legalNature ?? "").toUpperCase().includes("AUTARQUIA") ||
    (legalNature ?? "").toUpperCase().includes("FUNDAÇÃO PÚBLICA") ||
    (legalNature ?? "").toUpperCase().includes("MINISTÉRIO");

  if (compact) {
    if (partners.length === 0) {
      return (
        <div className="mt-1 flex items-center gap-1 text-[10px] text-[#94a3b8]">
          <Users className="h-3 w-3 shrink-0 text-[#64748b]" />
          <span>
            {isPublicEntity
              ? "Ente / Órgão Público (sem sócios privados)"
              : legalNature
              ? `${legalNature} · Sem sócios listados no QSA`
              : "Sem quadro de sócios privados listado na RFB"}
          </span>
        </div>
      );
    }

    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px] text-[#cbd5e1]">
        <Users className="h-3 w-3 shrink-0 text-[#eab308]" />
        <span className="font-semibold text-[#fde047]">Sócios/Donos:</span>
        {partners.slice(0, 3).map((pt, i) => (
          <Link
            key={`${pt.partner_name}-${i}`}
            href={`/socios/${encodeURIComponent(pt.partner_name)}`}
            className="rounded border border-[#eab308]/35 bg-[#eab308]/10 px-1.5 py-0.5 font-medium text-[#fef08a] hover:border-[#eab308] hover:bg-[#eab308]/20"
            title={`${pt.partner_name} (${pt.role}) — clique para abrir o Raio-X completo deste sócio`}
          >
            {pt.partner_name}
            <span className="ml-1 text-[9px] text-[#cbd5e1]">({pt.role})</span>
          </Link>
        ))}
        {partners.length > 3 && (
          <span className="text-[10px] text-[#94a3b8]">+{partners.length - 3} sócio(s)</span>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-white/10 border-l-2 border-l-[#eab308] bg-black/30 p-3 text-xs">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#fde047]">
          <Users className="h-3.5 w-3.5" />
          Sócios e Administradores / Donos (Receita Federal)
        </span>
        <div className="flex items-center gap-2">
          {legalNature && (
            <span className="text-[10px] text-[#94a3b8]">{legalNature}</span>
          )}
          {cleanCnpj.length === 14 && !isPublicEntity && (
            <Link
              href={`/empresas/${cleanCnpj}`}
              className="text-[10px] font-bold text-[#fca5a5] hover:underline"
            >
              Raio-X da Empresa →
            </Link>
          )}
        </div>
      </div>

      {partners.length === 0 ? (
        <p className="text-[11px] text-[#94a3b8]">
          {isPublicEntity
            ? "Administração Pública / Órgão governamental (não possui quadro societário privado)."
            : "Cadastro público sem quadro de sócios múltiplos divulgado (ex.: órgão, banco ou associação sem QSA aberto)."}
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {partners.map((pt, idx) => (
            <Link
              key={`${pt.partner_name}-${idx}`}
              href={`/socios/${encodeURIComponent(pt.partner_name)}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#eab308]/35 bg-[#eab308]/10 px-2.5 py-1 text-[11px] text-[#f8fafc] hover:border-[#eab308] hover:bg-[#eab308]/20"
              title="Clique para abrir o Raio-X de todas as empresas ligadas a este sócio/dono"
            >
              <span className="font-bold text-[#fef08a]">{pt.partner_name}</span>
              <span className="text-[#cbd5e1]">· {pt.role}</span>
              {pt.partner_doc_masked && (
                <span className="mono-num text-[10px] text-[#94a3b8]">
                  ({pt.partner_doc_masked})
                </span>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

