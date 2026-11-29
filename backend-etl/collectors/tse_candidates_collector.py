"""
Coletor Real de Candidatos do TSE (2016, 2020 e 2024) para Embu-Guaçu/SP (SG_UE = 64033).
Utiliza leitura parcial via HTTP Range (`HttpRangeFile`) para extrair apenas o arquivo
`consulta_cand_{ano}_SP.csv` de dentro dos ZIPs nacionais da CDN do TSE em poucos segundos.
"""

from __future__ import annotations

import csv
import io
import sqlite3
import urllib.request
import zipfile
from typing import Any

from config import MUNICIPIO_NOME, TSE_CDN_BASE, TSE_UE_CODE
from provenance_audit import (
    ensure_source_and_parse,
    now_utc_iso,
    register_audit_manifest,
)

csv.field_size_limit(1 << 24)

ELECTION_META = {
    2016: {"eid": "2", "label": "ELEIÇÕES MUNICIPAIS 2016"},
    2020: {"eid": "2030402020", "label": "ELEIÇÕES MUNICIPAIS 2020"},
    2024: {"eid": "2045202024", "label": "ELEIÇÕES MUNICIPAIS 2024"},
}


class HttpRangeFile(io.RawIOBase):
    """Stream seekável sobre HTTP Range para ler apenas o CSV de SP dentro do ZIP do TSE."""

    def __init__(self, url: str) -> None:
        self.url = url
        req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=20) as resp:
            self.size = int(resp.headers["Content-Length"])
        self.pos = 0

    def readable(self) -> bool:
        return True

    def seekable(self) -> bool:
        return True

    def tell(self) -> int:
        return self.pos

    def seek(self, offset: int, whence: int = io.SEEK_SET) -> int:
        if whence == io.SEEK_SET:
            self.pos = offset
        elif whence == io.SEEK_CUR:
            self.pos += offset
        elif whence == io.SEEK_END:
            self.pos = self.size + offset
        return self.pos

    def read(self, n: int = -1) -> bytes:
        if n == 0 or self.pos >= self.size:
            return b""
        end = self.size - 1 if n < 0 else min(self.size - 1, self.pos + n - 1)
        req = urllib.request.Request(
            self.url,
            headers={"User-Agent": "Mozilla/5.0", "Range": f"bytes={self.pos}-{end}"},
        )
        with urllib.request.urlopen(req, timeout=40) as resp:
            data = resp.read()
        self.pos += len(data)
        return data


def _clean_tse(val: str | None) -> str | None:
    if val is None:
        return None
    txt = val.strip()
    if txt in ("", "#NULO#", "#NE#", "-1", "-3", "-4"):
        return None
    return txt


def _digits_or_none(val: str | None) -> str | None:
    txt = _clean_tse(val)
    if not txt or "*" in txt:
        return None
    d = "".join(ch for ch in txt if ch.isdigit())
    return d or None


def _resolve_or_create_person(
    con: sqlite3.Connection,
    *,
    cpf: str | None,
    voter_id: str | None,
    full_name: str,
    ts: str,
) -> int:
    if voter_id:
        row = con.execute("SELECT id FROM people WHERE voter_id = ?", (voter_id,)).fetchone()
        if row:
            return int(row[0])
    if cpf and len(cpf) == 11:
        row = con.execute("SELECT id FROM people WHERE cpf = ?", (cpf,)).fetchone()
        if row:
            return int(row[0])
    row = con.execute(
        "SELECT id FROM people WHERE UPPER(canonical_name) = UPPER(?)",
        (full_name,),
    ).fetchone()
    if row:
        return int(row[0])

    cur = con.execute(
        """
        INSERT INTO people (cpf, cpf_trusted, voter_id, canonical_name, created_at)
        VALUES (?, ?, ?, ?, ?)
        """,
        (cpf, 1 if (cpf and len(cpf) == 11) else 0, voter_id, full_name.upper(), ts),
    )
    return int(cur.lastrowid)


def run(con: sqlite3.Connection, *, years: list[int] | None = None) -> dict[str, Any]:
    """Coleta todas as candidaturas reais de Embu-Guaçu (SG_UE=64033) nos pleitos de 2016, 2020 e 2024."""
    ts = now_utc_iso()
    years = years or [2024, 2020, 2016]

    parse_id = ensure_source_and_parse(
        con,
        source_name="TSE - consulta_cand (Embu-Guaçu 64033 · 2016-2024)",
        agency="Tribunal Superior Eleitoral (TSE)",
        source_type="csv",
        base_url=f"{TSE_CDN_BASE}/consulta_cand/",
        legal_basis="Lei nº 9.504/1997 art. 11; Lei nº 12.527/2011 (LAI)",
        parser_name="eg.tse.candidates.range",
        parser_version="2.0.0",
        notes=f"Extração via HTTP Range para SG_UE={TSE_UE_CODE} nos anos {years}.",
    )

    counts_by_year: dict[str, int] = {}
    total_ingested = 0

    for year in years:
        zip_url = f"{TSE_CDN_BASE}/consulta_cand/consulta_cand_{year}.zip"
        csv_name = f"consulta_cand_{year}_SP.csv"
        rf = HttpRangeFile(zip_url)
        with zipfile.ZipFile(rf) as zf:
            raw_bytes = zf.read(csv_name)

        reader = csv.DictReader(io.StringIO(raw_bytes.decode("latin-1")), delimiter=";")
        year_count = 0
        eid = ELECTION_META.get(year, {}).get("eid", "2045202024")

        for row in reader:
            if row.get("SG_UE") != TSE_UE_CODE:
                continue

            sq_cand = _clean_tse(row.get("SQ_CANDIDATO"))
            if not sq_cand:
                continue

            full_name = (_clean_tse(row.get("NM_CANDIDATO")) or "NÃO INFORMADO").upper()
            ballot_name = (_clean_tse(row.get("NM_URNA_CANDIDATO")) or full_name).upper()
            cpf = _digits_or_none(row.get("NR_CPF_CANDIDATO"))
            voter_id = _digits_or_none(row.get("NR_TITULO_ELEITORAL_CANDIDATO"))
            rnd = int(_clean_tse(row.get("NR_TURNO")) or 1)
            office = (_clean_tse(row.get("DS_CARGO")) or "OUTROS").upper()
            cnum = _clean_tse(row.get("NR_CANDIDATO"))
            party_abbr = _clean_tse(row.get("SG_PARTIDO")) or "S/P"
            party_name = _clean_tse(row.get("NM_PARTIDO"))
            party_num = _clean_tse(row.get("NR_PARTIDO"))
            el_type = _clean_tse(row.get("NM_TIPO_ELEICAO")) or ELECTION_META.get(year, {}).get("label")
            status = _clean_tse(row.get("DS_SITUACAO_CANDIDATURA")) or "APTA"
            status_det = _clean_tse(row.get("DS_DETALHE_SITUACAO_CAND")) or "REGULAR"
            result = _clean_tse(row.get("DS_SIT_TOT_TURNO")) or "CONCORRENDO"
            gender = _clean_tse(row.get("DS_GENERO"))
            edu = _clean_tse(row.get("DS_GRAU_INSTRUCAO"))
            marital = _clean_tse(row.get("DS_ESTADO_CIVIL"))
            race = _clean_tse(row.get("DS_COR_RACA"))
            occ = _clean_tse(row.get("DS_OCUPACAO"))

            person_id = _resolve_or_create_person(
                con,
                cpf=cpf,
                voter_id=voter_id,
                full_name=full_name,
                ts=ts,
            )

            verify_url = (
                f"https://divulgacandcontas.tse.jus.br/divulga/#/candidato/{year}/{eid}/{TSE_UE_CODE}/{sq_cand}"
            )
            payload_obj = {
                "ANO_ELEICAO": year,
                "SG_UE": TSE_UE_CODE,
                "NM_UE": MUNICIPIO_NOME,
                "SQ_CANDIDATO": sq_cand,
                "NM_URNA_CANDIDATO": ballot_name,
                "NM_CANDIDATO": full_name,
                "DS_CARGO": office,
                "SG_PARTIDO": party_abbr,
                "NR_CANDIDATO": cnum,
                "DS_SIT_TOT_TURNO": result,
            }
            aid, sha = register_audit_manifest(
                con,
                source_agency="TSE",
                endpoint_or_url=verify_url,
                entity_type="candidatura",
                external_record_id=f"{year}:{sq_cand}",
                payload=payload_obj,
                http_status=200,
                is_seed_demo=0,
                collected_at_utc=ts,
            )

            con.execute(
                """
                INSERT INTO politician_history (
                    person_id, cpf, cpf_trusted, voter_id, ballot_name, full_name,
                    normalized_name, tse_candidacy_id, year, election_type, round,
                    office, candidate_number, party_abbr, party_name, party_number,
                    state, electoral_unit, municipality, candidacy_status,
                    candidacy_status_detail, result, gender, education,
                    marital_status, race, occupation, provenance_id,
                    audit_manifest_id, payload_sha256, official_verify_url, collected_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SP', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(year, tse_candidacy_id, round) WHERE tse_candidacy_id IS NOT NULL DO UPDATE SET
                    ballot_name = excluded.ballot_name,
                    full_name = excluded.full_name,
                    party_abbr = excluded.party_abbr,
                    result = excluded.result,
                    candidacy_status = excluded.candidacy_status,
                    audit_manifest_id = excluded.audit_manifest_id,
                    payload_sha256 = excluded.payload_sha256,
                    official_verify_url = excluded.official_verify_url,
                    collected_at = excluded.collected_at
                """,
                (
                    person_id, cpf, 1 if cpf else 0, voter_id, ballot_name, full_name,
                    full_name, sq_cand, year, el_type, rnd, office, cnum,
                    party_abbr, party_name, party_num, TSE_UE_CODE, MUNICIPIO_NOME,
                    status, status_det, result, gender, edu, marital, race, occ,
                    parse_id, aid, sha, verify_url, ts,
                ),
            )
            year_count += 1
            total_ingested += 1

        counts_by_year[str(year)] = year_count

    con.commit()
    return {
        "source": "TSE Dados Abertos (Embu-Guaçu 64033 · 2016, 2020, 2024)",
        "status": "success",
        "total_candidacies_ingested": total_ingested,
        "years_breakdown": counts_by_year,
    }
