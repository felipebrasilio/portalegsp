"""Cliente HTTP resiliente (stdlib) com Rate Limiting, Retry, SSL Legacy Renegotiation e Cache SHA-256."""

from __future__ import annotations

import json
import os
import random
import re
import ssl
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

from config import RAW_CACHE_DIR
from provenance_audit import sha256_bytes

USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) PortalTransparenciaEG/1.0"
_SAFE_CACHE_RE = re.compile(r"[^a-zA-Z0-9._-]+")


class RateLimiter:
    """Controlador simples de taxa de requisições por intervalo mínimo entre chamadas."""

    def __init__(self, requests_per_second: float | None = None) -> None:
        if requests_per_second is None:
            env_rps = os.getenv("ETL_RATE_LIMIT_REQUESTS_PER_SECOND", "2.5")
            try:
                requests_per_second = float(env_rps)
            except ValueError:
                requests_per_second = 2.5
        self.min_interval = 1.0 / max(requests_per_second, 0.1)
        self._last_request_ts = 0.0

    def wait(self) -> None:
        """Aguarda o tempo necessário para respeitar o limite de requisições por segundo."""
        now = time.monotonic()
        elapsed = now - self._last_request_ts
        if elapsed < self.min_interval:
            time.sleep(self.min_interval - elapsed)
        self._last_request_ts = time.monotonic()


def build_ssl_context(allow_legacy_renegotiation: bool = True) -> ssl.SSLContext:
    """Cria contexto TLS compatível com servidores modernos e appliances legados (ex: TCE-SP)."""
    ctx = ssl.create_default_context()
    if allow_legacy_renegotiation:
        legacy_flag = getattr(ssl, "OP_ALLOW_UNSAFE_LEGACY_RENEGOTIATION", 0x00040000)
        ctx.options |= legacy_flag
        try:
            ctx.set_ciphers("DEFAULT:@SECLEVEL=1")
        except ssl.SSLError:
            pass
    return ctx


def save_raw_cache(cache_key: str, raw_bytes: bytes, ext: str = "json") -> Path:
    """Grava o payload bruto em `database/raw_cache/` para auditoria posterior."""
    RAW_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    safe_name = _SAFE_CACHE_RE.sub("_", cache_key).strip("._") or "payload"
    target = RAW_CACHE_DIR / f"{safe_name}.{ext.lstrip('.')}"
    target.write_bytes(raw_bytes)
    return target


def fetch_json_with_retry(
    url: str,
    *,
    timeout: int = 20,
    max_retries: int = 2,
    cache_key: str | None = None,
    rate_limiter: RateLimiter | None = None,
    allow_legacy_reneg: bool = True,
    extra_headers: dict[str, str] | None = None,
) -> tuple[Any, bytes, str, int]:
    """
    Executa GET HTTP(S) com rate-limit, retry exponencial e gravação opcional em raw_cache.
    Retorna `(parsed_json, raw_bytes, sha256_hex, http_status)`.
    """
    limiter = rate_limiter or RateLimiter()
    ctx = build_ssl_context(allow_legacy_renegotiation=allow_legacy_reneg)
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "application/json, text/plain;q=0.9, */*;q=0.8",
    }
    if extra_headers:
        headers.update(extra_headers)

    last_exc: Exception | None = None
    for attempt in range(max_retries + 1):
        limiter.wait()
        req = urllib.request.Request(url, headers=headers, method="GET")
        try:
            with urllib.request.urlopen(req, context=ctx, timeout=timeout) as resp:
                status = int(getattr(resp, "status", 200))
                raw_bytes = resp.read()
                if status == 204 or not raw_bytes.strip():
                    empty_bytes = b"[]"
                    digest = sha256_bytes(empty_bytes)
                    if cache_key:
                        save_raw_cache(cache_key, empty_bytes)
                    return [], empty_bytes, digest, status

                digest = sha256_bytes(raw_bytes)
                if cache_key:
                    save_raw_cache(cache_key, raw_bytes)
                parsed = json.loads(raw_bytes.decode("utf-8"))
                return parsed, raw_bytes, digest, status
        except urllib.error.HTTPError as exc:
            status = int(exc.code)
            if status == 204:
                empty_bytes = b"[]"
                return [], empty_bytes, sha256_bytes(empty_bytes), 204
            last_exc = exc
            # Não insiste em erros 4xx definitivos (exceto 429 Too Many Requests)
            if 400 <= status < 500 and status != 429:
                raise
        except (urllib.error.URLError, TimeoutError, ssl.SSLError, json.JSONDecodeError) as exc:
            last_exc = exc

        if attempt < max_retries:
            backoff = (2 ** attempt) * 0.75 + random.uniform(0.1, 0.5)
            time.sleep(backoff)

    assert last_exc is not None
    raise last_exc

