import { ImageResponse } from "next/og";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          padding: "28px",
          backgroundColor: "#0f1c15",
          color: "#f4eee2",
          fontFamily: "Georgia, serif",
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "48px 56px",
            border: "2px solid #c89b3c",
            backgroundColor: "#13261c",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "6px",
                border: "2px solid #c89b3c",
                backgroundColor: "#0d1a13",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#dfb55c",
                fontSize: "28px",
                fontWeight: 700,
              }}
            >
              K
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                fontSize: "38px",
                fontWeight: 700,
                letterSpacing: "-0.02em",
              }}
            >
              <span>kkval</span>
              <span style={{ color: "#dfb55c" }}>.com</span>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <div
              style={{
                fontSize: "58px",
                fontWeight: 700,
                lineHeight: 1.1,
                letterSpacing: "-0.02em",
              }}
            >
              Check Any Stock Before You Risk a Dollar
            </div>
            <div
              style={{
                fontSize: "26px",
                color: "#d6cbb9",
                fontFamily: "sans-serif",
              }}
            >
              Cash Runway • Share Dilution • Free Cash Flow • Insider Buying
            </div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              borderTop: "1px solid #c89b3c",
              paddingTop: "20px",
              fontSize: "21px",
              color: "#d6cbb9",
              fontFamily: "sans-serif",
            }}
          >
            <span>Instant Clarity for US Stocks • No Sign-Up Required</span>
            <span style={{ color: "#dfb55c", fontWeight: 700 }}>kkval.com</span>
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
