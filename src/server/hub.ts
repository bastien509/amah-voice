import type { Server } from "socket.io";
import type { Channel, Conversation, Message, SenderType, Visitor, Workspace } from "@prisma/client";
import { db } from "@/lib/db";
import { planOf } from "@/lib/plans";
import { aiReply, type AiSettings } from "./ai";
import { pushToWorkspace } from "./push";
import { recordUnanswered } from "./unanswered";
import { isTwilioWa, sendMessenger, sendTikTok, sendWhatsApp, type ChannelSettings } from "./channels";
import { sendTwilioWhatsApp, TwilioError, twilioErrorText } from "./twilio";
import { attachmentLabel, publicMediaUrl, signMedia, type Attachment } from "@/server/media";
import { SITE_URL } from "@/lib/site";

const CHANNEL_NAME = { WEB: "the website", WHATSAPP: "WhatsApp", MESSENGER: "Messenger", TIKTOK: "TikTok", PHONE: "the phone" } as const;

// ---------------------------------------------------------------------------
// Shared process state. The custom server and Next.js route handlers run in the
// same Node process, so they share globalThis.
// ---------------------------------------------------------------------------
export interface LiveVisitor {
  visitorId: string;
  url: string;
  title: string;
  since: number; // session start
  pageSince: number;
  sockets: number;
  typing?: string;
}

interface HubState {
  io: Server | null;
  live: Map<string, Map<string, LiveVisitor>>; // workspaceId -> visitorId -> state
  agentsOnline: Map<string, Map<string, number>>; // workspaceId -> userId -> socket count
}

const g = globalThis as unknown as { __hub?: HubState };
export const hub: HubState = (g.__hub ??= { io: null, live: new Map(), agentsOnline: new Map() });

export const roomWs = (workspaceId: string) => `ws:${workspaceId}`;
export const roomVisitor = (visitorId: string) => `v:${visitorId}`;

export function emitAgents(workspaceId: string, event: string, data: unknown) {
  hub.io?.of("/agent").to(roomWs(workspaceId)).emit(event, data);
}

export function emitVisitor(visitorId: string, event: string, data: unknown) {
  hub.io?.of("/visitor").to(roomVisitor(visitorId)).emit(event, data);
}

export function liveMap(workspaceId: string) {
  let m = hub.live.get(workspaceId);
  if (!m) hub.live.set(workspaceId, (m = new Map()));
  return m;
}

export function agentsOnlineCount(workspaceId: string) {
  return hub.agentsOnline.get(workspaceId)?.size ?? 0;
}

// ---------------------------------------------------------------------------
// Serialisers shared with the API (keeps payloads identical everywhere).
// ---------------------------------------------------------------------------
export const msgDto = (m: Message & { user?: { name: string } | null }) => ({
  id: m.id,
  conversationId: m.conversationId,
  senderType: m.senderType,
  userId: m.userId,
  author: m.user?.name ?? null,
  body: m.body,
  card: m.card ?? null,
  // `t` signs the file link so the chat widget can open it without a team login.
  attachments: ((m.attachments as Attachment[] | null) ?? []).map((a) => ({ ...a, t: signMedia(a.id) })),
  createdAt: m.createdAt,
});

export const visitorDto = (v: Visitor) => ({
  id: v.id,
  name: v.name,
  email: v.email,
  phone: v.phone,
  channel: v.channel,
  country: v.country,
  city: v.city,
  browser: v.browser,
  os: v.os,
  device: v.device,
  language: v.language,
  referrer: v.referrer,
  firstSeenAt: v.firstSeenAt,
  lastSeenAt: v.lastSeenAt,
  visits: v.visits,
  notes: v.notes,
  displayName: displayName(v),
});

export function displayName(v: Pick<Visitor, "name" | "email" | "phone" | "id" | "city">) {
  return v.name || v.email || v.phone || `Visitor #${v.id.slice(-5).toUpperCase()}`;
}

export const convDto = (c: Conversation & { visitor: Visitor }) => ({
  id: c.id,
  channel: c.channel,
  status: c.status,
  assigneeId: c.assigneeId,
  aiActive: c.aiActive,
  unread: c.unread,
  lastMessage: c.lastMessage,
  lastMessageAt: c.lastMessageAt,
  createdAt: c.createdAt,
  visitor: visitorDto(c.visitor),
  online: hub.live.get(c.workspaceId)?.has(c.visitorId) ?? false,
});

// ---------------------------------------------------------------------------
// Billing period + quotas
// ---------------------------------------------------------------------------
export async function ensurePeriod(ws: Workspace): Promise<Workspace> {
  const ms30 = 30 * 24 * 3600 * 1000;
  if (Date.now() - ws.periodStart.getTime() < ms30) return ws;
  return db.workspace.update({ where: { id: ws.id }, data: { periodStart: new Date(), convUsed: 0, aiUsed: 0 } });
}

// ---------------------------------------------------------------------------
// Inbound: a visitor (web, WhatsApp, Messenger, TikTok) sends a message.
// ---------------------------------------------------------------------------
export async function ingestVisitorMessage(opts: {
  workspace: Workspace;
  visitor: Visitor;
  channel: Channel;
  body: string;
  externalId?: string;
  /** Photos and files already saved with saveMedia. */
  attachments?: Attachment[];
}) {
  const files = opts.attachments ?? [];
  const body = (opts.body.trim() || files.map(attachmentLabel).join("\n")).slice(0, 4000);
  if (!body || opts.workspace.suspended) return null;
  if (opts.externalId) {
    const dup = await db.message.findFirst({ where: { externalId: opts.externalId } });
    if (dup) return null; // webhook retry
  }
  const ws = await ensurePeriod(opts.workspace);
  const plan = planOf(ws.plan);

  let conv = await db.conversation.findFirst({
    where: { workspaceId: ws.id, visitorId: opts.visitor.id, channel: opts.channel, status: "OPEN" },
    orderBy: { createdAt: "desc" },
  });
  let isNew = false;
  if (!conv) {
    isNew = true;
    conv = await db.conversation.create({
      data: { workspaceId: ws.id, visitorId: opts.visitor.id, channel: opts.channel },
    });
    await db.workspace.update({ where: { id: ws.id }, data: { convUsed: { increment: 1 } } });
  } else if ((await db.message.count({ where: { conversationId: conv.id, senderType: "VISITOR" } })) === 0) {
    // Conversation opened by an automated message: it counts once the visitor answers.
    isNew = true;
    await db.workspace.update({ where: { id: ws.id }, data: { convUsed: { increment: 1 } } });
  }

  const msg = await db.message.create({
    data: { conversationId: conv.id, senderType: "VISITOR", body, externalId: opts.externalId, attachments: files.length ? (files as object[]) : undefined },
  });
  conv = await db.conversation.update({
    where: { id: conv.id },
    data: { lastMessage: body, lastMessageAt: msg.createdAt, unread: { increment: 1 } },
  });

  const full = await db.conversation.findUniqueOrThrow({ where: { id: conv.id }, include: { visitor: true } });
  emitAgents(ws.id, "conversation:update", convDto(full));
  emitAgents(ws.id, "message:new", msgDto(msg));
  if (opts.channel === "WEB") emitVisitor(opts.visitor.id, "message", msgDto(msg));

  const who = displayName(opts.visitor);
  void pushToWorkspace(ws.id, {
    title: isNew ? `New chat · ${who}` : who,
    body,
    data: { type: "message", conversationId: conv.id },
  });

  // AI agent
  const ai = (ws.ai ?? {}) as AiSettings;
  const overQuota = ws.convUsed >= plan.conversations && isNew;
  const shouldAi =
    ai.enabled &&
    conv.aiActive &&
    !overQuota &&
    (ai.mode !== "offline" || agentsOnlineCount(ws.id) === 0);
  if (shouldAi) void runAi(ws.id, conv.id, opts.visitor.id);

  return { conversation: full, message: msg };
}

async function runAi(workspaceId: string, conversationId: string, visitorId: string) {
  const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
  const plan = planOf(ws.plan);
  // An AI conversation is counted the first time the AI answers in it.
  const alreadyCounted = await db.message.count({ where: { conversationId, senderType: "AI" } });
  if (!alreadyCounted && ws.aiUsed >= plan.aiConversations) return;

  emitVisitor(visitorId, "agent:typing", { name: ((ws.ai ?? {}) as AiSettings).name || "Assistant", typing: true });
  const out = await aiReply(conversationId);
  emitVisitor(visitorId, "agent:typing", { typing: false });
  if (!out) return;

  if (!alreadyCounted) await db.workspace.update({ where: { id: workspaceId }, data: { aiUsed: { increment: 1 } } });
  if (out.knowledgeMissing && out.question) void recordUnanswered(workspaceId, out.question, conversationId);
  await postMessage({ conversationId, senderType: "AI", body: out.reply });
  if (out.handoff) {
    await db.conversation.update({ where: { id: conversationId }, data: { aiActive: false } });
    await postMessage({ conversationId, senderType: "SYSTEM", body: "The AI assistant handed this chat to your team." });
    void pushToWorkspace(workspaceId, {
      title: "A visitor needs a human",
      body: out.reply,
      data: { type: "handoff", conversationId },
    });
  }
}

// ---------------------------------------------------------------------------
// Outbound: agent, AI, automation or system writes into a conversation.
// ---------------------------------------------------------------------------
export async function postMessage(opts: { conversationId: string; senderType: SenderType; body: string; userId?: string; attachments?: Attachment[] }) {
  const files = opts.attachments ?? [];
  const body = (opts.body.trim() || files.map(attachmentLabel).join("\n")).slice(0, 4000);
  const msg = await db.message.create({
    data: { conversationId: opts.conversationId, senderType: opts.senderType, body, userId: opts.userId, attachments: files.length ? (files as object[]) : undefined },
    include: { user: { select: { name: true } } },
  });
  const conv = await db.conversation.update({
    where: { id: opts.conversationId },
    data: {
      lastMessage: opts.senderType === "SYSTEM" ? undefined : body,
      lastMessageAt: msg.createdAt,
      ...(opts.senderType === "AGENT" ? { unread: 0, aiActive: false, assigneeId: opts.userId } : {}),
    },
    include: { visitor: true, workspace: true },
  });
  const dto = msgDto(msg);
  const humanTouched =
    opts.senderType === "AGENT" ||
    (await db.message.count({ where: { conversationId: conv.id, senderType: { in: ["VISITOR", "AGENT"] } } })) > 0;
  if (humanTouched) {
    emitAgents(conv.workspaceId, "message:new", dto);
    emitAgents(conv.workspaceId, "conversation:update", convDto(conv));
  }

  if (opts.senderType !== "SYSTEM") {
    if (conv.channel === "WEB") emitVisitor(conv.visitorId, "message", dto);
    else {
      // Other channels get the files as signed links (WhatsApp, Messenger and TikTok open them in the browser).
      const caption = opts.body.trim();
      const links = files.map((f) => `${attachmentLabel(f)}: ${publicMediaUrl(SITE_URL, f.id)}`);
      const text = !files.length ? body : conv.channel === "PHONE" ? caption : [caption, ...links].filter(Boolean).join("\n");
      if (text) await dispatchToChannel(conv.workspace, conv.channel, conv.visitor, text, conv.id);
    }
  }
  return msg;
}

/** Live Amah Voice calls (set by server/voice/session.ts) — read here without importing it. */
const liveCalls = () =>
  (globalThis as unknown as { __voiceSessions?: Map<string, { agentSays(text: string): Promise<void> }> }).__voiceSessions;

async function dispatchToChannel(ws: Workspace, channel: Channel, v: Visitor, text: string, conversationId?: string) {
  const ch = (ws.channels ?? {}) as ChannelSettings;
  if (channel === "PHONE") {
    // A team member typed during a live call: the caller hears it right away in the agent's voice.
    const call = conversationId ? liveCalls()?.get(conversationId) : undefined;
    if (call) await call.agentSays(text);
    else emitAgents(ws.id, "toast", { kind: "info", text: "This call has ended. Reply on WhatsApp or call the customer back." });
    return;
  }
  try {
    if (channel === "WHATSAPP" && ch.whatsapp) {
      // WhatsApp lets businesses send free-form messages only within 24 h of the customer's last message.
      const last = await db.message.findFirst({ where: { senderType: "VISITOR", conversation: { visitorId: v.id } }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
      if (!last || Date.now() - last.createdAt.getTime() > 24 * 3600_000) throw new Error(twilioErrorText(63016, ""));
      if (isTwilioWa(ch.whatsapp)) await sendTwilioWhatsApp(ch.whatsapp.from, v.externalId!, text);
      else await sendWhatsApp(ch.whatsapp, v.externalId!, text);
    }
    if (channel === "MESSENGER" && ch.messenger) await sendMessenger(ch.messenger, v.externalId!, text);
    if (channel === "TIKTOK" && ch.tiktok) await sendTikTok(ch.tiktok, v.externalId!, text);
  } catch (e) {
    console.error(`[channel:${channel}]`, e instanceof Error ? e.message : e);
    const why = e instanceof TwilioError ? twilioErrorText(e.code, e.message) : e instanceof Error ? e.message : "unknown error";
    emitAgents(ws.id, "toast", { kind: "error", text: `Not delivered on ${CHANNEL_NAME[channel]}: ${why}` });
  }
}

/** Finds or creates the visitor record behind a channel contact (phone number, PSID, TikTok id). */
export async function channelVisitor(ws: Workspace, channel: Channel, externalId: string, profile: { name?: string; phone?: string }) {
  const clientId = `${channel.toLowerCase()}:${externalId}`;
  return db.visitor.upsert({
    where: { workspaceId_clientId: { workspaceId: ws.id, clientId } },
    create: { workspaceId: ws.id, clientId, channel, externalId, name: profile.name, phone: profile.phone },
    update: { lastSeenAt: new Date(), ...(profile.name ? { name: profile.name } : {}) },
  });
}
