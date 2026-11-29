"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { BookOpenCheck, Fingerprint, Scale, ShieldCheck } from "lucide-react";

export const CONSENT_STORAGE_KEY = "eg_transparencia_legal_consent_v1";

export function LegalConsentModal() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const accepted = window.localStorage.getItem(CONSENT_STORAGE_KEY);
      if (!accepted && pathname !== "/") {
        setOpen(true);
      }
    } catch {
      if (pathname !== "/") setOpen(true);
    }

    const handleReopen = () => setOpen(true);
    window.addEventListener("eg:open-legal-modal", handleReopen);
    return () => window.removeEventListener("eg:open-legal-modal", handleReopen);
  }, [pathname]);

  function acceptConsent() {
    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, new Date().toISOString());
    } catch {
      // Ignore storage failures in strict private contexts
    }
    setOpen(false);
    window.dispatchEvent(new CustomEvent("eg:consent-accepted"));
  }

  if (!mounted || !open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="reveal-up w-full max-w-2xl overflow-hidden rounded-2xl border border-white/15 bg-[#0c0e15]/95 shadow-[0_24px_80px_rgba(0,0,0,0.85)] backdrop-blur-xl">
        <div className="border-b border-white/10 border-l-4 border-l-[#dc2626] bg-black/45 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#dc2626]/45 bg-[#dc2626]/15 text-[#fca5a5]">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <p className="mono-num text-[11px] font-bold tracking-wider text-[#fca5a5]">
                AVISO CONSTITUCIONAL E DE CONTROLE SOCIAL · EMBU-GUAÇU/SP
              </p>
              <h2 id="legal-modal-title" className="text-lg font-bold text-[#f8fafc]">
                Transparência Pública, Liberdade de Informação e Custódia Criptográfica
              </h2>
            </div>
          </div>
        </div>

        <div className="space-y-4 px-6 py-5 text-sm leading-relaxed text-[#d4d4d8]">
          <div className="rounded-xl border border-[#27272a] bg-[#0b0b0e] p-4">
            <div className="mb-1.5 flex items-center gap-2 font-medium text-[#fafafa]">
              <BookOpenCheck className="h-4 w-4 text-[#22c55e]" />
              Direito do Cidadão e Documentos Oficiais
            </div>
            <p className="text-xs leading-relaxed text-[#a1a1aa]">
              Este portal independente exercita o controle social garantido pela{" "}
              <strong className="text-[#fafafa]">
                Constituição Federal de 1988 (Art. 5º, incisos IV, XIV e XXXIII; e Art. 220)
              </strong>{" "}
              e pela{" "}
              <strong className="text-[#fafafa]">
                Lei de Acesso à Informação (Lei nº 12.527/2011)
              </strong>
              . Todos os valores, leis, contratos e prestações de contas exibidos são{" "}
              <strong className="text-[#fafafa]">cópias fiéis de bancos públicos oficiais</strong>{" "}
              (Justiça Eleitoral, Câmara de Embu-Guaçu, Transferegov, PNCP, Tribunal de Contas e
              Controladoria-Geral da União).
            </p>
          </div>

          <div className="rounded-xl border border-dashed border-[#3f3f46] bg-[#09090b]/70 p-4">
            <div className="mb-2 flex items-center gap-2 font-medium text-[#fafafa]">
              <ShieldCheck className="h-4 w-4 text-[#a78bfa]" />
              Como Ler os Alertas com Responsabilidade
            </div>
            <ul className="space-y-2 text-xs text-[#a1a1aa]">
              <li className="flex items-start gap-2">
                <Fingerprint className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#22c55e]" />
                <span>
                  Cada informação traz o botão{" "}
                  <strong className="text-[#fafafa]">&ldquo;Verificar na Fonte Oficial&rdquo;</strong>{" "}
                  com sua assinatura digital única (código SHA-256), para qualquer pessoa confirmar o
                  dado direto nos sites do governo.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Scale className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#eab308]" />
                <span>
                  <strong className="text-[#fafafa]">Indício não é condenação:</strong> quando o sistema
                  destaca um alerta (por exemplo, um doador de campanha que tem empresa contratada), isso
                  aponta apenas uma coincidência que merece conferência. Participar de licitação não é
                  proibido por lei por si só.
                </span>
              </li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-[#27272a] bg-[#0b0b0e] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-[11px] text-[#71717a]">
            Controle Cidadão Independente · Município de Embu-Guaçu/SP
          </span>
          <button
            type="button"
            onClick={acceptConsent}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#b91c1c] to-[#dc2626] px-5 py-2.5 text-sm font-bold text-white shadow-[0_0_20px_rgba(220,38,38,0.35)] hover:brightness-110 focus:outline-2 focus:outline-offset-2 focus:outline-[#dc2626]"
          >
            Li, compreendi e acessar o Portal
          </button>
        </div>
      </div>
    </div>
  );
}
