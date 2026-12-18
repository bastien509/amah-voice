import { db } from "@/lib/db";
import { authed, fail, json } from "@/lib/api";
import { paypal } from "@/server/paypal";

export const POST = authed(
  async (_req, { workspace }) => {
    if (!workspace.paypalSubId) return fail("There's no active subscription.", 409);
    try {
      await paypal(`/v1/billing/subscriptions/${workspace.paypalSubId}/cancel`, { method: "POST", body: { reason: "Cancelled from dashboard" } });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Couldn't reach PayPal", 502);
    }
    await db.workspace.update({ where: { id: workspace.id }, data: { plan: "FREE", subStatus: "CANCELLED", paypalSubId: null } });
    return json({ plan: "FREE" });
  },
  { ownerOnly: true },
);
