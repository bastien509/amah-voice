import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";
import { planOf } from "@/lib/plans";
import { emitAgents, hub, visitorDto } from "@/server/hub";

type P = { id: string };

export const GET = authed<P>(async (_req, { workspace }, { id }) => {
  const v = await db.visitor.findFirst({
    where: { id, workspaceId: workspace.id },
    include: {
      pageViews: { orderBy: { createdAt: "desc" }, take: planOf(workspace.plan).pageHistory ? 100 : 3 },
      conversations: { orderBy: { lastMessageAt: "desc" }, take: 20, select: { id: true, status: true, channel: true, lastMessage: true, lastMessageAt: true } },
    },
  });
  if (!v) return fail("Visitor not found", 404);
  return json({
    visitor: visitorDto(v),
    live: planOf(workspace.plan).liveVisitors ? (hub.live.get(workspace.id)?.get(v.id) ?? null) : null,
    liveLocked: !planOf(workspace.plan).liveVisitors,
    pageViews: v.pageViews.map((p) => ({ id: p.id, url: p.url, title: p.title, createdAt: p.createdAt })),
    conversations: v.conversations,
    pageHistoryLocked: !planOf(workspace.plan).pageHistory,
  });
});

const Patch = z.object({
  name: z.string().trim().max(120).optional(),
  email: z.string().trim().email().max(200).optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional(),
  notes: z.string().max(4000).optional(),
});

export const PATCH = authed<P>(async (req, { workspace }, { id }) => {
  const r = await body(req, Patch);
  if ("error" in r) return r.error;
  const found = await db.visitor.findFirst({ where: { id, workspaceId: workspace.id } });
  if (!found) return fail("Visitor not found", 404);
  const v = await db.visitor.update({ where: { id }, data: { ...r.data, email: r.data.email || undefined } });
  emitAgents(workspace.id, "visitor:update", visitorDto(v));
  return json({ visitor: visitorDto(v) });
});
