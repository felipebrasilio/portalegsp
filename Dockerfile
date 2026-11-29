# ==============================================================================
# DOCKERFILE HARDENED PARA HUGGING FACE SPACES (PORTA 7860)
# Portal de Transparência e Controle Social — Embu-Guaçu/SP
# Node.js 24 (node:sqlite) + Python 3 (Pillow + piexif para expurgo EXIF/GPS)
# Executa integralmente como usuário sem privilégios UID 1000 (padrão HF Spaces)
# ==============================================================================

FROM node:24-slim AS deps
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm ci --ignore-scripts

FROM node:24-slim AS builder
WORKDIR /build/frontend
COPY --from=deps /build/frontend/node_modules ./node_modules
COPY frontend/ ./
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_STANDALONE="true"
ENV HF_SPACES_MODE="false"
ENV ENABLE_HTTPS_HEADERS="true"
ENV NEXT_PUBLIC_MUNICIPIO_NOME="Embu-Guaçu"
ENV NEXT_PUBLIC_MUNICIPIO_UF="SP"
ENV NEXT_PUBLIC_TSE_UE="64033"
ENV NEXT_PUBLIC_IBGE_CODE="3515103"
ENV NEXT_PUBLIC_PREFEITURA_CNPJ="46523148000101"
ENV NEXT_PUBLIC_DONATIONS_ENABLED="false"
RUN npm run build

FROM node:24-slim AS runner
WORKDIR /app

# Instala Python 3 mínimo + Pillow + piexif para expurgo obrigatório de EXIF/GPS
RUN apt-get update && \
    apt-get install -y --no-install-recommends python3 python3-venv python3-pil ca-certificates curl && \
    python3 -m venv /opt/scrubber-venv && \
    /opt/scrubber-venv/bin/pip install --no-cache-dir --upgrade pip && \
    /opt/scrubber-venv/bin/pip install --no-cache-dir pillow>=10.4.0 piexif>=1.1.3 && \
    rm -rf /var/lib/apt/lists/*

# Endurece o usuario nao-root nativo `node` (UID 1000 em node:24-slim) bloqueando shell interativo
RUN usermod -s /usr/sbin/nologin node

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV DISABLE_ACCESS_LOGS="true"
ENV HF_SPACES_MODE="false"
ENV ENABLE_HTTPS_HEADERS="true"
ENV PORT=10000
ENV HOSTNAME="0.0.0.0"
ENV ELOSYS_DB_PATH="/app/database/embu_guacu.db"
ENV WHISTLEBLOWER_UPLOAD_DIR="/app/database/sanitized_uploads"
ENV PYTHON_BIN="/opt/scrubber-venv/bin/python"

# Copia build standalone do Next.js (sem código-fonte desnecessário)
COPY --from=builder --chown=node:node /build/frontend/.next/standalone /app/frontend
COPY --from=builder --chown=node:node /build/frontend/.next/static /app/frontend/.next/static

# Copia somente o sanitizador EXIF/GPS e o banco SQLite consolidado
COPY --chown=node:node backend-etl/sanitizer/exif_scrubber.py /app/backend-etl/sanitizer/exif_scrubber.py
COPY --chown=node:node database/embu_guacu.db /app/database/embu_guacu.db

# Garante que embu_guacu.db seja o banco SQLite real (resolve ponteiro Git LFS se necessario)
# e aplica permissoes restritivas de sistema de arquivos
ARG DB_FALLBACK_URL="https://huggingface.co/datasets/fbrasilio/portal-transparencia-embu-guacu-src/resolve/main/database/embu_guacu.db"
RUN if [ "$(wc -c < /app/database/embu_guacu.db)" -lt 100000 ]; then \
      echo "Resolvendo banco SQLite a partir do ponteiro Git LFS..."; \
      curl -fL --retry 3 "$DB_FALLBACK_URL" -o /app/database/embu_guacu.db; \
    fi && \
    head -c 15 /app/database/embu_guacu.db | grep -q "SQLite format 3" && \
    mkdir -p /app/database/sanitized_uploads && \
    chown -R node:node /app && \
    chmod 0600 /app/database/embu_guacu.db && \
    chmod 0700 /app/database/sanitized_uploads && \
    chmod 0500 /app/backend-etl/sanitizer/exif_scrubber.py

USER node
WORKDIR /app/frontend
EXPOSE 10000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD sh -c 'curl -fsS "http://127.0.0.1:${PORT:-10000}/api/health" || exit 1'

CMD ["node", "server.js"]

