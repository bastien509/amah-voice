import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";
import { planOf } from "@/lib/plans";
import type { ChannelSettings, WhatsAppTwilio } from "@/server/channels";
import { listWhatsAppSenders, normalizePhone, twilioConfigured, twilioSandboxNumber } from "@/server/twilio";

const Schema = z.object({ number: z.string().trim().min(7).max(30) });

/**
 * Connects the workspace's WhatsApp through Amah Live's Twilio account. The number must be a
 * WhatsApp sender in that account (or the test sandbox) and not used by another workspace.
 */
export const PUT = authed<{ kind: string }>(
  async (req, { workspace }, { kind }) => {
    if (kind !== "whatsapp") return fail("Not found", 404);
    if (!planOf(workspace.plan).channels.includes("WHATSAPP")) return fail("Upgrade your plan to connect WhatsApp.", 402);
    if (!twilioConfigured()) return fail("WhatsApp through Amah Live isn't available yet. Please contact support.", 503);
    const r = await body(req, Schema);
    if ("error" in r) return r.error;
    const number = normalizePhone(r.data.number);
    if (!number) return fail("Enter the number with its country code, e.g. +509 3712 3456.", 422);

    const sandbox = number === twilioSandboxNumber();
    let label = number;
    if (!sandbox) {
      let senders;
      try {
        senders = await listWhatsAppSenders();
      } catch {
        return fail("We couldn't reach WhatsApp right now. Please try again in a minute.", 502);
      }
      const s = senders.find((x) => x.number === number);
      if (!s) return fail("This number isn't activated for WhatsApp on Amah Live yet. Contact support to activate it.", 422);
      if (s.status !== "ONLINE") return fail(`This number is still being approved by WhatsApp (status: ${s.status.toLowerCase()}).`, 409);
      if (s.name) label = `${s.name} · ${number}`;
    } else {
      label = `${number} (test sandbox)`;
    }

    const clash = await db.workspace.findFirst({ where: { id: { not: workspace.id }, channels: { path: ["whatsapp", "from"], equals: number } } });
    if (clash) return fail("This number is already connected to another workspace.", 409);

    const wa: WhatsAppTwilio = { provider: "twilio", from: number, displayPhone: label, connected: true };
    const channels = { ...((workspace.channels ?? {}) as ChannelSettings), whatsapp: wa };
    await db.workspace.update({ where: { id: workspace.id }, data: { channels: channels as object } });
    return json({ connected: true, label });
  },
  { ownerOnly: true },
);
