// Plan catalogue. Limits are monthly and reset with each billing period.
// Prices and limits come from the cost analysis in docs/pricing-analysis.md.

export type PlanId = "FREE" | "STARTER" | "GROWTH" | "PRO";

export interface PlanDef {
  id: PlanId;
  name: string;
  price: number; // USD / month
  tagline: string;
  seats: number;
  conversations: number; // human + AI conversations per month (Infinity = unlimited)
  aiConversations: number; // conversations the AI agent may answer per month
  automations: number;
  channels: ("WEB" | "WHATSAPP" | "MESSENGER" | "TIKTOK" | "PHONE")[];
  voiceMinutes: number; // Amah Voice: AI phone agent minutes per month (0 = not included)
  voiceManagedNumber: boolean; // a phone number from Amah Live's pool (otherwise: the seller's own Twilio number)
  liveVisitors: boolean; // see who is on the site right now, live pages, new-visitor alerts
  pageHistory: boolean; // full visited-pages history per visitor
  typingPreview: boolean; // see what the visitor types before they send
  removeBranding: boolean;
  smartAi: boolean; // stronger model for hard questions
  copilot: boolean; // AI drafts and rewrites replies for human agents
  highlights: string[];
}

export const PLANS: Record<PlanId, PlanDef> = {
  FREE: {
    id: "FREE",
    name: "Free",
    price: 0,
    tagline: "Try live chat on one website.",
    seats: 1,
    conversations: 50,
    aiConversations: 20,
    automations: 1,
    channels: ["WEB", "PHONE"],
    voiceMinutes: 15,
    voiceManagedNumber: false,
    liveVisitors: false,
    pageHistory: false,
    typingPreview: false,
    removeBranding: false,
    smartAi: false,
    copilot: false,
    highlights: [
      "Live chat widget",
      "50 conversations / month",
      "20 AI-answered conversations",
      "1 automated message",
      "Mobile app",
    ],
  },
  STARTER: {
    id: "STARTER",
    name: "Starter",
    price: 19,
    tagline: "For small shops answering every visitor.",
    seats: 2,
    conversations: 500,
    aiConversations: 150,
    automations: 5,
    channels: ["WEB", "MESSENGER", "PHONE"],
    voiceMinutes: 60,
    voiceManagedNumber: false,
    liveVisitors: true,
    pageHistory: true,
    typingPreview: false,
    removeBranding: false,
    smartAi: false,
    copilot: true,
    highlights: [
      "Everything in Free",
      "Live visitors: see who's on your site now",
      "New-visitor alerts on your phone",
      "AI Copilot drafts your replies",
      "500 conversations / month",
      "150 AI-answered conversations",
      "AI phone agent: 60 call minutes",
      "5 automated messages",
      "2 team seats",
    ],
  },
  GROWTH: {
    id: "GROWTH",
    name: "Growth",
    price: 49,
    tagline: "Every channel, AI that handles the routine.",
    seats: 5,
    conversations: 3000,
    aiConversations: 1000,
    automations: 25,
    channels: ["WEB", "MESSENGER", "WHATSAPP", "TIKTOK", "PHONE"],
    voiceMinutes: 150,
    voiceManagedNumber: false,
    liveVisitors: true,
    pageHistory: true,
    typingPreview: true,
    removeBranding: true,
    smartAi: false,
    copilot: true,
    highlights: [
      "Everything in Starter",
      "3,000 conversations / month",
      "1,000 AI-answered conversations",
      "WhatsApp inbox",
      "AI phone agent: 150 call minutes",
      "Live typing preview",
      "Remove branding",
      "5 team seats",
    ],
  },
  PRO: {
    id: "PRO",
    name: "Pro",
    price: 129,
    tagline: "High volume teams and smarter AI.",
    seats: 15,
    conversations: Number.POSITIVE_INFINITY,
    aiConversations: 5000,
    automations: 100,
    channels: ["WEB", "MESSENGER", "WHATSAPP", "TIKTOK", "PHONE"],
    voiceMinutes: 300,
    voiceManagedNumber: true,
    liveVisitors: true,
    pageHistory: true,
    typingPreview: true,
    removeBranding: true,
    smartAi: true,
    copilot: true,
    highlights: [
      "Everything in Growth",
      "Unlimited human conversations",
      "5,000 AI-answered conversations",
      "Smart AI for your first 300 AI chats",
      "AI phone agent: 300 call minutes + a phone number",
      "100 automated messages",
      "15 team seats",
    ],
  },
};

export const PLAN_ORDER: PlanId[] = ["FREE", "STARTER", "GROWTH", "PRO"];

export function planOf(id: string | null | undefined): PlanDef {
  return PLANS[(id as PlanId) ?? "FREE"] ?? PLANS.FREE;
}

export function fmtLimit(n: number) {
  return Number.isFinite(n) ? n.toLocaleString("en-US") : "Unlimited";
}
