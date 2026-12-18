import { fail, json } from "@/lib/api";
import { adminOnly, audit } from "@/lib/admin";
import { PLANS } from "@/lib/plans";
import { describeSettings, saveSetting, setting } from "@/server/config";
import { paypal } from "@/server/paypal";

const PAID = [
  ["STARTER", "PAYPAL_PLAN_STARTER"],
  ["GROWTH", "PAYPAL_PLAN_GROWTH"],
  ["PRO", "PAYPAL_PLAN_PRO"],
] as const;

/** Creates the Amah Live product and the monthly billing plans in PayPal for any plan ID not set yet. */
export const POST = adminOnly(async (_req, admin) => {
  if (!setting("PAYPAL_CLIENT_ID") || !setting("PAYPAL_CLIENT_SECRET")) return fail("Save the PayPal client ID and secret first.", 409);
  const missing = PAID.filter(([, key]) => !setting(key));
  if (!missing.length) return json({ created: [], settings: await describeSettings() });
  try {
    const product = await paypal<{ id: string }>("/v1/catalogs/products", {
      method: "POST",
      body: { name: "Amah Live", description: "Live chat, AI agent and visitor tracking", type: "SERVICE", category: "SOFTWARE", home_url: "https://live.amah.ai" },
    });
    const created: { plan: string; id: string; price: number }[] = [];
    for (const [plan, key] of missing) {
      const p = PLANS[plan];
      const r = await paypal<{ id: string }>("/v1/billing/plans", {
        method: "POST",
        body: {
          product_id: product.id,
          name: `Amah Live ${p.name}`,
          description: `Amah Live ${p.name} plan, billed monthly`,
          status: "ACTIVE",
          billing_cycles: [
            { frequency: { interval_unit: "MONTH", interval_count: 1 }, tenure_type: "REGULAR", sequence: 1, total_cycles: 0, pricing_scheme: { fixed_price: { value: p.price.toFixed(2), currency_code: "USD" } } },
          ],
          payment_preferences: { auto_bill_outstanding: true, setup_fee_failure_action: "CANCEL", payment_failure_threshold: 2 },
        },
      });
      await saveSetting(key, r.id);
      created.push({ plan, id: r.id, price: p.price });
    }
    await audit(admin, "paypal.plans_created", `PayPal ${setting("PAYPAL_ENV") ?? "sandbox"}`, { product: product.id, plans: created });
    return json({ created, settings: await describeSettings() });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "PayPal error", 502);
  }
});
