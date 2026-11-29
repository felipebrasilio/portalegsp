import { hasTable, queryAll } from "./db";
import { ALL_EMBU_GUACU_NEIGHBORHOODS } from "./neighborhoods-eg";

export type FtsEntityType =
  | "ALL"
  | "company"
  | "partner"
  | "contract"
  | "expense"
  | "transfer"
  | "law"
  | "matter"
  | "politician"
  | "admin";

export interface FtsSearchHit {
  entity_type: Exclude<FtsEntityType, "ALL">;
  entity_id: string;
  title: string;
  subtitle: string;
  snippet: string;
  href: string;
  amount_cents: number;
  year: number;
  neighborhood: string;
}

export interface NeighborhoodSummary {
  neighborhood: string;
  cep_range: string;
  documents_count: number;
  total_amount_cents: number;
}

function buildSafeFtsMatchQuery(raw: string): string {
  const tokens = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .slice(0, 8);

  if (tokens.length === 0) return "";
  return tokens.map((t) => `"${t}"*`).join(" AND ");
}

export function getNeighborhoodStats(): NeighborhoodSummary[] {
  const map = new Map<string, { cepRange: string; count: number; cents: number }>();
  for (const nb of ALL_EMBU_GUACU_NEIGHBORHOODS) {
    map.set(nb.name, { cepRange: nb.cepRange, count: 0, cents: 0 });
  }

  if (hasTable("portal_fts")) {
    const rows = queryAll<{ neighborhood: string; amount_cents: number }>(
      `SELECT neighborhood, amount_cents
       FROM portal_fts
       WHERE neighborhood != ''`
    );

    for (const r of rows) {
      const names = String(r.neighborhood || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const n of names) {
        const cur = map.get(n) ?? { cepRange: "06900-001 a 06949-999", count: 0, cents: 0 };
        cur.count += 1;
        cur.cents += Number(r.amount_cents ?? 0);
        map.set(n, cur);
      }
    }
  }

  // Ordem alfabética oficial (pt-BR) com todos os bairros de Embu-Guaçu/SP
  return Array.from(map.entries())
    .map(([neighborhood, agg]) => ({
      neighborhood,
      cep_range: agg.cepRange,
      documents_count: agg.count,
      total_amount_cents: agg.cents,
    }))
    .sort((a, b) => a.neighborhood.localeCompare(b.neighborhood, "pt-BR"));
}

export function unifiedFtsSearch(params: {
  q?: string;
  type?: string;
  neighborhood?: string;
  limit?: number;
}): {
  hits: FtsSearchHit[];
  countsByType: Record<string, number>;
  totalCount: number;
} {
  if (!hasTable("portal_fts")) {
    return { hits: [], countsByType: {}, totalCount: 0 };
  }

  const rawQ = (params.q ?? "").trim();
  const typeFilter = (params.type ?? "ALL").trim();
  const neighborhood = (params.neighborhood ?? "").trim();
  const limit = Math.min(Math.max(Number(params.limit ?? 60) || 60, 1), 120);

  const qExpr = buildSafeFtsMatchQuery(rawQ);
  const hasNb = Boolean(neighborhood && neighborhood !== "ALL");
  const nbLikePattern = hasNb ? `%, ${neighborhood}, %` : "";

  if (!qExpr && !hasNb) {
    // Sem termo nem bairro: mostra destaques com maior valor ou com bairro mapeado
    const whereClause =
      typeFilter && typeFilter !== "ALL" ? "WHERE entity_type = ?" : "";
    const whereParams = typeFilter && typeFilter !== "ALL" ? [typeFilter] : [];

    const rows = queryAll<FtsSearchHit>(
      `SELECT entity_type, entity_id, title, subtitle,
              substr(body, 1, 220) AS snippet,
              href, amount_cents, year, neighborhood
       FROM portal_fts
       ${whereClause}
       ORDER BY amount_cents DESC, year DESC
       LIMIT ?`,
      ...whereParams,
      limit
    );

    const countRows = queryAll<{ entity_type: string; cnt: number }>(
      "SELECT entity_type, COUNT(*) AS cnt FROM portal_fts GROUP BY entity_type"
    );
    const countsByType: Record<string, number> = {};
    let totalCount = 0;
    for (const c of countRows) {
      countsByType[c.entity_type] = Number(c.cnt);
      totalCount += Number(c.cnt);
    }
    return { hits: rows, countsByType, totalCount };
  }

  // Filtro exato por bairro (fronteira de vírgula) garante que "Centro" não misture
  // com "Cipó-Guaçu (Centro-Cipó)" nem "Val Flor" com "Vale Florido".
  const baseWhereParts: string[] = [];
  const baseParams: Array<string | number> = [];

  if (qExpr) {
    baseWhereParts.push("portal_fts MATCH ?");
    baseParams.push(qExpr);
  }
  if (hasNb) {
    baseWhereParts.push("(', ' || neighborhood || ', ') LIKE ?");
    baseParams.push(nbLikePattern);
  }

  const baseWhereSql = `WHERE ${baseWhereParts.join(" AND ")}`;

  const countRows = queryAll<{ entity_type: string; cnt: number }>(
    `SELECT entity_type, COUNT(*) AS cnt
     FROM portal_fts
     ${baseWhereSql}
     GROUP BY entity_type`,
    ...baseParams
  );

  const countsByType: Record<string, number> = {};
  let totalCount = 0;
  for (const c of countRows) {
    countsByType[c.entity_type] = Number(c.cnt);
    totalCount += Number(c.cnt);
  }

  const fullWhereParts = [...baseWhereParts];
  const fullParams = [...baseParams];
  if (typeFilter && typeFilter !== "ALL") {
    fullWhereParts.push("entity_type = ?");
    fullParams.push(typeFilter);
  }

  const snippetSelect = qExpr
    ? "snippet(portal_fts, 4, '[[', ']]', '…', 22) AS snippet"
    : "substr(body, 1, 220) AS snippet";
  const orderByClause = qExpr
    ? "ORDER BY bm25(portal_fts, 4.0, 2.0, 1.0, 3.0), amount_cents DESC"
    : "ORDER BY amount_cents DESC, year DESC";

  const hits = queryAll<FtsSearchHit>(
    `SELECT entity_type, entity_id, title, subtitle,
            ${snippetSelect},
            href, amount_cents, year, neighborhood
     FROM portal_fts
     WHERE ${fullWhereParts.join(" AND ")}
     ${orderByClause}
     LIMIT ?`,
    ...fullParams,
    limit
  );

  return { hits, countsByType, totalCount };
}

