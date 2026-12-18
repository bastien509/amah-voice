import { db } from "@/lib/db";
import { json } from "@/lib/api";
import { adminOnly } from "@/lib/admin";
import { PLANS } from "@/lib/plans";
import { setting } from "@/server/config";

export const GET = adminOnly(async () => {
  const [payments, subs] = await Promise.all([
    db.payment.findMany({ orderBy: { createdAt: "desc" }, take: 300, include: { workspace: { select: { id: true, name: true } } } }),
    db.workspace.findMany({
      where: { OR: [{ paypalSubId: { not: null } }, { plan: { not: "FREE" } }] },
      orderBy: { createdAt: "desc" },
      include: { members: { where: { role: "OWNER" }, take: 1, include: { user: { select: { email: true } } } } },
    }),
  ]);
  const months = new Map<string, number>();
  for (const p of payments) {
    const m = p.createdAt.toISOString().slice(0, 7);
    months.set(m, (months.get(m) ?? 0) + p.amount);
  }
  const live = setting("PAYPAL_ENV") === "live";
  return json({
    payments: payments.map((p) => ({ id: p.id, amount: p.amount, currency: p.currency, status: p.status, createdAt: p.createdAt, paypalTxnId: p.paypalTxnId, workspace: p.workspace })),
    byMonth: [...months.entries()].sort().map(([month, total]) => ({ month, total: Math.round(total * 100) / 100 })),
    subscriptions: subs.map((w) => ({
      workspaceId: w.id,
      name: w.name,
      owner: w.members[0]?.user.email ?? null,
      plan: w.plan,
      price: PLANS[w.plan].price,
      subStatus: w.subStatus,
      paypalSubId: w.paypalSubId,
      billing: w.paypalSubId ? "paypal" : "complimentary",
      paypalUrl: w.paypalSubId ? `https://www.${live ? "" : "sandbox."}paypal.com/billing/subscriptions/${w.paypalSubId}` : null,
    })),
  });
});
