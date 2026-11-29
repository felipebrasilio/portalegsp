"""Configurações e Constantes Oficiais do Município de Embu-Guaçu/SP."""

from __future__ import annotations

import os
from pathlib import Path

# Diretórios Base do Projeto
BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
DATABASE_DIR = PROJECT_ROOT / "database"
RAW_CACHE_DIR = Path(os.getenv("ETL_RAW_CACHE_DIR", str(DATABASE_DIR / "raw_cache")))
BACKUPS_DIR = DATABASE_DIR / "backups"

# Caminhos de Banco e SQL
DEFAULT_DB_PATH = Path(os.getenv("EG_DB_PATH", str(DATABASE_DIR / "embu_guacu.db")))
SCHEMA_SQL_PATH = DATABASE_DIR / "schema_embu_guacu.sql"
VIEWS_SQL_PATH = DATABASE_DIR / "views_red_flags.sql"

# Identificadores Oficiais de Embu-Guaçu/SP
MUNICIPIO_NOME = "EMBU-GUAÇU"
MUNICIPIO_UF = "SP"
TSE_UE_CODE = "64033"               # Código TSE oficial de Embu-Guaçu (64033)
IBGE_MUNICIPIO_CODE = "3515103"     # Código IBGE de Embu-Guaçu
TCESP_MUNICIPIO_SLUG = "embu-guacu" # Slug da API REST JSON do TCE-SP
PREFEITURA_CNPJ = "46523148000101"  # CNPJ oficial do Município de Embu-Guaçu (Prefeitura)
CAMARA_CNPJ = "50528983000101"      # CNPJ da Câmara Municipal de Embu-Guaçu

# Endpoints de APIs Públicas
TCESP_API_BASE = os.getenv(
    "TCESP_API_BASE_URL",
    "https://transparencia.tce.sp.gov.br/api/json",
)
TRANSFEREGOV_API_BASE = os.getenv(
    "TRANSFEREGOV_API_BASE_URL",
    "https://api.transferegov.gestao.gov.br/transferenciasespeciais",
)
SAPL_CAMARA_API_BASE = os.getenv(
    "SAPL_CAMARA_API_BASE_URL",
    "https://sapl.embuguacu.sp.leg.br/api",
)
TSE_CDN_BASE = os.getenv(
    "TSE_CDN_BASE_URL",
    "https://cdn.tse.jus.br/estatistica/sead/odsele",
)
BRASILAPI_CNPJ_BASE = os.getenv(
    "BRASILAPI_CNPJ_BASE_URL",
    "https://brasilapi.com.br/api/cnpj/v1",
)

COLLECTOR_VERSION = "eg-etl/2.0.0"
