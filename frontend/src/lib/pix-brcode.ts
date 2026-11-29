/**
 * Gerador local de Código Pix (EMVCo BRCode / Padrão Banco Central do Brasil)
 * compatível com qualquer chave Pix (incluindo chaves aleatórias EVP do conta.vc).
 * Sem chamadas externas ou exposição de dados de doadores.
 */

export const MIN_DONATION_BRL = 10;

export interface PixBrCodeParams {
  pixKey: string;
  merchantName: string;
  merchantCity: string;
  amountBrl: number;
  description?: string;
  txid?: string;
}

function stripDiacritics(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "");
}

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, "0");
  return `${id}${len}${value}`;
}

function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function normalizePixAmount(value: number): number {
  if (!Number.isFinite(value) || value < MIN_DONATION_BRL) {
    return MIN_DONATION_BRL;
  }
  return Math.round(value * 100) / 100;
}

export function generatePixBrCode(params: PixBrCodeParams): {
  payload: string;
  normalizedAmount: number;
} {
  const amount = normalizePixAmount(params.amountBrl);
  const key = params.pixKey.trim();
  const name = stripDiacritics(params.merchantName).toUpperCase().trim().slice(0, 25) || "EMBU GUACU PORTAL";
  const city = stripDiacritics(params.merchantCity).toUpperCase().trim().slice(0, 15) || "EMBU-GUACU";

  let mai = tlv("00", "BR.GOV.BCB.PIX") + tlv("01", key.slice(0, 77));
  if (params.description) {
    const cleanDesc = stripDiacritics(params.description).trim();
    const maxDescLen = Math.max(0, 99 - mai.length - 4);
    if (cleanDesc && maxDescLen >= 4) {
      mai += tlv("02", cleanDesc.slice(0, maxDescLen));
    }
  }

  const rawTxid = (params.txid || "EGCONTROLESOCIAL")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 25);
  const txid = rawTxid.length > 0 ? rawTxid : "***";

  const body =
    tlv("00", "01") +
    tlv("01", "11") +
    tlv("26", mai) +
    tlv("52", "0000") +
    tlv("53", "986") +
    tlv("54", amount.toFixed(2)) +
    tlv("58", "BR") +
    tlv("59", name) +
    tlv("60", city) +
    tlv("62", tlv("05", txid)) +
    "6304";

  return {
    payload: body + crc16Ccitt(body),
    normalizedAmount: amount,
  };
}

