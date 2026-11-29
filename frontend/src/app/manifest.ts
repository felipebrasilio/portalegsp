import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Portal de Transparência — Embu-Guaçu/SP",
    short_name: "Transparência EG",
    description:
      "Auditoria cidadã aberta de Embu-Guaçu/SP: contratos, gastos TCE-SP, sócios/donos (QSA), leis da Câmara, emendas federais e alertas.",
    start_url: "/",
    display: "standalone",
    background_color: "#07080c",
    theme_color: "#dc2626",
    lang: "pt-BR",
    categories: ["news", "government", "utilities"],
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}

