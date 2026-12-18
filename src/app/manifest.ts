import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Amah Live",
    short_name: "Amah Live",
    description: "Live chat, real-time visitor tracking and an AI agent for your website.",
    start_url: "/app",
    display: "standalone",
    background_color: "#FBFAF7",
    theme_color: "#141B2B",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
