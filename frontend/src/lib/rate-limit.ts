/**
 * Limitador de taxa global em memória (Zero-Log OpSec):
 * Protege o container contra floods/bots e exaustão de CPU/RAM (512 MB)
 * sem nunca ler, armazenar ou correlacionar endereços IP ou User-Agent.
 */

const buckets = new Map<string, number[]>();

export function checkZeroLogBucket(
  bucketName: string,
  maxRequests: number,
  windowMs = 60_000
): boolean {
  const now = Date.now();
  let list = buckets.get(bucketName);
  if (!list) {
    list = [];
    buckets.set(bucketName, list);
  }

  let cut = 0;
  while (cut < list.length && now - list[cut] > windowMs) {
    cut++;
  }
  if (cut > 0) {
    list.splice(0, cut);
  }

  if (list.length >= maxRequests) {
    return false;
  }

  list.push(now);
  return true;
}

