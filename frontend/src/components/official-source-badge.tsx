"use client";

import { useState } from "react";
import { Check, ChevronRight, Copy, ExternalLink, ShieldCheck } from "lucide-react";
import { formatDateTimeBR, shortHash } from "@/lib/format";

interface OfficialSourceBadgeProps {
  agency: string;
  verifyUrl: string;
  sha256: string;
  collectedAtUtc?: string | null;
  isSeedDemo?: number;
  compact?: boolean;
}

export function OfficialSourceBadge({
  agency,
  verifyUrl,
  sha256,
  collectedAtUtc,
  isSeedDemo = 0,
  compact = false,
}: OfficialSourceBadgeProps) {
  const [copied, setCopied] = useState(false);

  async function copyHash() {
    if (!sha256) return;
    try {
      await navigator.clipboard.writeText(sha256);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  }

  const safeHref =
    verifyUrl && (verifyUrl.startsWith("https://") || verifyUrl.startsWith("http://"))
      ? verifyUrl
      : "#";

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <a
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-md border border-[#3f3f46] bg-[#0b0b0e] px-2 py-1 text-[11px] font-medium text-[#fafafa] transition-colors hover:border-[#8b5cf6] hover:text-[#a78bfa]"
          title={`Conferir documento original no portal ${agency}`}
        >
          <ShieldCheck className="h-3 w-3 text-[#22c55e]" />
          Verificar na Fonte Oficial
          <ExternalLink className="h-2.5 w-2.5 opacity-75" />
        </a>

        {sha256 && (
          <button
            type="button"
            onClick={copyHash}
            className="mono-num inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#27272a] bg-[#09090b] px-2 py-1 text-[11px] text-[#a1a1aa] transition-colors hover:border-[#3f3f46] hover:text-[#fafafa]"
            title={`Impressão digital completa do registro (SHA-256): ${sha256}`}
          >
            <span>Selo: {shortHash(sha256, 10)}</span>
            {copied ? <Check className="h-3 w-3 text-[#22c55e]" /> : <Copy className="h-3 w-3 opacity-70" />}
          </button>
        )}
      </div>
    );
  }

  return (
    <details className="seal mt-3">
      <summary className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`h-2 w-2 shrink-0 rounded-xs ${
              isSeedDemo === 0 ? "bg-[#22c55e]" : "bg-[#eab308]"
            }`}
            title={
              isSeedDemo === 0
                ? "Dado coletado diretamente de órgão oficial"
                : "Cenário ilustrativo de cruzamento de controle social"
            }
          />
          <span className="mono-num truncate text-[12px] text-[#d4d4d8]">
            {agency} · selo {shortHash(sha256, 12)}
            {collectedAtUtc ? ` · ${formatDateTimeBR(collectedAtUtc)}` : ""}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 rounded-md border border-[#8b5cf6]/45 bg-[#8b5cf6]/10 px-2.5 py-1 text-[11px] font-medium text-[#a78bfa] transition-colors hover:bg-[#8b5cf6]/20"
          >
            Verificar na Fonte Oficial
            <ExternalLink className="h-3 w-3" />
          </a>
          <ChevronRight className="seal-chevron h-3.5 w-3.5 text-[#71717a] transition-transform" />
        </div>
      </summary>

      <div className="grid grid-cols-1 gap-2 border-t border-[#27272a] px-3.5 py-3 text-xs sm:grid-cols-2">
        <div>
          <div className="text-[11px] text-[#71717a]">Fonte Pública Original</div>
          <div className="font-medium text-[#fafafa]">{agency}</div>
        </div>
        <div>
          <div className="text-[11px] text-[#71717a]">Classificação do Registro</div>
          <div className="font-medium text-[#fafafa]">
            {isSeedDemo === 0 ? "Documento Público Oficial" : "Caso Ilustrativo de Auditoria"}
          </div>
        </div>
        <div className="sm:col-span-2">
          <div className="text-[11px] text-[#71717a]">
            Impressão Digital do Documento (Código SHA-256 para Auditoria)
          </div>
          <div className="mt-0.5 flex items-center gap-2">
            <code className="mono-num break-all rounded bg-[#09090b] px-2 py-1 text-[11px] text-[#22c55e]">
              {sha256 || "Registro sem código"}
            </code>
            <button
              type="button"
              onClick={copyHash}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-[#27272a] bg-[#131317] px-2 py-1 text-[11px] text-[#d4d4d8] hover:border-[#3f3f46]"
            >
              {copied ? <Check className="h-3 w-3 text-[#22c55e]" /> : <Copy className="h-3 w-3" />}
              {copied ? "Copiado" : "Copiar"}
            </button>
          </div>
        </div>
        <div className="sm:col-span-2">
          <div className="text-[11px] text-[#71717a]">Página Pública de Conferência</div>
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="mono-num mt-0.5 block break-all text-[11px] text-[#a78bfa] underline-offset-2 hover:underline"
          >
            {verifyUrl}
          </a>
        </div>
      </div>
    </details>
  );
}
