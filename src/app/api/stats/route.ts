import { db } from "@/lib/db";
import { authed, json } from "@/lib/api";
import { hub } from "@/server/hub";

export const GET = authed(async (_req, { workspace }) => {
  const since = new Date(Date.now() - 14 * 24 * 3600_000);
  const wsId = workspace.id;
  const [open, unassigned, convs, msgs, visitors] = await Promise.all([
    db.conversation.count({ where: { workspaceId: wsId, status: "OPEN", messages: { some: { senderType: { in: ["VISITOR", "AGENT"] } } } } }),
    db.conversation.count({ where: { workspaceId: wsId, status: "OPEN", assigneeId: null, unread: { gt: 0 } } }),
    db.conversation.findMany({ where: { workspaceId: wsId, createdAt: { gte: since } }, select: { createdAt: true, channel: true } }),
    db.message.findMany({
      where: { conversation: { workspaceId: wsId }, createdAt: { gte: since }, senderType: { in: ["AI", "AGENT", "BOT"] } },
      select: { senderType: true, createdAt: true },
    }),
    db.visitor.count({ where: { workspaceId: wsId, lastSeenAt: { gte: since }, channel: "WEB", verifiedAt: { not: null } } }),
  ]);

  const days: { date: string; conversations: number; ai: number; agent: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 3600_000).toISOString().slice(0, 10);
    days.push({ date: d, conversations: 0, ai: 0, agent: 0 });
  }
  const idx = new Map(days.map((d, i) => [d.date, i]));
  for (const c of convs) {
    const i = idx.get(c.createdAt.toISOString().slice(0, 10));
    if (i !== undefined) days[i].conversations++;
  }
  for (const m of msgs) {
    const i = idx.get(m.createdAt.toISOString().slice(0, 10));
    if (i === undefined) continue;
    if (m.senderType === "AI") days[i].ai++;
    if (m.senderType === "AGENT") days[i].agent++;
  }
  const byChannel = { WEB: 0, WHATSAPP: 0, MESSENGER: 0, TIKTOK: 0, PHONE: 0 } as Record<string, number>;
  for (const c of convs) byChannel[c.channel]++;
  const aiMsgs = msgs.filter((m) => m.senderType === "AI").length;
  const agentMsgs = msgs.filter((m) => m.senderType === "AGENT").length;

  return json({
    liveVisitors: hub.live.get(wsId)?.size ?? 0,
    openConversations: open,
    waiting: unassigned,
    visitors14d: visitors,
    conversations14d: convs.length,
    aiShare: aiMsgs + agentMsgs ? Math.round((aiMsgs / (aiMsgs + agentMsgs)) * 100) : 0,
    days,
    byChannel,
  });
});
