import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";
import { getSubscription, paypal, planForPaypalId } from "@/server/paypal";

// Called by the browser after the PayPal approval popup. We never trust the
// client: the subscription is read back from PayPal before the plan changes.
const Schema = z.object({ subscriptionId: z.string().trim().min(5).max(64) });

export const POST = authed(
  async (req, { workspace }) => {
    const r = await body(req, Schema);
    if ("error" in r) return r.error;
    let sub;
    try {
      sub = await getSubscription(r.data.subscriptionId);
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Couldn't reach PayPal", 502);
    }
    if (sub.custom_id && sub.custom_id !== workspace.id) return fail("This subscription belongs to another workspace.", 403);
    const plan = planForPaypalId(sub.plan_id);
    if (!plan) return fail("Unknown PayPal plan.", 422);
    if (!["ACTIVE", "APPROVED"].includes(sub.status)) return fail(`PayPal reports the subscription as ${sub.status.toLowerCase()}.`, 409);

    // Cancel the previous subscription when switching plans.
    if (workspace.paypalSubId && workspace.paypalSubId !== sub.id) {
      await paypal(`/v1/billing/subscriptions/${workspace.paypalSubId}/cancel`, { method: "POST", body: { reason: `Switched to ${plan}` } }).catch(() => {});
    }
    await db.workspace.update({
      where: { id: workspace.id },
      data: { plan, paypalSubId: sub.id, subStatus: "ACTIVE", periodStart: new Date(), convUsed: 0, aiUsed: 0 },
    });
    return json({ plan });
  },
  { ownerOnly: true },
);
