import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { UAParser } from "ua-parser-js";
import type { Visitor } from "@prisma/client";
import { db } from "@/lib/db";
import { verifySession } from "@/lib/auth";
import { planOf } from "@/lib/plans";
import { widgetSettings } from "@/lib/widget-settings";
import type { AiSettings } from "./ai";
import { whatsappDigits, type ChannelSettings } from "./channels";
import { voiceSettings } from "@/lib/voice-settings";
import { voiceBlocked } from "./voice/webhook";
import { pushToWorkspace } from "./push";
import {
  agentsOnlineCount,
  convDto,
  displayName,
  emitAgents,
  emitVisitor,
  hub,
  type LiveVisitor,
  ingestVisitorMessage,
  liveMap,
  msgDto,
  postMessage,
  roomVisitor,
  roomWs,
  visitorDto,
} from "./hub";

const OFFLINE_GRACE_MS = 10_000; // page navigations reconnect within this window
const SESSION_GAP_MS = 30 * 60_000;
const ARRIVAL_DELAY_MS = 15_000; // a visitor must stay this long before "new visitor" alerts
const offlineTimers = new Map<string, NodeJS.Timeout>();
// Self-declared crawlers, headless browsers, HTTP libraries and monitoring tools.
const BOT_UA = /bot|crawl|spider|slurp|headless|lighthouse|facebookexternalhit|preview|python|curl|wget|go-http|java\/|okhttp|axios|node-fetch|phantom|puppeteer|playwright|selenium|scrapy|bytespider|petalbot|semrush|ahrefs|yandex|baidu|sogou|360spider/i;
const lastVisitorPush = new Map<string, number>();
const firedAutomations = new Set<string>();

function clientIp(s: Socket) {
  const xf = s.handshake.headers["x-forwarded-for"];
  const v = Array.isArray(xf) ? xf[0] : xf;
  return (v?.split(",")[0] ?? s.handshake.address ?? "").trim();
}

function str(v: unknown, max = 500) {
  return typeof v === "string" ? v.slice(0, max) : "";
}

/** What the widget needs for its "Chat on WhatsApp" button, or null to hide it. */
function waLink(ws: { name: string; channels: unknown; widget: unknown }, allowed: boolean) {
  const s = widgetSettings(ws.widget).whatsapp;
  const number = allowed && s.show ? whatsappDigits(ws.channels as ChannelSettings) : null;
  return number ? { number, text: s.message || `Hi ${ws.name}! ` } : null;
}

function cityFromTz(tz: string) {
  // "America/Port-au-Prince" -> "Port-au-Prince" (approximate location without a geo-IP service)
  const part = tz.split("/").pop();
  return part ? part.replace(/_/g, " ") : null;
}

export function attachRealtime(server: HttpServer) {
  const io = new Server(server, {
    path: "/socket.io",
    cors: { origin: true, credentials: false },
    pingInterval: 20_000,
    // Leave other WebSocket paths (Amah Voice's /voice/relay) to their own handlers.
    destroyUpgrade: false,
    pingTimeout: 20_000,
  });
  hub.io = io;

  // -------------------------------------------------------------------------
  // Visitors (the widget on customers' websites)
  // -------------------------------------------------------------------------
  io.of("/visitor").on("connection", async (socket) => {
    try {
      const a = socket.handshake.auth ?? {};
      const key = str(a.key, 64);
      const clientId = str(a.clientId, 64);
      if (!key || !/^[\w-]{8,64}$/.test(clientId)) return socket.disconnect(true);

      const ws = await db.workspace.findUnique({ where: { publicKey: key } });
      if (!ws || ws.suspended) return socket.disconnect(true);
      const plan = planOf(ws.plan);

      const rawUa = str(socket.handshake.headers["user-agent"], 400);
      if (BOT_UA.test(rawUa)) return socket.disconnect(true);
      const ua = new UAParser(rawUa).getResult();
      const tz = str(a.tz, 64);
      const ip = clientIp(socket);
      const now = new Date();
      const existing = await db.visitor.findUnique({ where: { workspaceId_clientId: { workspaceId: ws.id, clientId } } });
      const newSession = !existing || now.getTime() - existing.lastSeenAt.getTime() > SESSION_GAP_MS;
      // Known visitors are refreshed; brand-new ones get no database row until they act like a person (see goLive).
      let visitor: Visitor | null = existing
        ? await db.visitor.update({
            where: { id: existing.id },
            data: { lastSeenAt: now, ip, ...(newSession && existing.verifiedAt ? { visits: { increment: 1 } } : {}) },
          })
        : null;
      if (!ws.installedAt) await db.workspace.update({ where: { id: ws.id }, data: { installedAt: now } });

      socket.join(`wsv:${ws.id}`);
      const attach = (v: Visitor) => {
        socket.data = { workspaceId: ws.id, visitorId: v.id };
        socket.join(roomVisitor(v.id));
      };
      if (visitor) attach(visitor);

      const live = liveMap(ws.id);
      let url = str(a.url, 1000);
      let title = str(a.title, 300);
      let lv: LiveVisitor | undefined;

      /**
       * Puts the visitor on the live list. Runs at once for verified visitors, otherwise on the first
       * human signal: crawlers and scrapers that only load pages never reach this, so they're never
       * shown, counted, alerted on or stored.
       */
      const goLive = async (): Promise<Visitor> => {
        if (lv && visitor) return visitor;
        if (!visitor) {
          visitor = await db.visitor.upsert({
            where: { workspaceId_clientId: { workspaceId: ws.id, clientId } },
            update: { lastSeenAt: new Date(), verifiedAt: new Date() },
            create: {
              workspaceId: ws.id,
              clientId,
              ip,
              verifiedAt: new Date(),
              browser: [ua.browser.name, ua.browser.major].filter(Boolean).join(" ") || null,
              os: [ua.os.name, ua.os.version].filter(Boolean).join(" ") || null,
              device: ua.device.type ?? "desktop",
              language: str(a.lang, 16) || null,
              city: tz ? cityFromTz(tz) : null,
              country: tz ? tz.split("/")[0] : null,
              referrer: str(a.referrer, 500) || null,
            },
          });
          attach(visitor);
        } else if (!visitor.verifiedAt) {
          visitor = await db.visitor.update({ where: { id: visitor.id }, data: { verifiedAt: new Date(), ...(newSession ? { visits: { increment: 1 } } : {}) } });
        }
        const v = visitor;
        const pending = offlineTimers.get(v.id);
        if (pending) clearTimeout(pending), offlineTimers.delete(v.id);
        let cur = live.get(v.id);
        const arrived = !cur;
        if (!cur) {
          cur = { visitorId: v.id, url, title, since: newSession ? Date.now() : (existing?.lastSeenAt.getTime() ?? Date.now()), pageSince: Date.now(), sockets: 0 };
          live.set(v.id, cur);
        }
        cur.sockets++;
        lv = cur;
        if (url && (cur.url !== url || arrived)) {
          cur.url = url;
          cur.title = title;
          cur.pageSince = Date.now();
          await db.pageView.create({ data: { visitorId: v.id, url, title } });
        }
        const payload = { visitor: visitorDto(v), live: cur };
        if (!arrived) {
          emitAgents(ws.id, "visitor:page", payload);
          return v;
        }
        emitAgents(ws.id, "visitor:online", payload);
        if (newSession && plan.liveVisitors) {
          // Alert only for visitors who stay a little.
          setTimeout(() => {
            const still = liveMap(ws.id).get(v.id);
            if (!still) return;
            emitAgents(ws.id, "visitor:arrived", { visitor: visitorDto(v), live: still });
            const notify = widgetSettings(ws.widget).notifyNewVisitors;
            const last = lastVisitorPush.get(ws.id) ?? 0;
            if (notify && Date.now() - last > 3 * 60_000) {
              lastVisitorPush.set(ws.id, Date.now());
              void pushToWorkspace(ws.id, {
                title: `New visitor on ${ws.name}`,
                body: `${displayName(v)}${v.city ? ` · ${v.city}` : ""} is viewing ${still.title || still.url}`,
                data: { type: "visitor", visitorId: v.id },
              });
            }
          }, ARRIVAL_DELAY_MS);
        }
        return v;
      };
      if (visitor?.verifiedAt) await goLive();

      // The widget sends this on the first trusted mouse, touch, wheel or key event.
      socket.once("human", () => void goLive().catch((e) => console.error("[visitor live]", e)));

      // Initial state for the widget
      const conv = !visitor ? null : await db.conversation.findFirst({
        where: { visitorId: visitor.id, channel: "WEB", status: "OPEN" },
        orderBy: { createdAt: "desc" },
        include: { messages: { orderBy: { createdAt: "asc" }, take: 100, include: { user: { select: { name: true } } } } },
      });
      const automations = await db.automation.findMany({
        where: { workspaceId: ws.id, enabled: true },
        orderBy: { createdAt: "asc" },
        take: plan.automations,
        select: { id: true, trigger: true },
      });
      const ai = (ws.ai ?? {}) as AiSettings;
      socket.emit("init", {
        widget: widgetSettings(ws.widget),
        branding: !plan.removeBranding,
        whatsapp: waLink(ws, plan.channels.includes("WHATSAPP")),
        callMe: (() => {
          const v = voiceSettings(ws.voice);
          return v.callMe && !voiceBlocked(ws, v);
        })(),
        // The business line, for tap-to-call next to "Call me".
        voiceNumber: (() => {
          const v = voiceSettings(ws.voice);
          return !voiceBlocked(ws, v) ? v.number : null;
        })(),
        workspaceName: ws.name,
        agentsOnline: agentsOnlineCount(ws.id),
        aiName: ai.enabled ? ai.name || "Assistant" : null,
        visitor: { name: visitor?.name ?? null, email: visitor?.email ?? null, visits: visitor?.visits ?? 1 },
        messages: conv?.messages.filter((m) => m.senderType !== "SYSTEM").map(msgDto) ?? [],
        automations,
      });

      // Basic flood protection: 12 messages / 20 s per socket.
      let bucket: number[] = [];
      const allow = () => {
        const t = Date.now();
        bucket = bucket.filter((x) => t - x < 20_000);
        if (bucket.length >= 12) return false;
        bucket.push(t);
        return true;
      };

      socket.on("page", async (p: { url?: string; title?: string }) => {
        const u = str(p?.url, 1000);
        if (!u) return;
        url = u;
        title = str(p?.title, 300);
        if (!lv || !visitor || u === lv.url) return;
        lv.url = u;
        lv.title = title;
        lv.pageSince = Date.now();
        await db.pageView.create({ data: { visitorId: visitor.id, url: u, title: lv.title } });
        await db.visitor.update({ where: { id: visitor.id }, data: { lastSeenAt: new Date() } });
        emitAgents(ws.id, "visitor:page", { visitor: visitorDto(visitor), live: lv });
      });

      socket.on("message", async (p: { body?: string }, ack?: (r: unknown) => void) => {
        if (!allow()) return ack?.({ error: "Slow down a little." });
        const body = str(p?.body, 4000).trim();
        if (!body) return ack?.({ error: "Empty message" });
        const me = await goLive(); // writing a message is a human action
        const fresh = await db.workspace.findUniqueOrThrow({ where: { id: ws.id } });
        const v = await db.visitor.findUniqueOrThrow({ where: { id: me.id } });
        const r = await ingestVisitorMessage({ workspace: fresh, visitor: v, channel: "WEB", body });
        if (lv) lv.typing = undefined;
        ack?.({ ok: true, id: r?.message.id });
      });

      socket.on("typing", (p: { text?: string }) => {
        if (!lv || !visitor) return;
        const text = str(p?.text, 500);
        lv.typing = text || undefined;
        emitAgents(ws.id, "visitor:typing", {
          visitorId: visitor.id,
          // Live typing preview is a Growth/Pro feature; others just see "typing…"
          text: plan.typingPreview ? text : text ? "…" : "",
        });
      });

      socket.on("identify", async (p: { name?: string; email?: string }) => {
        const email = str(p?.email, 200).trim();
        const name = str(p?.name, 120).trim();
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
        const me = await goLive();
        const v = await db.visitor.update({
          where: { id: me.id },
          data: { ...(email ? { email } : {}), ...(name ? { name } : {}) },
        });
        emitAgents(ws.id, "visitor:update", visitorDto(v));
      });

      socket.on("automation", async (p: { id?: string }) => {
        const id = str(p?.id, 40);
        if (!lv || !visitor) return; // automations only for verified people, never for crawlers
        const k = `${visitor.id}:${id}`;
        if (!id || firedAutomations.has(k)) return;
        const auto = await db.automation.findFirst({ where: { id, workspaceId: ws.id, enabled: true } });
        if (!auto) return;
        firedAutomations.add(k);
        setTimeout(() => firedAutomations.delete(k), 24 * 3600_000);
        let conv = await db.conversation.findFirst({ where: { visitorId: visitor.id, channel: "WEB", status: "OPEN" } });
        conv ??= await db.conversation.create({ data: { workspaceId: ws.id, visitorId: visitor.id, channel: "WEB", unread: 0 } });
        await db.automation.update({ where: { id }, data: { fired: { increment: 1 } } });
        await postMessage({ conversationId: conv.id, senderType: "BOT", body: auto.message });
        socket.emit("open", { reason: "automation" });
      });

      socket.on("disconnect", () => {
        if (!lv || !visitor) return;
        const v = visitor;
        lv.sockets--;
        if (lv.sockets > 0) return;
        const t = setTimeout(async () => {
          offlineTimers.delete(v.id);
          live.delete(v.id);
          await db.visitor.update({ where: { id: v.id }, data: { lastSeenAt: new Date() } }).catch(() => {});
          emitAgents(ws.id, "visitor:offline", { visitorId: v.id });
        }, OFFLINE_GRACE_MS);
        offlineTimers.set(v.id, t);
      });
    } catch (e) {
      console.error("[visitor socket]", e);
      socket.disconnect(true);
    }
  });

  // -------------------------------------------------------------------------
  // Agents (dashboard + mobile app)
  // -------------------------------------------------------------------------
  io.of("/agent").use(async (socket, next) => {
    const token = str(socket.handshake.auth?.token, 2000) || cookieToken(str(socket.handshake.headers.cookie, 4000));
    const s = await verifySession(token);
    if (!s) return next(new Error("unauthorized"));
    const m = await db.membership.findUnique({
      where: { userId_workspaceId: { userId: s.userId, workspaceId: s.workspaceId } },
      include: { user: true },
    });
    if (!m) return next(new Error("unauthorized"));
    socket.data = { userId: s.userId, workspaceId: s.workspaceId, name: m.user.name };
    next();
  });

  io.of("/agent").on("connection", (socket) => {
    const { userId, workspaceId, name } = socket.data as { userId: string; workspaceId: string; name: string };
    socket.join(roomWs(workspaceId));
    let agents = hub.agentsOnline.get(workspaceId);
    if (!agents) hub.agentsOnline.set(workspaceId, (agents = new Map()));
    agents.set(userId, (agents.get(userId) ?? 0) + 1);
    io.of("/visitor").to(`wsv:${workspaceId}`).emit("agents", { online: agents.size });
    emitAgents(workspaceId, "agents:online", { count: agents.size });

    socket.on("typing", async (p: { conversationId?: string; typing?: boolean }) => {
      const conv = await db.conversation.findFirst({ where: { id: str(p?.conversationId, 40), workspaceId } });
      if (conv?.channel === "WEB") emitVisitor(conv.visitorId, "agent:typing", { name, typing: Boolean(p?.typing) });
    });

    socket.on("seen", async (p: { conversationId?: string }) => {
      const id = str(p?.conversationId, 40);
      const conv = await db.conversation.updateMany({ where: { id, workspaceId }, data: { unread: 0 } });
      if (conv.count) {
        const c = await db.conversation.findUnique({ where: { id }, include: { visitor: true } });
        if (c) emitAgents(workspaceId, "conversation:update", convDto(c));
      }
    });

    socket.on("disconnect", () => {
      const n = (agents!.get(userId) ?? 1) - 1;
      if (n <= 0) agents!.delete(userId);
      else agents!.set(userId, n);
      emitAgents(workspaceId, "agents:online", { count: agents!.size });
    });
  });

  return io;
}

function cookieToken(cookie: string) {
  const m = cookie.match(/(?:^|;\s*)amah_session=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : "";
}
