import { db } from "@/lib/db";
import { authed, json } from "@/lib/api";
import { planOf } from "@/lib/plans";
import { hub, visitorDto } from "@/server/hub";

export const GET = authed(async (_req, { workspace }) => {
  const live = hub.live.get(workspace.id) ?? new Map();
  if (!planOf(workspace.plan).liveVisitors) {
    // Free plan: only the count, as a preview of what upgrading unlocks.
    return json(
      { error: "Live visitors is available on Starter and above.", locked: true, count: live.size, visitors: [] },
      { status: 402 },
    );
  }
  const ids = [...live.keys()];
  const visitors = ids.length ? await db.visitor.findMany({ where: { id: { in: ids } } }) : [];
  const open = ids.length
    ? await db.conversation.findMany({ where: { visitorId: { in: ids }, status: "OPEN" }, select: { id: true, visitorId: true } })
    : [];
  const convByVisitor = new Map(open.map((c) => [c.visitorId, c.id]));
  return json({
    visitors: visitors
      .map((v) => ({ visitor: visitorDto(v), live: live.get(v.id), conversationId: convByVisitor.get(v.id) ?? null }))
      .sort((a, b) => (b.live?.since ?? 0) - (a.live?.since ?? 0)),
  });
});
