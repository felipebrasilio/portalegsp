import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  HeartHandshake,
  ShieldAlert,
} from "lucide-react";
import { OfficialSourceBadge } from "@/components/official-source-badge";
import { ShareExportBar } from "@/components/share-export-bar";
import { getInvestigativeStories } from "@/lib/queries-extra";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const story = getInvestigativeStories().find((s) => s.slug === slug);
  if (!story) {
    return { title: "Reportagem — Transparência Embu-Guaçu/SP" };
  }
  return {
    title: `${story.title} — Transparência Embu-Guaçu/SP`,
    description: story.lead,
    openGraph: {
      title: story.title,
      description: story.lead,
      type: "article",
    },
  };
}

export default async function InvestigativeStoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const stories = getInvestigativeStories();
  const story = stories.find((s) => s.slug === slug);

  if (!story) {
    notFound();
  }

  const otherStories = stories.filter((s) => s.slug !== slug);
  const badgeClasses: Record<typeof story.badgeVariant, string> = {
    red: "badge-pill--red",
    gold: "badge-pill--gold",
    green: "badge-pill--green",
    accent: "badge-pill--accent",
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-[#a1a1aa] hover:text-[#fafafa]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar para as 5 Reportagens Investigativas
        </Link>
        <ShareExportBar
          title={story.slug}
          shareText={`Reportagem Especial Embu-Guaçu/SP: ${story.title} — ${story.lead}`}
        />
      </div>

      <article className="card-surface overflow-hidden">
        <div className="hacker-grid-bg border-b border-[#27272a] bg-[#0b0b0e] p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mono-num text-[11px] font-semibold text-[#a78bfa]">
              {story.kicker}
            </span>
            <span className={`badge-pill ${badgeClasses[story.badgeVariant]}`}>
              {story.attentionBadge}
            </span>
            <span className="badge-pill">{story.readTime}</span>
          </div>

          <h1 className="mt-3 text-2xl font-bold leading-tight tracking-tight text-[#fafafa] sm:text-3xl">
            {story.title}
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-[#d4d4d8] sm:text-base">{story.lead}</p>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#27272a] bg-[#131317] p-4">
            <div>
              <div className="text-[11px] uppercase tracking-wide text-[#71717a]">
                {story.headlineStatLabel}
              </div>
              <div className="mono-num text-xl font-bold text-[#22c55e]">
                {story.headlineStatValue}
              </div>
            </div>

            <Link
              href={story.relatedHref}
              className="inline-flex items-center gap-2 rounded-lg bg-[#8b5cf6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#7c3aed]"
            >
              {story.relatedCta}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="space-y-6 p-6 sm:p-8">
          {/* O que você precisa saber em 30 segundos */}
          <section className="rounded-xl border border-[#27272a] bg-[#0b0b0e] p-5">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#a78bfa]">
              <BookOpen className="h-4 w-4" />
              Resumo em Pontos-Chave
            </div>
            <ul className="space-y-2.5 text-sm text-[#e4e4e7]">
              {story.highlights.map((hl, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#22c55e]" />
                  <span>{hl}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Blocos da Reportagem Investigativa */}
          <div className="space-y-6">
            {story.sections.map((sec, i) => (
              <section key={i} className="space-y-2">
                <h2 className="text-lg font-semibold text-[#fafafa]">{sec.heading}</h2>
                <p className="text-sm leading-relaxed text-[#d4d4d8]">{sec.body}</p>
              </section>
            ))}
          </div>

          {/* Nota de Conferência Oficial */}
          <section className="border-t border-[#27272a] pt-5">
            <div className="mb-2 text-xs font-semibold text-[#fafafa]">
              Comprove Você Mesmo na Fonte Pública Original
            </div>
            <OfficialSourceBadge
              agency={story.officialSourceName}
              verifyUrl={story.officialSourceUrl}
              sha256={story.sampleSha256}
              isSeedDemo={0}
            />
          </section>
        </div>
      </article>

      {/* Chamada Final de Participação Cidadã */}
      <section
        className={`grid grid-cols-1 gap-4 ${
          process.env.NEXT_PUBLIC_DONATIONS_ENABLED === "true" ? "sm:grid-cols-2" : ""
        }`}
      >
        <Link
          href="/denuncias"
          className="card-surface flex items-center justify-between gap-3 p-4 transition-colors hover:border-[#ef4444]/60"
        >
          <div className="flex items-center gap-3">
            <ShieldAlert className="h-5 w-5 shrink-0 text-[#ef4444]" />
            <div>
              <div className="text-sm font-semibold text-[#fafafa]">Tem algum documento sobre este tema?</div>
              <div className="text-xs text-[#a1a1aa]">Envie sua denúncia de forma 100% anônima</div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-[#ef4444]" />
        </Link>

        {process.env.NEXT_PUBLIC_DONATIONS_ENABLED === "true" && (
          <Link
            href="/apoio"
            className="card-surface flex items-center justify-between gap-3 p-4 transition-colors hover:border-[#22c55e]/60"
          >
            <div className="flex items-center gap-3">
              <HeartHandshake className="h-5 w-5 shrink-0 text-[#22c55e]" />
              <div>
                <div className="text-sm font-semibold text-[#fafafa]">Fortaleça novas apurações</div>
                <div className="text-xs text-[#a1a1aa]">Contribua a partir de R$ 10,00 via Pix</div>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#22c55e]" />
          </Link>
        )}
      </section>

      {/* Outras Apurações */}
      <section className="space-y-3 pt-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-[#a1a1aa]">
          Continue Lendo Outras Investigações
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {otherStories.map((os) => (
            <Link
              key={os.slug}
              href={`/materias/${os.slug}`}
              className="card-surface p-4 transition-colors hover:border-[#8b5cf6]/50"
            >
              <div className="mono-num text-[10px] text-[#a78bfa]">{os.kicker}</div>
              <div className="mt-1 text-sm font-semibold text-[#fafafa]">{os.title}</div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

