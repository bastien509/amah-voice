import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";
import { planOf } from "@/lib/plans";
import { convDto, emitAgents, hub, msgDto, postMessage } from "@/server/hub";

type P = { id: string };

export const GET = authed<P>(async (_req, { workspace }, { id }) => {
  const c = await db.conversation.findFirst({
    where: { id, workspaceId: workspace.id },
    include: {
      visitor: { include: { pageViews: { orderBy: { createdAt: "desc" }, take: planOf(workspace.plan).pageHistory ? 50 : 3 } } },
      messages: { orderBy: { createdAt: "asc" }, take: 300, include: { user: { select: { name: true } } } },
    },
  });
  if (!c) return fail("Conversation not found", 404);
  const liveOn = planOf(workspace.plan).liveVisitors;
  const live = liveOn ? (hub.live.get(workspace.id)?.get(c.visitorId) ?? null) : null;
  return json({
    conversation: convDto(c),
    messages: c.messages.map(msgDto),
    pageViews: c.visitor.pageViews.map((p) => ({ id: p.id, url: p.url, title: p.title, createdAt: p.createdAt })),
    live,
    pageHistoryLocked: !planOf(workspace.plan).pageHistory,
    liveLocked: !liveOn,
  });
});

const Patch = z.object({ status: z.enum(["OPEN", "SOLVED"]).optional(), aiActive: z.boolean().optional() });

export const PATCH = authed<P>(async (req, { workspace, user }, { id }) => {
  const r = await body(req, Patch);
  if ("error" in r) return r.error;
  const c = await db.conversation.findFirst({ where: { id, workspaceId: workspace.id } });
  if (!c) return fail("Conversation not found", 404);
  const updated = await db.conversation.update({ where: { id }, data: r.data, include: { visitor: true } });
  if (r.data.status && r.data.status !== c.status) {
    await postMessage({
      conversationId: id,
      senderType: "SYSTEM",
      body: r.data.status === "SOLVED" ? `${user.name} marked this chat as solved.` : `${user.name} reopened this chat.`,
    });
  }
  emitAgents(workspace.id, "conversation:update", convDto(updated));
  return json({ conversation: convDto(updated) });
});
