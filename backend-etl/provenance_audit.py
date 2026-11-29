"""Motor de Cadeia de Custódia Criptográfica (SHA-256) e Proveniência (audit_manifest)."""

from __future__ import annotations

import hashlib
import json
import sqlite3
from datetime import datetime, timezone
from typing import Any

from config import COLLECTOR_VERSION


def now_utc_iso() -> str:
    """Retorna o timestamp UTC atual no padrão ISO-8601."""
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def sha256_bytes(data: bytes) -> str:
    """Calcula o hash SHA-256 hexadecimal (64 caracteres) de um buffer de bytes."""
    return hashlib.sha256(data).hexdigest()


def canonical_json(payload: Any) -> str:
    """Serializa qualquer estrutura em JSON canônico determinístico (chaves ordenadas, UTF-8)."""
    return json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def canonical_sha256(payload: Any) -> tuple[str, str]:
    """Retorna (sha256_hex, canonical_json_str) para um dicionário ou objeto Python."""
    raw_str = canonical_json(payload)
    digest = sha256_bytes(raw_str.encode("utf-8"))
    return digest, raw_str


def ensure_source_and_parse(
    con: sqlite3.Connection,
    *,
    source_name: str,
    agency: str,
    source_type: str,
    base_url: str,
    legal_basis: str,
    parser_name: str,
    parser_version: str = "1.0.0",
    payload_bytes: bytes | None = None,
    notes: str | None = None,
) -> int:
    """Garante o registro nas tabelas `source`, `collection` e `parse` (compatibilidade Elosys) e retorna `parse.id`."""
    ts = now_utc_iso()
    con.execute(
        """
        INSERT INTO source (name, agency, type, base_url, legal_basis, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(name) DO UPDATE SET
            agency = excluded.agency,
            base_url = excluded.base_url,
            legal_basis = excluded.legal_basis
        """,
        (source_name, agency, source_type, base_url, legal_basis, notes, ts),
    )
    source_id = con.execute("SELECT id FROM source WHERE name = ?", (source_name,)).fetchone()[0]

    raw_bytes = payload_bytes if payload_bytes is not None else f"{source_name}:{ts}".encode("utf-8")
    p_sha256 = sha256_bytes(raw_bytes)

    cur = con.execute(
        """
        INSERT INTO collection (source_id, url, http_status, accessed_at, payload_sha256, size_bytes, content_type, collector_commit, notes)
        VALUES (?, ?, 200, ?, ?, ?, 'application/json', ?, ?)
        """,
        (source_id, base_url, ts, p_sha256, len(raw_bytes), COLLECTOR_VERSION, notes),
    )
    collection_id = int(cur.lastrowid)

    cur_parse = con.execute(
        """
        INSERT INTO parse (collection_id, collection_file_id, parser_name, parser_commit, parser_version, rows_extracted, rows_rejected, run_at)
        VALUES (?, NULL, ?, ?, ?, 0, 0, ?)
        """,
        (collection_id, parser_name, COLLECTOR_VERSION, parser_version, ts),
    )
    return int(cur_parse.lastrowid)


def register_audit_manifest(
    con: sqlite3.Connection,
    *,
    source_agency: str,
    endpoint_or_url: str,
    entity_type: str,
    external_record_id: str,
    payload: Any,
    http_status: int = 200,
    is_seed_demo: int = 0,
    collected_at_utc: str | None = None,
) -> tuple[int, str]:
    """
    Registra um item na tabela `audit_manifest` com seu hash SHA-256 canônico.
    Retorna `(audit_manifest_id, payload_sha256)`.
    """
    ts = collected_at_utc or now_utc_iso()
    digest, raw_json = canonical_sha256(payload)
    excerpt = raw_json[:4000]

    con.execute(
        """
        INSERT INTO audit_manifest (
            source_agency, endpoint_or_url, entity_type, external_record_id,
            http_status, collected_at_utc, payload_sha256, collector_version,
            is_seed_demo, raw_json_excerpt
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(source_agency, entity_type, external_record_id, payload_sha256)
        DO UPDATE SET collected_at_utc = excluded.collected_at_utc
        """,
        (
            source_agency,
            endpoint_or_url,
            entity_type,
            str(external_record_id),
            http_status,
            ts,
            digest,
            COLLECTOR_VERSION,
            is_seed_demo,
            excerpt,
        ),
    )
    row = con.execute(
        """
        SELECT id FROM audit_manifest
        WHERE source_agency = ? AND entity_type = ? AND external_record_id = ? AND payload_sha256 = ?
        """,
        (source_agency, entity_type, str(external_record_id), digest),
    ).fetchone()
    return int(row[0]), digest

