import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "kkval.com | Stock Financial Health & Cash Runway",
    short_name: "kkval",
    description:
      "Check any US stock in seconds: cash runway, share dilution, free cash flow, debt vs. cash, and insider buying.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0d120f",
    theme_color: "#14532d",
    categories: ["finance", "utilities"],
    icons: [
      {
        src: "/icons/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
