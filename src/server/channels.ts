import { createHmac, timingSafeEqual } from "node:crypto";
import { setting } from "@/server/config";

/** The business's own Meta app (advanced). Entries saved before Twilio support have no provider. */
export interface WhatsAppMeta {
  provider?: "meta";
  phoneNumberId: string;
  accessToken: string;
  appSecret?: string;
  displayPhone?: string;
  connected?: boolean;
}
/** A number in Amah Live's shared Twilio account: no Meta app or tokens needed. */
export interface WhatsAppTwilio {
  provider: "twilio";
  from: string; // E.164, e.g. +14155238886
  displayPhone?: string;
  connected?: boolean;
}
export const isTwilioWa = (w: ChannelSettings["whatsapp"]): w is WhatsAppTwilio => w?.provider === "twilio";

/** The workspace's public WhatsApp number in digits only (for wa.me links), or null when WhatsApp isn't connected. */
export function whatsappDigits(ch: ChannelSettings | null | undefined): string | null {
  const w = ch?.whatsapp;
  if (!w?.connected) return null;
  const raw = isTwilioWa(w) ? w.from : (w.displayPhone?.split("·").pop() ?? "");
  const d = raw.replace(/\D/g, "");
  return d.length >= 7 && d.length <= 15 ? d : null;
}

// Per-workspace channel credentials, stored in Workspace.channels (JSON).
export interface ChannelSettings {
  whatsapp?: WhatsAppMeta | WhatsAppTwilio;
  messenger?: { pageId: string; pageAccessToken: string; appSecret?: string; pageName?: string; connected?: boolean };
  tiktok?: { businessId: string; accessToken: string; clientSecret?: string; displayName?: string; connected?: boolean };
}

const GRAPH = "https://graph.facebook.com/v23.0";

async function post(url: string, token: string, payload: unknown) {
  const r = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new Error(`Channel API ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
  return j;
}

export async function sendWhatsApp(cfg: WhatsAppMeta, to: string, text: string) {
  return post(`${GRAPH}/${cfg.phoneNumberId}/messages`, cfg.accessToken, {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "text",
    text: { preview_url: true, body: text },
  });
}

export async function sendMessenger(cfg: NonNullable<ChannelSettings["messenger"]>, psid: string, text: string) {
  return post(`${GRAPH}/${cfg.pageId}/messages`, cfg.pageAccessToken, {
    recipient: { id: psid },
    messaging_type: "RESPONSE",
    message: { text },
  });
}

// TikTok Business Messaging API (direct messages to a TikTok Business account).
export async function sendTikTok(cfg: NonNullable<ChannelSettings["tiktok"]>, conversationId: string, text: string) {
  const r = await fetch("https://business-api.tiktok.com/open_api/v1.3/business/message/send/", {
    method: "POST",
    headers: { "Access-Token": cfg.accessToken, "content-type": "application/json" },
    body: JSON.stringify({
      business_id: cfg.businessId,
      recipient_type: "CONVERSATION",
      recipient: conversationId,
      message_type: "TEXT",
      text: { body: text },
    }),
  });
  const j = (await r.json().catch(() => ({}))) as { code?: number; message?: string };
  if (!r.ok || (j.code && j.code !== 0)) throw new Error(`TikTok API: ${j.message ?? r.status}`);
  return j;
}

/** Checks a credential by calling the provider. Returns a display name on success. */
export async function verifyChannel(kind: "whatsapp" | "messenger" | "tiktok", c: Record<string, string>): Promise<string> {
  if (kind === "whatsapp") {
    const r = await fetch(`${GRAPH}/${c.phoneNumberId}?fields=display_phone_number,verified_name`, {
      headers: { authorization: `Bearer ${c.accessToken}` },
    });
    const j = (await r.json()) as { display_phone_number?: string; verified_name?: string; error?: { message: string } };
    if (!r.ok) throw new Error(j.error?.message ?? "WhatsApp rejected these credentials");
    return `${j.verified_name ?? "WhatsApp"} · ${j.display_phone_number ?? ""}`.trim();
  }
  if (kind === "messenger") {
    const r = await fetch(`${GRAPH}/${c.pageId}?fields=name`, { headers: { authorization: `Bearer ${c.pageAccessToken}` } });
    const j = (await r.json()) as { name?: string; error?: { message: string } };
    if (!r.ok) throw new Error(j.error?.message ?? "Messenger rejected these credentials");
    // Subscribe the page to our app's webhook so messages reach us.
    await fetch(`${GRAPH}/${c.pageId}/subscribed_apps?subscribed_fields=messages,messaging_postbacks`, {
      method: "POST",
      headers: { authorization: `Bearer ${c.pageAccessToken}` },
    });
    return j.name ?? "Facebook Page";
  }
  const r = await fetch(`https://business-api.tiktok.com/open_api/v1.3/business/get/?business_id=${encodeURIComponent(c.businessId)}`, {
    headers: { "Access-Token": c.accessToken },
  });
  const j = (await r.json().catch(() => ({}))) as { code?: number; message?: string; data?: { display_name?: string; username?: string } };
  if (!r.ok || (j.code && j.code !== 0)) throw new Error(j.message ?? "TikTok rejected these credentials");
  return j.data?.display_name ?? j.data?.username ?? "TikTok Business";
}

/** Verifies Meta's X-Hub-Signature-256 with the workspace's own app secret, else the platform app secret. */
export function verifyMetaSignature(raw: string, header: string | null, appSecret?: string) {
  const secret = appSecret || setting("META_APP_SECRET");
  if (!secret) return process.env.NODE_ENV !== "production";
  if (!header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"));
  const got = Buffer.from(header.slice(7));
  return expected.length === got.length && timingSafeEqual(expected, got);
}
