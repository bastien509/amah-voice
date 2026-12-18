import { OG_SIZE, ogImage } from "@/lib/og";

export const alt = "Amah Live pricing: free plan, then from $19 a month";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogImage({
    kicker: "Pricing",
    title: "Start free.",
    accent: "Upgrade from $19.",
    sub: "Live chat, visitor tracking and an AI agent. Billed monthly, cancel anytime.",
  });
}
