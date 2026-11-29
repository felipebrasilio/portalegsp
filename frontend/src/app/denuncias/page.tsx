"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  FileCheck2,
  Lock,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";

interface SubmissionReceipt {
  ok: boolean;
  protocol_code: string;
  verification_status: string;
  exif_stripped_verified: boolean;
  attachment_sha256_clean: string | null;
  methods_applied: string[];
  submitted_day_utc: string;
  notice: string;
}

interface LookupResult {
  protocol_code: string;
  category: string;
  title: string;
  verification_status: string;
  exif_stripped_verified: number;
  attachment_sha256_clean: string | null;
  submitted_day_utc: string;
}

export default function DenunciasPage() {
  const [category, setCategory] = useState("irregularidade_licitacao");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [relatedDoc, setRelatedDoc] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null);
  const [copied, setCopied] = useState(false);

  const [protocolInput, setProtocolInput] = useState("");
  const [lookupResult, setLookupResult] = useState<LookupResult | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [stats, setStats] = useState<{
    total_received: number;
    pending_verification: number;
    confirmed_official: number;
  } | null>(null);

  useEffect(() => {
    fetch("/api/denuncias")
      .then((r) => r.json())
      .then((d) => {
        if (d.stats) setStats(d.stats);
      })
      .catch(() => {});
  }, [receipt]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setReceipt(null);
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("category", category);
      formData.append("title", title);
      formData.append("description", description);
      formData.append("related_cnpj_or_contract", relatedDoc);
      if (file) {
        formData.append("attachment", file);
      }

      const res = await fetch("/api/denuncias", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || "Não foi possível registrar a sua denúncia.");
      } else {
        setReceipt(data as SubmissionReceipt);
        setTitle("");
        setDescription("");
        setRelatedDoc("");
        setFile(null);
      }
    } catch {
      setError("Falha ao enviar os dados. Tente novamente em alguns instantes.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setLookupError(null);
    setLookupResult(null);
    const code = protocolInput.trim().toUpperCase();
    if (!code) return;

    try {
      const res = await fetch(`/api/denuncias?protocol=${encodeURIComponent(code)}`);
      const data = await res.json();
      if (!res.ok || !data.found) {
        setLookupError(data.message || "Protocolo não encontrado.");
      } else {
        setLookupResult(data.submission as LookupResult);
      }
    } catch {
      setLookupError("Erro ao consultar protocolo.");
    }
  }

  async function copyProtocol(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge-pill badge-pill--red">Canal 100% Anônimo</span>
          <span className="badge-pill badge-pill--green">Limpeza Automática de Fotos</span>
          <span className="badge-pill">Checagem Documental Obrigatória</span>
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#fafafa]">
          Envie sua Denúncia ou Pista Documental — Embu-Guaçu/SP
        </h1>
        <p className="mt-1 text-sm text-[#a1a1aa]">
          Ajude a apontar obras abandonadas, contratos estranhos ou serviços não entregues sem
          precisar se identificar.
        </p>
      </div>

      {/* Aviso de Regra Editorial */}
      <section className="rounded-xl border border-[#eab308]/40 bg-[#eab308]/8 p-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#eab308]" />
          <div className="space-y-1 text-xs leading-relaxed text-[#d4d4d8]">
            <div className="font-semibold text-[#fafafa]">
              Regra de Responsabilidade: Nenhuma Denúncia Vai ao Ar sem Prova Oficial
            </div>
            <p>
              Para evitar calúnia, fofoca ou perseguição injusta,{" "}
              <strong className="text-[#fafafa]">
                nenhuma mensagem enviada aqui é publicada automaticamente no portal
              </strong>
              . O material fica reservado apenas para nossa equipe localizar o número do processo,
              contrato ou pagamento nos órgãos oficiais (Tribunal de Contas, Portal Nacional de
              Contratações e Diário Oficial).
            </p>
          </div>
        </div>
      </section>

      {/* Garantias ao Cidadão em Linguagem Simples */}
      <section className="kpi-grid grid-cols-1 sm:grid-cols-3">
        <div className="kpi-cell">
          <div className="flex items-center justify-between text-xs text-[#71717a]">
            <span>Sua Privacidade nas Fotos</span>
            <Lock className="h-4 w-4 text-[#22c55e]" />
          </div>
          <div className="mt-1.5 text-sm font-semibold text-[#fafafa]">
            Apagamos dados ocultos do celular
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[#a1a1aa]">
            Toda imagem ou documento anexado passa por uma limpeza automática que apaga local
            (GPS), modelo do aparelho e data original da foto antes de ser guardado.
          </p>
        </div>

        <div className="kpi-cell">
          <div className="flex items-center justify-between text-xs text-[#71717a]">
            <span>Proteção de Identidade</span>
            <ShieldCheck className="h-4 w-4 text-[#a78bfa]" />
          </div>
          <div className="mt-1.5 text-sm font-semibold text-[#fafafa]">
            Sem IP, sem rastreio, sem hora exata
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[#a1a1aa]">
            Não pedimos nome, CPF, telefone nem e-mail. O sistema descarta seu endereço de internet
            e registra apenas o dia do recebimento para impedir qualquer rastreamento.
          </p>
        </div>

        <div className="kpi-cell">
          <div className="flex items-center justify-between text-xs text-[#71717a]">
            <span>Andamento das Pistas</span>
            <ShieldAlert className="h-4 w-4 text-[#eab308]" />
          </div>
          <div className="mono-num mt-1.5 text-xl font-semibold text-[#fafafa]">
            {stats ? stats.total_received : 0} recebida(s)
          </div>
          <p className="mt-1 text-[11px] text-[#a1a1aa]">
            {stats ? `${stats.pending_verification} em análise nos papéis oficiais` : "Carregando…"}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Formulário */}
        <section className="card-surface p-6 lg:col-span-2">
          <h2 className="text-base font-semibold text-[#fafafa]">
            Enviar Pista Documental Anônima
          </h2>
          <p className="mt-0.5 text-xs text-[#a1a1aa]">
            Por segurança, <strong className="text-[#fafafa]">não escreva seu nome nem telefone</strong>{" "}
            no relato. Conte o fato e cite onde comprovar (endereço, empresa ou número do contrato).
          </p>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[#a1a1aa]" htmlFor="den-category">
                  Qual é o tipo de problema?
                </label>
                <select
                  id="den-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-[#27272a] bg-[#0b0b0e] px-3 py-2 text-xs text-[#fafafa] focus:border-[#8b5cf6] focus:outline-none"
                >
                  <option value="irregularidade_licitacao">
                    Compra ou Licitação Suspeita / Direcionada
                  </option>
                  <option value="superfaturamento">
                    Preço Muito Acima do Normal (Superfaturamento)
                  </option>
                  <option value="conflito_interesses">
                    Parente / Sócio Oculto Ligado a Político
                  </option>
                  <option value="empresa_fachada">
                    Empresa de Fachada / Sem Estrutura Real
                  </option>
                  <option value="obra_paralisada">
                    Obra Parada, Mal Feita ou Serviço Não Entregue
                  </option>
                  <option value="outros">Outro Assunto com Prova Documental</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#a1a1aa]" htmlFor="den-doc">
                  Número do Contrato, Empresa ou CNPJ (se souber)
                </label>
                <input
                  id="den-doc"
                  type="text"
                  value={relatedDoc}
                  onChange={(e) => setRelatedDoc(e.target.value)}
                  placeholder="Ex: Contrato 048/2025 ou nome da empresa"
                  className="w-full rounded-lg border border-[#27272a] bg-[#0b0b0e] px-3 py-2 text-xs text-[#fafafa] placeholder:text-[#71717a] focus:border-[#8b5cf6] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#a1a1aa]" htmlFor="den-title">
                Resumo em uma frase *
              </label>
              <input
                id="den-title"
                required
                minLength={5}
                maxLength={160}
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Asfalto cobrado na Rua X nunca foi concluído"
                className="w-full rounded-lg border border-[#27272a] bg-[#0b0b0e] px-3 py-2 text-xs text-[#fafafa] placeholder:text-[#71717a] focus:border-[#8b5cf6] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#a1a1aa]" htmlFor="den-desc">
                Explique o que aconteceu e onde conferir nos documentos públicos *
              </label>
              <textarea
                id="den-desc"
                required
                minLength={15}
                maxLength={4000}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Conte os detalhes objetivos: endereço, datas aproximadas, placa de obra ou documento onde o gasto aparece..."
                className="w-full rounded-lg border border-[#27272a] bg-[#0b0b0e] p-3 text-xs text-[#fafafa] placeholder:text-[#71717a] focus:border-[#8b5cf6] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#a1a1aa]" htmlFor="den-file">
                Foto ou Documento Comprobatório (JPG, PNG, WEBP ou PDF — até 15 MB)
              </label>
              <div className="flex items-center gap-3 rounded-lg border border-dashed border-[#3f3f46] bg-[#0b0b0e] p-3">
                <Upload className="h-4 w-4 shrink-0 text-[#a78bfa]" />
                <input
                  id="den-file"
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="w-full text-xs text-[#a1a1aa] file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-[#1c1c22] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#fafafa]"
                />
              </div>
              <p className="mt-1 text-[11px] text-[#71717a]">
                O nome original do arquivo é descartado e todas as informações invisíveis da câmera
                (localização e aparelho) são apagadas antes de salvar.
              </p>
            </div>

            {error && (
              <div className="rounded-lg border border-[#ef4444]/40 bg-[#ef4444]/10 p-3 text-xs text-[#ef4444]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-denuncia-pulse inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#dc2626] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#b91c1c] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? "Limpando dados da foto e registrando…" : "Enviar Denúncia 100% Anônima"}
            </button>
          </form>

          {/* Recibo de Protocolo Anônimo */}
          {receipt && (
            <div className="mt-6 rounded-xl border border-[#22c55e]/45 bg-[#22c55e]/8 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#22c55e]">
                  <FileCheck2 className="h-4 w-4" />
                  Denúncia Recebida com Segurança (Em Checagem Oficial)
                </div>
                <span className="badge-pill badge-pill--green">Dados de Foto Limpos</span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-xs text-[#a1a1aa]">Anote seu código para acompanhar depois:</span>
                <code className="mono-num rounded bg-[#09090b] px-2.5 py-1 text-xs font-bold text-[#fafafa]">
                  {receipt.protocol_code}
                </code>
                <button
                  type="button"
                  onClick={() => copyProtocol(receipt.protocol_code)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#27272a] bg-[#131317] px-2 py-1 text-[11px] text-[#d4d4d8]"
                >
                  {copied ? <Check className="h-3 w-3 text-[#22c55e]" /> : <Copy className="h-3 w-3" />}
                  {copied ? "Copiado" : "Copiar"}
                </button>
              </div>

              {receipt.attachment_sha256_clean && (
                <div className="mt-2 text-[11px] text-[#a1a1aa]">
                  <div>
                    Código de integridade do anexo limpo:{" "}
                    <span className="mono-num text-[#fafafa]">
                      {receipt.attachment_sha256_clean}
                    </span>
                  </div>
                </div>
              )}

              <p className="mt-2 text-[11px] text-[#a1a1aa]">{receipt.notice}</p>
            </div>
          )}
        </section>

        {/* Consulta de Protocolo */}
        <aside className="card-surface flex flex-col justify-between p-5">
          <div>
            <h2 className="text-base font-semibold text-[#fafafa]">Acompanhar Meu Protocolo</h2>
            <p className="mt-1 text-xs text-[#a1a1aa]">
              Digite o código anônimo que apareceu na tela após o envio para saber em que pé está a
              verificação nos documentos oficiais.
            </p>

            <form onSubmit={handleLookup} className="mt-4 space-y-2.5">
              <input
                type="text"
                value={protocolInput}
                onChange={(e) => setProtocolInput(e.target.value)}
                placeholder="Ex: EG-A1B2-C3D4-E5F6"
                className="mono-num w-full rounded-lg border border-[#27272a] bg-[#0b0b0e] px-3 py-2 text-xs text-[#fafafa] placeholder:text-[#71717a] focus:border-[#8b5cf6] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#3f3f46] bg-[#18181b] px-3 py-2 text-xs font-medium text-[#fafafa] hover:border-[#8b5cf6]"
              >
                <Search className="h-3.5 w-3.5" />
                Consultar Status
              </button>
            </form>

            {lookupError && (
              <div className="mt-3 rounded-lg border border-[#ef4444]/40 bg-[#ef4444]/10 p-3 text-xs text-[#ef4444]">
                {lookupError}
              </div>
            )}

            {lookupResult && (
              <div className="mt-4 space-y-2 rounded-lg border border-[#27272a] bg-[#0b0b0e] p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="mono-num font-semibold text-[#a78bfa]">
                    {lookupResult.protocol_code}
                  </span>
                  <span className="mono-num text-[11px] text-[#71717a]">
                    {lookupResult.submitted_day_utc}
                  </span>
                </div>
                <div className="font-medium text-[#fafafa]">{lookupResult.title}</div>
                <div>
                  <span className="text-[#71717a]">Situação: </span>
                  <span className="badge-pill badge-pill--gold">
                    {lookupResult.verification_status}
                  </span>
                </div>
                {lookupResult.attachment_sha256_clean && (
                  <div className="mono-num break-all text-[10px] text-[#22c55e]">
                    Anexo verificado: {lookupResult.attachment_sha256_clean}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="mt-6 border-t border-[#27272a] pt-4 text-[11px] leading-relaxed text-[#a1a1aa]">
            <strong className="text-[#fafafa]">Compromisso com a Verdade:</strong> denúncias sem
            comprovação em documento oficial permanecem internas e jamais são publicadas.
          </div>
        </aside>
      </div>
    </div>
  );
}
