# ==============================================================================
# DOCKERFILE (PRODUÇÃO) - BACKEND ETL & SANITIZADOR EXIF (PYTHON 3.12)
# ==============================================================================
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

WORKDIR /app/backend-etl

# Dependências mínimas de sistema para Pillow (libjpeg, zlib) e SQLite3
RUN apt-get update && \
    apt-get install -y --no-install-recommends sqlite3 libjpeg62-turbo zlib1g && \
    rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

RUN useradd --create-home --shell /bin/bash etluser && \
    chown -R etluser:etluser /app
USER etluser

CMD ["python", "-u", "scheduler/run_pipeline.py", "--db-path", "/data/database/embu_guacu.db"]

