"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowUp,
  Building2,
  Coins,
  FileSearch,
  HeartHandshake,
  Landmark,
  LayoutDashboard,
  Menu,
  Network,
  Radio,
  Scale,
  Search,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";
import type { KpisSummary } from "@/lib/queries-eg";

interface SearchResultItem {
  type: string;
  title: string;
  subtitle: string;
  href: string;
}

export function AppShell({
  kpis,
  children,
}: {
  kpis: KpisSummary;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const totalRedFlags =
    kpis.redflags_doador_fornecedor +
    kpis.redflags_fornecedor_sancionado +
    kpis.redflags_concentracao +
    kpis.redflags_socios_comum;

  const totalCamara = kpis.total_leis_aprovadas + kpis.total_projetos_e_materias;

  function goToHomePage(e?: React.MouseEvent) {
    if (e) e.preventDefault();
    setMobileOpen(false);
    setPaletteOpen(false);
    if (pathname === "/") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      router.push("/");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 340);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!paletteOpen) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
        const json = (await res.json()) as { results?: SearchResultItem[] };
        setResults(json.results ?? []);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery, paletteOpen]);

  const navPrimary = [
    { href: "/", label: "Início e Reportagens", icon: LayoutDashboard },
    { href: "/buscar", label: "Busca Unificada & Bairros", icon: Search },
    {
      href: "/politicos",
      label: "Prefeitos, Secretários e Vereadores",
      icon: Users,
      count: kpis.total_politicos_locais,
    },
    {
      href: "/camara",
      label: "Leis e Projetos da Câmara",
      icon: Landmark,
      count: totalCamara,
    },
    {
      href: "/dinheiro-que-chegou",
      label: "Dinheiro que Chegou",
      icon: Coins,
      count: kpis.total_planos_dinheiro_chegou,
    },
    {
      href: "/despesas-contratos",
      label: "Gastos e Contratos",
      icon: Building2,
      count: kpis.total_contratos_municipais,
    },
    { href: "/grafo", label: "Mapa de Conexões", icon: Network },
  ];

  const navAudit = [
    {
      href: "/red-flags",
      label: "Alertas de Atenção",
      icon: AlertTriangle,
      count: totalRedFlags,
      alert: true,
    },
  ];

  const donationsEnabled = process.env.NEXT_PUBLIC_DONATIONS_ENABLED === "true";

  const allNavItems = [
    ...navPrimary,
    ...navAudit,
    { href: "/denuncias", label: "Enviar Denúncia Anônima", icon: ShieldAlert },
    ...(donationsEnabled
      ? [{ href: "/apoio", label: "Apoiar o Portal via Pix", icon: HeartHandshake }]
      : []),
  ];

  const currentTitle =
    pathname.startsWith("/materias")
      ? "Matéria Investigativa"
      : allNavItems.find((item) =>
          item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
        )?.label ?? "Transparência Cidadã";

  return (
    <div className="relative min-h-screen bg-[#07080c] text-[#f8fafc] lg:flex">
      {/* Camada de Fundo Meio Fosca + Grade Sutil Investigativa */}
      <div className="ambient-backdrop hacker-grid-bg" aria-hidden="true" />

      {/* Mobile Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/75 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar Estilo Relatório CNN Fosco */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 shrink-0 flex-col border-r border-white/10 bg-[#0a0c12]/90 backdrop-blur-xl transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          <Link
            href="/"
            onClick={goToHomePage}
            className="flex min-w-0 items-center gap-2.5 rounded-lg p-1 transition-colors hover:bg-white/5"
            title="Voltar para a Página Inicial"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-[#dc2626] to-[#991b1b] text-xs font-black tracking-tight text-white shadow-[0_0_16px_rgba(220,38,38,0.45)]">
              EG
            </span>
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5 text-sm font-bold tracking-tight text-[#f8fafc]">
                <span>Transparência EG</span>
              </div>
              <div className="truncate text-[10px] font-medium text-[#94a3b8]">
                Embu-Guaçu · Auditoria Cidadã
              </div>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border border-white/10 bg-white/5 text-[#cbd5e1] hover:border-[#dc2626]/60 hover:text-white"
            title="Busca rápida (Ctrl + K)"
            aria-label="Abrir busca rápida"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4" aria-label="Navegação principal">
          <div className="space-y-1">
            <div className="px-2.5 pb-1 text-[10px] font-bold tracking-widest uppercase text-[#64748b]">
              Editorias de Fiscalização
            </div>
            {navPrimary.map((item) => {
              const Icon = item.icon;
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center justify-between rounded-lg border-l-2 px-2.5 py-2.5 text-[13px] transition-all ${
                    active
                      ? "border-[#dc2626] bg-white/8 font-semibold text-white shadow-inner"
                      : "border-transparent text-[#94a3b8] hover:bg-white/5 hover:text-[#f8fafc]"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? "text-[#ef4444]" : "text-[#64748b]"}`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span className="mono-num ml-2 shrink-0 text-[11px] text-[#64748b]">
                      {item.count.toLocaleString("pt-BR")}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>

          <div className="space-y-1">
            <div className="px-2.5 pb-1 text-[10px] font-bold tracking-widest uppercase text-[#64748b]">
              Investigação & Transparência
            </div>
            {navAudit.map((item) => {
              const Icon = item.icon;
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center justify-between rounded-lg border-l-2 px-2.5 py-2.5 text-[13px] transition-all ${
                    active
                      ? "border-[#dc2626] bg-white/8 font-semibold text-white"
                      : "border-transparent text-[#94a3b8] hover:bg-white/5 hover:text-[#f8fafc]"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`h-4 w-4 ${active ? "text-[#ef4444]" : "text-[#64748b]"}`} />
                    {item.label}
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`mono-num rounded px-1.5 py-0.5 text-[11px] ${
                        item.alert && item.count > 0
                          ? "bg-[#dc2626]/20 font-semibold text-[#fca5a5]"
                          : "text-[#64748b]"
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </Link>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                window.dispatchEvent(new CustomEvent("eg:open-legal-modal"));
              }}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg border-l-2 border-transparent px-2.5 py-2.5 text-left text-[13px] text-[#94a3b8] transition-colors hover:bg-white/5 hover:text-[#f8fafc]"
            >
              <Scale className="h-4 w-4 text-[#64748b]" />
              Direitos e Aviso Legal
            </button>
          </div>
        </nav>

        <div className="border-t border-white/10 bg-black/25 p-3.5 text-[11px] text-[#94a3b8]">
          <div className="flex items-center justify-between">
            <span>Autenticidade Digital</span>
            <span className="mono-num font-semibold text-[#22c55e]">
              {kpis.total_registros_custodia_sha256.toLocaleString("pt-BR")} selos
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[10px] text-[#64748b]">
            <Radio className="h-3 w-3 text-[#dc2626]" />
            <span>Monitoramento Independente · Verificação Aberta</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Barra Superior CNN Investigativa */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2 border-b border-white/10 bg-[#090b10]/80 px-3 backdrop-blur-xl lg:px-7">
          {/* Esquerda: Menu Mobile + Breadcrumb para Início */}
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/15 bg-white/5 text-[#f8fafc] lg:hidden"
              aria-label="Abrir menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="hidden min-w-0 items-center gap-2 text-xs text-[#94a3b8] md:flex">
              <Link
                href="/"
                onClick={goToHomePage}
                className="flex shrink-0 items-center gap-1.5 font-semibold text-[#f8fafc] hover:text-[#ef4444]"
              >
                <span className="h-2 w-2 rounded-full bg-[#dc2626] animate-pulse" />
                <span>Embu-Guaçu/SP</span>
              </Link>
              <span className="text-[#475569]">/</span>
              <span className="truncate font-medium text-[#cbd5e1]">{currentTitle}</span>
            </div>
          </div>

          {/* CENTRO: Botão Vermelho Centralizado "Envie sua Denúncia · 100% Anônima" */}
          <div className="flex shrink-0 items-center justify-center">
            <Link
              href="/denuncias"
              className="btn-denuncia-pulse inline-flex items-center gap-2 rounded-full border border-[#ef4444]/85 bg-gradient-to-r from-[#b91c1c] via-[#dc2626] to-[#ef4444] px-4 py-2 text-xs font-bold tracking-wide text-white hover:brightness-110 sm:px-5"
            >
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span>Envie sua Denúncia</span>
              <span className="hidden rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase sm:inline-block">
                100% Anônima
              </span>
            </Link>
          </div>

          {/* Direita: Doação Pix (quando ativa) + Busca */}
          <div className="flex items-center gap-2">
            {donationsEnabled && (
              <Link
                href="/apoio"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#22c55e]/50 bg-[#22c55e]/15 px-3 py-1.5 text-xs font-semibold text-[#4ade80] hover:bg-[#22c55e]/25"
                title="Ajude a manter esta investigação independente no ar via Pix"
              >
                <HeartHandshake className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden xl:inline">Apoie o Portal · Pix</span>
                <span className="xl:hidden">Doar</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-[#cbd5e1] hover:border-white/30 hover:text-white"
              aria-label="Pesquisar no portal"
            >
              <FileSearch className="h-3.5 w-3.5" />
              <span className="hidden 2xl:inline">Buscar político, lei, empresa…</span>
              <span className="mono-num hidden rounded border border-white/15 bg-black/30 px-1.5 py-0.5 text-[10px] text-[#94a3b8] sm:inline">
                Ctrl+K
              </span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 sm:p-6 lg:p-7">
          <div key={pathname} className="page-transition-in">
            {children}
          </div>
        </main>
      </div>

      {/* Botão Flutuante de Rolagem Suave ao Topo */}
      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="fixed right-5 bottom-5 z-30 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-[#11131b]/90 px-3.5 py-2 text-xs font-semibold text-[#f8fafc] shadow-[0_8px_24px_rgba(0,0,0,0.55)] backdrop-blur-md hover:border-[#dc2626] hover:bg-[#dc2626]"
          aria-label="Voltar ao topo da página"
        >
          <ArrowUp className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Topo</span>
        </button>
      )}

      {/* Command Palette Modal */}
      {paletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/80 p-4 pt-20 backdrop-blur-sm"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="reveal-up w-full max-w-xl overflow-hidden rounded-2xl border border-white/15 bg-[#10121a]/95 shadow-2xl backdrop-blur-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
              <Search className="h-4 w-4 text-[#94a3b8]" />
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && searchQuery.trim().length >= 2) {
                    setPaletteOpen(false);
                    router.push(`/buscar?q=${encodeURIComponent(searchQuery.trim())}`);
                  }
                }}
                placeholder="Busque político, sócio, bairro, lei, projeto, CNPJ ou obra... (Enter p/ busca completa)"
                className="w-full bg-transparent text-sm text-[#f8fafc] placeholder:text-[#64748b] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                className="cursor-pointer rounded p-1 text-[#94a3b8] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2">
              {searching ? (
                <div className="px-3 py-6 text-center text-xs text-[#94a3b8]">
                  Vasculhando documentos públicos de Embu-Guaçu…
                </div>
              ) : searchQuery.trim().length < 2 ? (
                <div className="px-3 py-6 text-center text-xs text-[#94a3b8]">
                  Digite pelo menos 2 letras para procurar em leis, políticos, verbas e contratos.
                </div>
              ) : results.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-[#94a3b8]">
                  Nenhum documento localizado para &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                <div className="space-y-1">
                  {results.map((r, i) => (
                    <Link
                      key={`${r.href}-${i}`}
                      href={r.href}
                      onClick={() => setPaletteOpen(false)}
                      className="flex items-center justify-between rounded-lg px-3 py-2 text-xs hover:bg-white/8"
                    >
                      <div className="min-w-0 pr-3">
                        <div className="truncate font-medium text-[#f8fafc]">{r.title}</div>
                        <div className="truncate text-[11px] text-[#94a3b8]">{r.subtitle}</div>
                      </div>
                      <span className="shrink-0 rounded border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-[#fca5a5]">
                        {r.type}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
            <div className="flex items-center justify-between border-t border-white/10 bg-black/40 px-4 py-2.5 text-xs">
              <span className="text-[#94a3b8]">Quer cruzar por bairro ou ver todos os documentos?</span>
              <Link
                href={
                  searchQuery.trim().length >= 2
                    ? `/buscar?q=${encodeURIComponent(searchQuery.trim())}`
                    : "/buscar"
                }
                onClick={() => setPaletteOpen(false)}
                className="font-semibold text-[#fca5a5] hover:underline"
              >
                Abrir Busca Unificada (FTS5) →
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
