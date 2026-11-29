import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

function resolveDbPath(): string {
  const envPath = process.env.ELOSYS_DB_PATH || process.env.EG_DB_PATH;
  if (envPath) {
    return path.isAbsolute(envPath)
      ? envPath
      : path.resolve(/*turbopackIgnore: true*/ process.cwd(), envPath);
  }
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), "..", "database", "embu_guacu.db");
}

let _db: DatabaseSync | null = null;
const _tables = new Set<string>();
let _tablesLoaded = false;

export function db(): DatabaseSync {
  if (_db) return _db;
  const dbPath = resolveDbPath();
  if (!fs.existsSync(/*turbopackIgnore: true*/ dbPath)) {
    throw new Error("Banco de dados SQLite embu_guacu.db não localizado no ambiente configurado.");
  }
  const instance = new DatabaseSync(dbPath, { readOnly: true });
  instance.exec("PRAGMA query_only = ON;");
  instance.exec("PRAGMA busy_timeout = 3000;");
  _db = instance;
  return _db;
}

type SqlParam = string | number | bigint | Uint8Array | null;

/**
 * Converte linhas com protótipo nulo (`node:sqlite`) em objetos planos (`Object.prototype`),
 * exigidos pela serialização de React Server Components (Next.js App Router).
 */
export function queryAll<T = Record<string, unknown>>(sql: string, ...params: SqlParam[]): T[] {
  const rows = db().prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map((row) => ({ ...row }) as T);
}

export function queryOne<T = Record<string, unknown>>(
  sql: string,
  ...params: SqlParam[]
): T | undefined {
  const row = db().prepare(sql).get(...params) as Record<string, unknown> | undefined;
  return row ? ({ ...row } as T) : undefined;
}

export function hasTable(name: string): boolean {
  if (!_tablesLoaded) {
    const rows = queryAll<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type IN ('table', 'view')"
    );
    for (const r of rows) {
      _tables.add(r.name);
    }
    _tablesLoaded = true;
  }
  return _tables.has(name);
}

export function getDatabaseHealth(): {
  connected: boolean;
  readonly: boolean;
  queryOnly: boolean;
  engine: string;
} {
  try {
    const row = queryOne<{ query_only?: number }>("PRAGMA query_only");
    return {
      connected: true,
      readonly: true,
      queryOnly: row?.query_only === 1,
      engine: "SQLite3 (node:sqlite)",
    };
  } catch {
    return {
      connected: false,
      readonly: true,
      queryOnly: true,
      engine: "SQLite3 (node:sqlite)",
    };
  }
}
