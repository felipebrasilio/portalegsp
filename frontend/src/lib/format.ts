export function formatBRL(cents: number | null | undefined): string {
  const value = (Number(cents ?? 0) || 0) / 100;
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatCompactBRL(cents: number | null | undefined): string {
  const value = (Number(cents ?? 0) || 0) / 100;
  if (Math.abs(value) >= 1_000_000) {
    return `R$ ${(value / 1_000_000).toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} mi`;
  }
  if (Math.abs(value) >= 1_000) {
    return `R$ ${(value / 1_000).toLocaleString("pt-BR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })} mil`;
  }
  return formatBRL(cents);
}

export function formatDoc(doc: string | null | undefined, maskCpf = true): string {
  if (!doc) return "Não informado";
  const clean = doc.replace(/\D+/g, "");
  if (clean.length === 14) {
    return clean.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  }
  if (clean.length === 11) {
    if (maskCpf) {
      return `***.${clean.slice(3, 6)}.${clean.slice(6, 9)}-**`;
    }
    return clean.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  }
  return doc;
}

export function formatDateBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function formatDateTimeBR(isoUtc: string | null | undefined): string {
  if (!isoUtc) return "—";
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) return isoUtc;
  return date.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function shortHash(sha: string | null | undefined, size = 12): string {
  if (!sha) return "sem-hash";
  if (sha.length <= size) return sha;
  return `${sha.slice(0, size)}…`;
}

export function neutralizeControlChars(input: string): string {
  return input.replace(/[\u0000-\u001F\u007F]/g, " ").trim();
}

