import type { MetadataRoute } from "next";

// Installs the ERP on a phone or tablet as a standalone app (Add to Home
// Screen / Install app), with the PTC emblem as its icon.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PTC Akola ERP",
    short_name: "PTC Akola",
    description: "Police Training Centre, Akola — training and administration ERP",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#0b2545",
    theme_color: "#0b2545",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
