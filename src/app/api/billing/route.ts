import { authed, json } from "@/lib/api";
import { PLAN_ORDER, PLANS, planOf } from "@/lib/plans";
import { paypalConfigured, paypalPlanIds } from "@/server/paypal";
import { setting } from "@/server/config";

export const GET = authed(async (_req, { workspace }) => {
  const ids = paypalPlanIds();
  return json({
    plan: workspace.plan,
    subStatus: workspace.subStatus,
    hasSubscription: Boolean(workspace.paypalSubId),
    usage: { conversations: workspace.convUsed, ai: workspace.aiUsed, periodStart: workspace.periodStart },
    current: planOf(workspace.plan),
    plans: PLAN_ORDER.map((id) => ({
      ...PLANS[id],
      conversations: Number.isFinite(PLANS[id].conversations) ? PLANS[id].conversations : null,
      paypalPlanId: ids[id as keyof typeof ids] ?? null,
    })),
    paypal: paypalConfigured() ? { clientId: setting("PAYPAL_CLIENT_ID"), env: setting("PAYPAL_ENV") ?? "sandbox" } : null,
    workspaceId: workspace.id,
  });
});
