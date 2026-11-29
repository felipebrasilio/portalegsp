"""Pacote de sanitização binária e remoção de metadados (EXIF/GPS/XMP/IPTC) para proteção OpSec."""

from __future__ import annotations

from .exif_scrubber import sanitize_attachment_bytes, scrub_file, verify_no_exif_or_gps

__all__ = [
    "sanitize_attachment_bytes",
    "scrub_file",
    "verify_no_exif_or_gps",
]

