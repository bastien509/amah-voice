import { fail, json } from "@/lib/api";
import { adminOnly, audit } from "@/lib/admin";
import { describeSettings, saveSetting, setting } from "@/server/config";
import { paypal } from "@/server/paypal";

const URL_ = "https://live.amah.ai/api/webhooks/paypal";
const EVENTS = [
  "BILLING.SUBSCRIPTION.ACTIVATED",
  "BILLING.SUBSCRIPTION.SUSPENDED",
  "BILLING.SUBSCRIPTION.PAYMENT.FAILED",
  "BILLING.SUBSCRIPTION.CANCELLED",
  "BILLING.SUBSCRIPTION.EXPIRED",
  "PAYMENT.SALE.COMPLETED",
];

/** Registers Amah Live's webhook in PayPal (or reuses the existing one for this URL) and saves its ID. */
export const POST = adminOnly(async (_req, admin) => {
  if (!setting("PAYPAL_CLIENT_ID") || !setting("PAYPAL_CLIENT_SECRET")) return fail("Save the PayPal client ID and secret first.", 409);
  try {
    const { webhooks } = await paypal<{ webhooks: { id: string; url: string }[] }>("/v1/notifications/webhooks");
    const existing = webhooks.find((w) => w.url === URL_);
    let id: string;
    if (existing) {
      await paypal(`/v1/notifications/webhooks/${existing.id}`, {
        method: "PATCH",
        body: [{ op: "replace", path: "/event_types", value: EVENTS.map((name) => ({ name })) }],
      });
      id = existing.id;
    } else {
      id = (await paypal<{ id: string }>("/v1/notifications/webhooks", { method: "POST", body: { url: URL_, event_types: EVENTS.map((name) => ({ name })) } })).id;
    }
    await saveSetting("PAYPAL_WEBHOOK_ID", id);
    await audit(admin, existing ? "paypal.webhook_updated" : "paypal.webhook_created", URL_, { id, events: EVENTS });
    return json({ id, reused: Boolean(existing), settings: await describeSettings() });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "PayPal error", 502);
  }
});
