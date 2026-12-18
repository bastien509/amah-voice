import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";
import { planOf } from "@/lib/plans";
import { verifyChannel, type ChannelSettings } from "@/server/channels";

type P = { kind: string };

const schemas = {
  whatsapp: z.object({
    phoneNumberId: z.string().trim().regex(/^\d{6,30}$/, "Phone number ID is the long number from Meta's WhatsApp setup page"),
    accessToken: z.string().trim().min(20, "Paste the permanent access token"),
    appSecret: z.string().trim().min(16, "Paste the App Secret from your Meta app (App settings → Basic)").max(100),
  }),
  messenger: z.object({
    pageId: z.string().trim().regex(/^\d{5,30}$/, "Page ID is a number"),
    pageAccessToken: z.string().trim().min(20, "Paste the Page access token"),
    appSecret: z.string().trim().min(16, "Paste the App Secret from your Meta app (App settings → Basic)").max(100),
  }),
  tiktok: z.object({
    businessId: z.string().trim().min(3, "Enter the TikTok Business account ID"),
    accessToken: z.string().trim().min(10, "Paste the TikTok access token"),
    clientSecret: z.string().trim().min(8, "Paste the app Client Secret from TikTok for Developers").max(200),
  }),
};
const planName = { whatsapp: "WHATSAPP", messenger: "MESSENGER", tiktok: "TIKTOK" } as const;

export const PUT = authed<P>(
  async (req, { workspace }, { kind }) => {
    if (!(kind in schemas)) return fail("Unknown channel", 404);
    const k = kind as keyof typeof schemas;
    if (!planOf(workspace.plan).channels.includes(planName[k])) return fail("Upgrade your plan to connect this channel.", 402);
    const r = await body(req, schemas[k] as z.ZodType<Record<string, string>>);
    if ("error" in r) return r.error;

    // Prevent two workspaces from claiming the same number/page/account.
    const id = r.data.phoneNumberId ?? r.data.pageId ?? r.data.businessId;
    const clash = await db.workspace.findFirst({
      where: { id: { not: workspace.id }, channels: { path: [k, Object.keys(r.data)[0]], equals: id } },
    });
    if (clash) return fail("This account is already connected to another workspace.", 409);

    let label: string;
    try {
      label = await verifyChannel(k, r.data);
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Could not verify these credentials", 422);
    }
    const channels = { ...((workspace.channels ?? {}) as ChannelSettings) } as Record<string, unknown>;
    channels[k] = {
      ...r.data,
      connected: true,
      ...(k === "whatsapp" ? { displayPhone: label } : k === "messenger" ? { pageName: label } : { displayName: label }),
    };
    await db.workspace.update({ where: { id: workspace.id }, data: { channels: channels as object } });
    return json({ connected: true, label });
  },
  { ownerOnly: true },
);

export const DELETE = authed<P>(
  async (_req, { workspace }, { kind }) => {
    const channels = { ...((workspace.channels ?? {}) as Record<string, unknown>) };
    delete channels[kind];
    await db.workspace.update({ where: { id: workspace.id }, data: { channels: channels as object } });
    return json({ connected: false });
  },
  { ownerOnly: true },
);
