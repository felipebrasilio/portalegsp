"use client";

import { useState } from "react";
import { Check, Copy, Download, Printer, Share2 } from "lucide-react";

interface ShareExportBarProps {
  title: string;
  shareText: string;
  csvFilename?: string;
  csvHeaders?: string[];
  csvRows?: Array<Array<string | number | null | undefined>>;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "").replace(/\r?\n/g, " ");
  if (/[",;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function ShareExportBar({
  title,
  shareText,
  csvFilename,
  csvHeaders,
  csvRows,
}: ShareExportBarProps) {
  const [copied, setCopied] = useState(false);

  function handleWhatsApp() {
    const url = typeof window !== "undefined" ? window.location.href : "";
    const msg = `${shareText}\n\nConfira na fonte oficial (Transparência Embu-Guaçu/SP):\n${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard fallback
    }
  }

  function handlePrintPdf() {
    window.print();
  }

  function handleDownloadCsv() {
    if (!csvHeaders || !csvRows) return;
    const lines = [
      csvHeaders.map(escapeCsvCell).join(";"),
      ...csvRows.map((row) => row.map(escapeCsvCell).join(";")),
    ];
    const bom = "\uFEFF";
    const blob = new Blob([bom + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = csvFilename || `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="print:hidden flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={handleWhatsApp}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#22c55e]/45 bg-[#22c55e]/15 px-3 py-1.5 text-xs font-semibold text-[#86efac] transition-colors hover:bg-[#22c55e]/25"
      >
        <Share2 className="h-3.5 w-3.5" />
        Compartilhar no WhatsApp
      </button>

      <button
        type="button"
        onClick={handleCopyLink}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-white/30 hover:text-white"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-[#22c55e]" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? "Link copiado!" : "Copiar Link"}
      </button>

      <button
        type="button"
        onClick={handlePrintPdf}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-[#cbd5e1] transition-colors hover:border-white/30 hover:text-white"
        title="Imprimir ou salvar em PDF com selos SHA-256 para protocolo no MP / TCE-SP / LAI"
      >
        <Printer className="h-3.5 w-3.5" />
        Imprimir / PDF (MP · TCE-SP)
      </button>

      {csvHeaders && csvRows && csvRows.length > 0 && (
        <button
          type="button"
          onClick={handleDownloadCsv}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#a78bfa]/40 bg-[#8b5cf6]/15 px-3 py-1.5 text-xs font-semibold text-[#ddd6fe] transition-colors hover:bg-[#8b5cf6]/25"
        >
          <Download className="h-3.5 w-3.5" />
          Exportar CSV ({csvRows.length})
        </button>
      )}
    </div>
  );
}

