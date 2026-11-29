"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  HeartHandshake,
  QrCode,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  MIN_DONATION_BRL,
  generatePixBrCode,
  normalizePixAmount,
} from "@/lib/pix-brcode";

interface PixSupportClientProps {
  pixKey: string;
  recipientName: string;
  recipientCity: string;
  description: string;
}

const PRESET_AMOUNTS = [10, 20, 50, 100];

function formatReais(val: number): string {
  return val.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function PixSupportClient({
  pixKey,
  recipientName,
  recipientCity,
  description,
}: PixSupportClientProps) {
  const [amountInput, setAmountInput] = useState<string>("10");
  const [belowMinWarning, setBelowMinWarning] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [thankYouMode, setThankYouMode] = useState(false);

  const numericAmount = useMemo(() => {
    const parsed = Number(amountInput.replace(",", "."));
    return normalizePixAmount(parsed);
  }, [amountInput]);

  const { payload: pixCopiaECola } = useMemo(
    () =>
      generatePixBrCode({
        pixKey,
        merchantName: recipientName,
        merchantCity: recipientCity,
        amountBrl: numericAmount,
        description,
        txid: `EGAPOIO${Math.round(numericAmount)}`,
      }),
    [pixKey, recipientName, recipientCity, numericAmount, description]
  );

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(pixCopiaECola, {
      width: 240,
      margin: 2,
      color: { dark: "#09090b", light: "#fafafa" },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pixCopiaECola]);

  function handleAmountChange(raw: string) {
    const sanitized = raw.replace(/[^0-9.,]/g, "");
    setAmountInput(sanitized);
    const parsed = Number(sanitized.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed < MIN_DONATION_BRL) {
      setBelowMinWarning(true);
    } else {
      setBelowMinWarning(false);
    }
  }

  function handleAmountBlur() {
    const parsed = Number(amountInput.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed < MIN_DONATION_BRL) {
      setAmountInput(String(MIN_DONATION_BRL));
      setBelowMinWarning(false);
    } else {
      const clamped = normalizePixAmount(parsed);
      setAmountInput(String(clamped));
      setBelowMinWarning(false);
    }
  }

  async function copyText(value: string, target: "code" | "key") {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      if (target === "code") {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      } else {
        setCopiedKey(true);
        setTimeout(() => setCopiedKey(false), 2000);
      }
    } catch {
      // Clipboard fallback ignored
    }
  }

  const isPlaceholderKey = pixKey.includes("CONFIGURE-SUA-CHAVE");

  if (thankYouMode) {
    return (
      <section className="reveal-up mx-auto max-w-2xl overflow-hidden rounded-2xl border border-[#22c55e]/50 bg-gradient-to-br from-[#0d1f15] via-[#131317] to-[#131317] p-6 sm:p-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#22c55e]/50 bg-[#22c55e]/15 text-[#22c55e]">
          <CheckCircle2 className="h-6 w-6" />
        </div>

        <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#22c55e]/40 bg-[#22c55e]/10 px-3 py-1 text-[11px] font-semibold text-[#22c55e]">
          <Sparkles className="h-3 w-3" />
          APOIO REGISTRADO POR VOCÊ · EMBU-GUAÇU/SP
        </div>

        <h2 className="mt-3 text-2xl font-bold tracking-tight text-[#fafafa]">
          Muito obrigado por defender a verdade pública em Embu-Guaçu!
        </h2>

        <p className="mt-3 text-sm leading-relaxed text-[#d4d4d8]">
          Seu apoio de <strong className="text-[#22c55e]">{formatReais(numericAmount)}</strong>{" "}
          mantém este portal longe de favores políticos, garante os servidores no ar 24 horas por dia
          e financia o cruzamento independente de contratos, emendas federais e projetos da Câmara.
        </p>

        <div className="mt-4 rounded-xl border border-[#27272a] bg-[#0b0b0e] p-4 text-xs leading-relaxed text-[#a1a1aa]">
          Quando poucos financiam uma ferramenta pública, eles mandam nela. Quando muitos cidadãos
          contribuem com um pouco via Pix, ninguém consegue calar ou derrubar a investigação.
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/#investigacoes"
            className="inline-flex items-center gap-2 rounded-xl bg-[#8b5cf6] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#7c3aed]"
          >
            Ler as 5 Reportagens Investigativas
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => setThankYouMode(false)}
            className="cursor-pointer rounded-xl border border-[#3f3f46] bg-[#18181b] px-4 py-2.5 text-xs font-medium text-[#d4d4d8] hover:text-[#fafafa]"
          >
            Fazer outra contribuição
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
      {/* Coluna Esquerda: Argumento Persuasivo + Escolha de Valor */}
      <section className="card-surface space-y-5 p-6 lg:col-span-3">
        <div>
          <span className="badge-pill badge-pill--green">
            Transparência 100% Independente · Pix via conta.vc
          </span>
          <h2 className="mt-2.5 text-xl font-bold text-[#fafafa]">
            Quem paga a conta do portal define quem ele fiscaliza
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[#d4d4d8]">
            Este projeto não recebe um centavo de verba publicitária da Prefeitura, da Câmara nem de
            partidos políticos. Cada real enviado por cidadãos comuns paga diretamente os servidores,
            o armazenamento seguro dos arquivos oficiais e novas apurações investigativas na cidade.
          </p>
        </div>

        <div className="space-y-3 rounded-xl border border-[#27272a] bg-[#0b0b0e] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="pix-amount" className="text-xs font-semibold text-[#fafafa]">
              Escolha ou digite o valor do apoio (mínimo obrigatório: R$ 10,00)
            </label>
            <span className="mono-num text-xs font-bold text-[#22c55e]">
              Selecionado: {formatReais(numericAmount)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PRESET_AMOUNTS.map((val) => {
              const selected = Math.abs(numericAmount - val) < 0.01;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    setAmountInput(String(val));
                    setBelowMinWarning(false);
                  }}
                  className={`mono-num cursor-pointer rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                    selected
                      ? "border-[#22c55e] bg-[#22c55e]/15 text-[#22c55e]"
                      : "border-[#27272a] bg-[#131317] text-[#d4d4d8] hover:border-[#3f3f46]"
                  }`}
                >
                  {formatReais(val)}
                </button>
              );
            })}
          </div>

          <div>
            <div className="relative mt-2">
              <span className="pointer-events-none absolute top-2.5 left-3.5 text-xs font-semibold text-[#a1a1aa]">
                R$
              </span>
              <input
                id="pix-amount"
                type="number"
                inputMode="decimal"
                min={MIN_DONATION_BRL}
                step="1"
                value={amountInput}
                onChange={(e) => handleAmountChange(e.target.value)}
                onBlur={handleAmountBlur}
                className="mono-num w-full rounded-lg border border-[#3f3f46] bg-[#131317] py-2.5 pr-4 pl-10 text-sm font-semibold text-[#fafafa] focus:border-[#22c55e] focus:outline-none"
              />
            </div>
            {belowMinWarning ? (
              <p className="mt-1.5 text-[11px] font-medium text-[#eab308]">
                O valor mínimo padrão é R$ 10,00 (valores menores são ajustados automaticamente para
                R$ 10,00).
              </p>
            ) : (
              <p className="mt-1.5 text-[11px] text-[#71717a]">
                Doação mínima padrão: R$ 10,00. Você pode manter R$ 10,00 ou contribuir com qualquer
                quantia acima disso.
              </p>
            )}
          </div>
        </div>

        <div className="space-y-2 rounded-xl border border-dashed border-[#3f3f46] bg-[#0b0b0e] p-4 text-xs text-[#a1a1aa]">
          <div className="flex items-center gap-2 font-semibold text-[#fafafa]">
            <ShieldCheck className="h-4 w-4 text-[#22c55e]" />
            Por que usamos chave aleatória no conta.vc?
          </div>
          <p className="leading-relaxed">
            O recebimento em reais é processado pelo sistema bancário instantâneo via{" "}
            <strong className="text-[#fafafa]">conta.vc</strong> com chave aleatória de proteção,
            evitando exposição de telefone ou e-mail pessoal na página pública.
          </p>
        </div>

        {isPlaceholderKey && (
          <div className="rounded-lg border border-[#eab308]/40 bg-[#eab308]/10 p-3 text-xs text-[#eab308]">
            Aviso de configuração: cadastre a chave aleatória (EVP) da sua conta no{" "}
            <span className="mono-num">conta.vc</span> dentro do arquivo{" "}
            <span className="mono-num">.env.local</span> antes de colocar no ar em produção.
          </div>
        )}
      </section>

      {/* Coluna Direita: QR Code + Chave Pix + Confirmação */}
      <section className="card-surface flex flex-col justify-between p-6 lg:col-span-2">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#fafafa]">
              <QrCode className="h-4 w-4 text-[#22c55e]" />
              QR Code Pix ({formatReais(numericAmount)})
            </span>
            <span className="badge-pill badge-pill--green">Instantâneo</span>
          </div>

          <div className="flex flex-col items-center rounded-xl border border-[#27272a] bg-[#0b0b0e] p-4">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR Code Pix de ${formatReais(numericAmount)}`}
                width={208}
                height={208}
                className="rounded-lg border border-[#27272a]"
              />
            ) : (
              <div className="flex h-52 w-52 items-center justify-center text-xs text-[#71717a]">
                Gerando QR Code Pix…
              </div>
            )}
            <p className="mt-2.5 text-center text-[11px] text-[#a1a1aa]">
              Abra o aplicativo do seu banco, escolha <strong>Pix → Ler QR Code</strong> e confirme o
              valor de <strong className="text-[#22c55e]">{formatReais(numericAmount)}</strong>.
            </p>
          </div>

          <div>
            <div className="mb-1 text-[11px] text-[#71717a]">Código Pix Copia e Cola</div>
            <div className="rounded-lg border border-[#27272a] bg-[#09090b] p-2.5">
              <code className="mono-num block max-h-16 overflow-y-auto break-all text-[10px] text-[#d4d4d8]">
                {pixCopiaECola}
              </code>
            </div>
            <button
              type="button"
              onClick={() => copyText(pixCopiaECola, "code")}
              className="mt-2 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#8b5cf6] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#7c3aed]"
            >
              {copiedCode ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#22c55e]" />
                  Código Pix Copia e Cola copiado!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copiar Pix Copia e Cola ({formatReais(numericAmount)})
                </>
              )}
            </button>
          </div>

          <div>
            <div className="mb-1 text-[11px] text-[#71717a]">Ou copie direto a Chave Pix</div>
            <div className="flex items-center gap-2">
              <code className="mono-num flex-1 truncate rounded-lg border border-[#27272a] bg-[#09090b] px-2.5 py-2 text-[11px] text-[#fafafa]">
                {pixKey}
              </code>
              <button
                type="button"
                onClick={() => copyText(pixKey, "key")}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#3f3f46] bg-[#18181b] px-3 py-2 text-xs font-medium text-[#fafafa] hover:border-[#22c55e]"
              >
                {copiedKey ? <Check className="h-3.5 w-3.5 text-[#22c55e]" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey ? "Copiada" : "Copiar Chave"}
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            handleAmountBlur();
            setThankYouMode(true);
          }}
          className="mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#16a34a] px-4 py-3 text-xs font-semibold text-white transition-colors hover:bg-[#15803d]"
        >
          <HeartHandshake className="h-4 w-4" />
          Já fiz o Pix! Confirmar apoio
        </button>
      </section>
    </div>
  );
}

