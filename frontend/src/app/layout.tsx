import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { LegalConsentModal } from "@/components/legal-consent-modal";
import { AppShell } from "@/components/shell/app-shell";
import { getKpis } from "@/lib/queries-eg";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#07080c",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://portalegsp.onrender.com"),
  title: "Portal de Transparência e Controle Social — Embu-Guaçu/SP",
  description:
    "Painel cidadão independente com contratos, gastos do TCE-SP, sócios/donos na Receita Federal, leis da Câmara, emendas federais e alertas automáticos de Embu-Guaçu/SP.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Transparência EG",
  },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "Portal de Transparência — Embu-Guaçu/SP",
    title: "Portal de Transparência e Controle Social — Embu-Guaçu/SP",
    description:
      "Acompanhe prefeitos, vereadores, leis da Câmara, contratos, pagamentos do TCE-SP, sócios de empresas e emendas federais de Embu-Guaçu/SP com selo SHA-256.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Portal de Transparência — Embu-Guaçu/SP",
    description:
      "Auditoria cidadã independente de Embu-Guaçu/SP com dados oficiais atualizados diariamente às 00h00.",
  },
};

export const dynamic = "force-dynamic";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const kpis = getKpis();

  return (
    <html lang="pt-BR" className={`${inter.variable} ${jetbrainsMono.variable} dark`}>
      <body className="min-h-screen bg-[#09090b] text-[#fafafa] antialiased">
        <LegalConsentModal />
        <AppShell kpis={kpis}>{children}</AppShell>
      </body>
    </html>
  );
}

