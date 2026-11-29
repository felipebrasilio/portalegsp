import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background: "linear-gradient(135deg, #07080c 0%, #111421 55%, #1c0c12 100%)",
          color: "#f8fafc",
          fontFamily: "sans-serif",
          borderLeft: "16px solid #dc2626",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              background: "#dc2626",
              color: "#ffffff",
              fontSize: 22,
              fontWeight: 900,
              padding: "8px 18px",
              borderRadius: 8,
              letterSpacing: 2,
            }}
          >
            AUDITORIA CIDADÃ · EMBU-GUAÇU/SP
          </div>
          <div
            style={{
              background: "rgba(34, 197, 94, 0.18)",
              color: "#86efac",
              fontSize: 20,
              fontWeight: 700,
              padding: "8px 16px",
              borderRadius: 8,
              border: "1px solid rgba(34, 197, 94, 0.45)",
            }}
          >
            ATUALIZAÇÃO DIÁRIA 00H00
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div style={{ fontSize: 60, fontWeight: 900, lineHeight: 1.08 }}>
            Portal de Transparência e Controle Social
          </div>
          <div style={{ fontSize: 28, color: "#cbd5e1", lineHeight: 1.35 }}>
            Contratos, pagamentos TCE-SP, sócios e donos de empresas (Receita Federal), leis da
            Câmara, emendas federais e alertas automáticos com selo SHA-256.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid rgba(255,255,255,0.16)",
            paddingTop: 22,
            fontSize: 22,
            color: "#94a3b8",
          }}
        >
          <span>TSE · SAPL Câmara · Transferegov · PNCP · TCE-SP · RFB QSA</span>
          <span style={{ color: "#fca5a5", fontWeight: 800 }}>portalegsp.onrender.com</span>
        </div>
      </div>
    ),
    { ...size }
  );
}

