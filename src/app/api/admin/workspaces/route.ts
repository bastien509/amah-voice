import { db } from "@/lib/db";
import { json } from "@/lib/api";
import { adminOnly } from "@/lib/admin";
import { hub } from "@/server/hub";

export const GET = adminOnly(async (req) => {
  const u = new URL(req.url);
  const q = u.searchParams.get("q")?.trim();
  const plan = u.searchParams.get("plan");
  const list = await db.workspace.findMany({
    where: {
      ...(plan && ["FREE", "STARTER", "GROWTH", "PRO"].includes(plan) ? { plan: plan as never } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { websiteUrl: { contains: q, mode: "insensitive" } },
              { members: { some: { user: { email: { contains: q, mode: "insensitive" } } } } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      members: { where: { role: "OWNER" }, take: 1, include: { user: { select: { email: true, name: true } } } },
      _count: { select: { members: true, conversations: true, payments: true } },
    },
  });
  return json({
    workspaces: list.map((w) => ({
      id: w.id,
      name: w.name,
      websiteUrl: w.websiteUrl,
      plan: w.plan,
      subStatus: w.subStatus,
      paypalSubId: w.paypalSubId,
      suspended: w.suspended,
      createdAt: w.createdAt,
      installedAt: w.installedAt,
      periodStart: w.periodStart,
      convUsed: w.convUsed,
      aiUsed: w.aiUsed,
      owner: w.members[0]?.user ?? null,
      members: w._count.members,
      conversations: w._count.conversations,
      payments: w._count.payments,
      liveVisitors: hub.live.get(w.id)?.size ?? 0,
    })),
  });
});
