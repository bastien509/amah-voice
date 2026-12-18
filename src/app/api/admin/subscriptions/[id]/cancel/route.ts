import { db } from "@/lib/db";
import { fail, json } from "@/lib/api";
import { adminOnly, audit } from "@/lib/admin";
import { paypal } from "@/server/paypal";

/** Cancels a workspace's PayPal subscription (no further charges) and moves it to Free. */
export const POST = adminOnly<{ id: string }>(async (_req, admin, { id }) => {
  const ws = await db.workspace.findUnique({ where: { id } });
  if (!ws) return fail("Workspace not found", 404);
  if (!ws.paypalSubId) return fail("This workspace has no PayPal subscription.", 409);
  try {
    await paypal(`/v1/billing/subscriptions/${ws.paypalSubId}/cancel`, { method: "POST", body: { reason: "Cancelled by Amah Live admin" } });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "PayPal error", 502);
  }
  await db.workspace.update({ where: { id }, data: { plan: "FREE", subStatus: "CANCELLED", paypalSubId: null } });
  await audit(admin, "subscription.cancel", `${ws.name} (${ws.id})`, { paypalSubId: ws.paypalSubId });
  return json({ ok: true });
});
