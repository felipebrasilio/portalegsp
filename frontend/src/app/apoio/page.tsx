import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { PixSupportClient } from "@/components/pix-support-client";

export const dynamic = "force-dynamic";

export default function ApoioPage() {
  const donationsEnabled = process.env.NEXT_PUBLIC_DONATIONS_ENABLED === "true";

  if (!donationsEnabled) {
    return (
      <div className="space-y-6">
        <section className="card-surface p-6 text-sm text-[#cbd5e1]">
          <span className="badge-pill badge-pill--accent">Apoio Cidadão · Em Breve</span>
          <h1 className="mt-3 text-xl font-bold text-[#f8fafc]">
            Canal de Contribuições Temporariamente Desativado
          </h1>
          <p className="mt-2 leading-relaxed text-[#94a3b8]">
            O acesso a todas as investigações, contratos, leis da Câmara e cruzamentos de dados de
            Embu-Guaçu/SP permanece 100% gratuito e aberto ao público. O botão de apoio será ativado
            assim que a conta oficial de recebimento for habilitada.
          </p>
          <Link
            href="/"
            className="mt-4 inline-flex items-center rounded-lg border border-white/15 bg-white/8 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15"
          >
            Voltar ao Painel Principal
          </Link>
        </section>
      </div>
    );
  }

  const pixKey = process.env.NEXT_PUBLIC_PIX_KEY ?? "";
  const recipientName = process.env.NEXT_PUBLIC_PIX_RECIPIENT_NAME ?? "PORTAL TRANSPARENCIA EG";
  const recipientCity = process.env.NEXT_PUBLIC_PIX_CITY ?? "EMBU-GUACU";
  const description =
    process.env.NEXT_PUBLIC_PIX_DESCRIPTION ?? "APOIO INDEPENDENTE EMBU-GUACU";

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge-pill badge-pill--green">Apoio Cidadão · Via Pix</span>
          <span className="badge-pill">Mínimo Padrão: R$ 10,00</span>
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#fafafa]">
          Ajude a Manter a Investigação Aberta em Embu-Guaçu/SP
        </h1>
        <p className="mt-1 text-sm text-[#a1a1aa]">
          Contribuições voluntárias de moradores garantem que este radar de transparência continue
          independente, gratuito e no ar 24 horas por dia.
        </p>
      </div>

      <PixSupportClient
        pixKey={pixKey}
        recipientName={recipientName}
        recipientCity={recipientCity}
        description={description}
      />

      <section className="card-surface flex items-center gap-3 p-4 text-xs text-[#a1a1aa]">
        <ShieldCheck className="h-4 w-4 shrink-0 text-[#22c55e]" />
        <span>
          Compromisso editorial: doações nunca compram influência, exclusividade ou remoção de
          contratos, leis ou prestações de contas oficiais publicadas neste portal.
        </span>
      </section>
    </div>
  );
}
