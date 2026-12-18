import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";
import { paypalConfigured } from "@/server/paypal";
import { payUrl, paymentCreds, paymentsConfig, savePaymentsConfig, testPaypalCreds } from "@/server/payments";

/** Payment account (for payment links) and recent payment links. */
export const GET = authed(async (_req, { workspace, user }) => {
  const c = paymentsConfig(workspace);
  const links = await db.paymentLink.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "desc" }, take: 10 });
  return json({
    connected: Boolean(paymentCreds(workspace)),
    provider: c.provider ?? null,
    env: c.env ?? null,
    clientId: c.clientId ? `${c.clientId.slice(0, 6)}…${c.clientId.slice(-4)}` : null,
    canUsePlatform: user.isSuperAdmin && paypalConfigured(),
    links: links.map((l) => ({ id: l.id, number: l.number, title: l.title, amount: l.amount, currency: l.currency, status: l.status, createdAt: l.createdAt, paidAt: l.paidAt, payerEmail: l.payerEmail, url: payUrl(l.id), conversationId: l.conversationId })),
  });
});

const Schema = z.discriminatedUnion("provider", [
  z.object({
    provider: z.literal("paypal"),
    env: z.enum(["sandbox", "live"]),
    clientId: z.string().trim().min(20, "Paste the Client ID from your PayPal app").max(200),
    secret: z.string().trim().min(20, "Paste the Secret from your PayPal app").max(200),
  }),
  z.object({ provider: z.literal("platform") }),
]);

export const PUT = authed(
  async (req, { workspace, user }) => {
    const r = await body(req, Schema);
    if ("error" in r) return r.error;
    if (r.data.provider === "platform") {
      if (!user.isSuperAdmin || !paypalConfigured()) return fail("Only Amah Live admins can use the platform PayPal account.", 403);
      await savePaymentsConfig(workspace.id, { provider: "platform", label: "Amah Live PayPal" });
      return json({ connected: true });
    }
    try {
      await testPaypalCreds({ env: r.data.env, clientId: r.data.clientId, secret: r.data.secret });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "PayPal didn't accept these keys.", 422);
    }
    await savePaymentsConfig(workspace.id, { provider: "paypal", env: r.data.env, clientId: r.data.clientId, secret: r.data.secret, label: "PayPal" });
    return json({ connected: true });
  },
  { ownerOnly: true },
);

export const DELETE = authed(
  async (_req, { workspace }) => {
    await savePaymentsConfig(workspace.id, null);
    return json({ connected: false });
  },
  { ownerOnly: true },
);
