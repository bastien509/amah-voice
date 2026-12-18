import { db } from "@/lib/db";
import { json } from "@/lib/api";
import { adminOnly } from "@/lib/admin";
import { PLAN_ORDER, PLANS } from "@/lib/plans";
import { hub } from "@/server/hub";
import { aiConfigured } from "@/server/ai";
import { paypalConfigured } from "@/server/paypal";
import { pushConfigured } from "@/server/push";

// Estimated cost per AI conversation (Claude Haiku 5.5), see docs/pricing-analysis.md.
const AI_COST_PER_CONVERSATION = 0.005;

export const GET = adminOnly(async () => {
  const since30 = new Date(Date.now() - 30 * 24 * 3600_000);
  const [workspaces, users, conv30, msgs30, payments30, paymentsAll, signups] = await Promise.all([
    db.workspace.findMany({ select: { plan: true, subStatus: true, paypalSubId: true, suspended: true, aiUsed: true, installedAt: true } }),
    db.user.count(),
    db.conversation.count({ where: { createdAt: { gte: since30 }, messages: { some: { senderType: { in: ["VISITOR", "AGENT"] } } } } }),
    db.message.count({ where: { createdAt: { gte: since30 } } }),
    db.payment.aggregate({ where: { createdAt: { gte: since30 } }, _sum: { amount: true }, _count: true }),
    db.payment.aggregate({ _sum: { amount: true }, _count: true }),
    db.workspace.findMany({ where: { createdAt: { gte: since30 } }, select: { createdAt: true } }),
  ]);

  const byPlan = Object.fromEntries(PLAN_ORDER.map((p) => [p, { total: 0, paying: 0, complimentary: 0 }]));
  let mrr = 0;
  for (const w of workspaces) {
    const row = byPlan[w.plan];
    row.total++;
    if (w.plan !== "FREE") {
      if (w.paypalSubId && w.subStatus === "ACTIVE") {
        row.paying++;
        mrr += PLANS[w.plan].price;
      } else row.complimentary++;
    }
  }
  const aiConversations = workspaces.reduce((s, w) => s + w.aiUsed, 0);

  const days: { date: string; signups: number }[] = [];
  for (let i = 29; i >= 0; i--) days.push({ date: new Date(Date.now() - i * 24 * 3600_000).toISOString().slice(0, 10), signups: 0 });
  const idx = new Map(days.map((d, i) => [d.date, i]));
  for (const s of signups) {
    const i = idx.get(s.createdAt.toISOString().slice(0, 10));
    if (i !== undefined) days[i].signups++;
  }

  let liveVisitors = 0;
  for (const m of hub.live.values()) liveVisitors += m.size;
  let agentsOnline = 0;
  for (const m of hub.agentsOnline.values()) agentsOnline += m.size;

  return json({
    workspaces: workspaces.length,
    installed: workspaces.filter((w) => w.installedAt).length,
    suspended: workspaces.filter((w) => w.suspended).length,
    users,
    byPlan,
    mrr,
    revenue30: payments30._sum.amount ?? 0,
    payments30: payments30._count,
    revenueAll: paymentsAll._sum.amount ?? 0,
    conversations30: conv30,
    messages30: msgs30,
    aiConversations,
    aiCostEstimate: Math.round(aiConversations * AI_COST_PER_CONVERSATION * 100) / 100,
    liveVisitors,
    agentsOnline,
    signupDays: days,
    services: { ai: aiConfigured(), paypal: paypalConfigured(), push: pushConfigured() },
  });
});
