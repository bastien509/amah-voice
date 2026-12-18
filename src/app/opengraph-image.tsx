import { OG_SIZE, ogImage } from "@/lib/og";

export const alt = "Amah Live: live chat, real-time visitor tracking and an AI agent for your website";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogImage({
    kicker: "Live chat · Visitor tracking · AI agent",
    title: "See who's on your website.",
    accent: "Talk to them before they leave.",
    sub: "Answer from your phone. WhatsApp, Messenger and TikTok in one inbox.",
  });
}
