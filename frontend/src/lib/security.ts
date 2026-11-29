import crypto from "node:crypto";

const HTML_TAGS_RE = /<[^>]*>/g;
const WINDOWS_PATH_RE = /\b[A-Za-z]:\\[^\s"'<>|]+/g;
const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Sanitiza texto livre contra XSS, caracteres de controle e vazamento acidental de caminhos locais (ex: D:\...).
 */
export function sanitizeUserText(input: unknown, maxLength = 4000): string {
  if (typeof input !== "string") return "";
  return input
    .replace(CONTROL_CHARS_RE, "")
    .replace(HTML_TAGS_RE, "")
    .replace(WINDOWS_PATH_RE, "[CAMINHO_LOCAL_OMITIDO]")
    .trim()
    .slice(0, maxLength);
}

/**
 * Garante que mensagens de erro nunca exponham caminhos locais do servidor (D:\... ou C:\...).
 */
export function redactServerPaths(message: string): string {
  return message.replace(WINDOWS_PATH_RE, "[PATH_REDACTED]");
}

export function generateProtocolCode(): string {
  const bytes = crypto.randomBytes(6).toString("hex").toUpperCase();
  return `EG-${bytes.slice(0, 4)}-${bytes.slice(4, 8)}-${bytes.slice(8, 12)}`;
}

export function sha256Buffer(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export function detectMagicMime(buf: Buffer): { mime: string; ext: string } {
  if (buf.length < 8) {
    throw new Error("Arquivo inválido ou vazio.");
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: "image/jpeg", ext: ".jpg" };
  }
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mime: "image/png", ext: ".png" };
  }
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mime: "image/webp", ext: ".webp" };
  }
  if (buf.subarray(0, 5).toString("ascii") === "%PDF-") {
    return { mime: "application/pdf", ext: ".pdf" };
  }
  throw new Error("Formato não suportado. Use apenas JPEG, PNG, WEBP ou PDF.");
}

/**
 * Remove binariamente todos os segmentos APP1..APP15 (EXIF, GPS, XMP, IPTC, ICC) e COM de um JPEG em memória.
 */
export function stripJpegSegmentsInMemory(buf: Buffer): Buffer {
  const chunks: Buffer[] = [Buffer.from([0xff, 0xd8])];
  let i = 2;
  const n = buf.length;

  while (i < n) {
    if (buf[i] !== 0xff) {
      chunks.push(buf.subarray(i));
      break;
    }
    while (i < n && buf[i] === 0xff) i++;
    if (i >= n) break;
    const marker = buf[i];
    i++;

    if (marker === 0xd9) {
      chunks.push(Buffer.from([0xff, 0xd9]));
      break;
    }
    if (marker === 0xda) {
      if (i + 2 > n) break;
      const segLen = buf.readUInt16BE(i);
      chunks.push(Buffer.from([0xff, 0xda]));
      chunks.push(buf.subarray(i, i + segLen));
      chunks.push(buf.subarray(i + segLen));
      break;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      chunks.push(Buffer.from([0xff, marker]));
      continue;
    }
    if (i + 2 > n) break;
    const segLen = buf.readUInt16BE(i);
    if (segLen < 2 || i + segLen > n) break;

    if ((marker >= 0xe1 && marker <= 0xef) || marker === 0xfe) {
      i += segLen;
      continue;
    }
    chunks.push(Buffer.from([0xff, marker]));
    chunks.push(buf.subarray(i, i + segLen));
    i += segLen;
  }

  return Buffer.concat(chunks);
}

/**
 * Remove chunks de metadados (eXIf, tEXt, zTXt, iTXt, tIME) de um PNG em memória.
 */
export function stripPngChunksInMemory(buf: Buffer): Buffer {
  const sig = buf.subarray(0, 8);
  const chunks: Buffer[] = [sig];
  let i = 8;
  const n = buf.length;
  const forbidden = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);

  while (i + 8 <= n) {
    const len = buf.readUInt32BE(i);
    const type = buf.subarray(i + 4, i + 8).toString("ascii");
    const end = i + 8 + len + 4;
    if (end > n) break;
    if (!forbidden.has(type)) {
      chunks.push(buf.subarray(i, end));
    }
    i = end;
    if (type === "IEND") break;
  }
  return Buffer.concat(chunks);
}

export function verifyCleanBuffer(buf: Buffer, mime: string): boolean {
  if (mime === "image/jpeg") {
    if (buf.includes(Buffer.from("Exif\0\0")) || buf.includes(Buffer.from("http://ns.adobe.com/xap"))) {
      return false;
    }
  } else if (mime === "image/png") {
    for (const tag of ["eXIf", "tEXt", "iTXt", "zTXt"]) {
      if (buf.includes(Buffer.from(tag))) return false;
    }
  }
  return true;
}

