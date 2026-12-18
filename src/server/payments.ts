import type { PaymentLink, Workspace } from "@prisma/client";
import { db } from "@/lib/db";
import { SITE_URL } from "@/lib/site";
import { decryptSecret, encryptSecret, setting } from "@/server/config";
import { emitAgents, emitVisitor, msgDto } from "@/server/hub";
import { pushToWorkspace } from "@/server/push";

/**
 * Payment links: an invoice page + PayPal checkout for one order.
 * Money goes to the seller's own PayPal account. Platform admins may use Amah Live's PayPal.
 */

export interface PayCreds {
  env: "sandbox" | "live";
  clientId: string;
  secret: string;
}

/** What's stored in Workspace.paymentsConfig (the secret only encrypted). */
export interface PaymentsConfig {
  provider?: "paypal" | "platform";
  env?: "sandbox" | "live";
  clientId?: string;
  secretEnc?: string;
  label?: string;
}

export interface LineItem {
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface Card {
  kind: "payment" | "info";
  title: string;
  subtitle?: string;
  lines?: { label: string; value: string }[];
  price?: string;
  button?: { label: string; url: string };
  status?: "open" | "paid";
}

export const payUrl = (id: string) => `${SITE_URL}/pay/${id}`;
export const money = (n: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: 2 }).format(n);

export function paymentsConfig(ws: Pick<Workspace, "paymentsConfig">): PaymentsConfig {
  return (ws.paymentsConfig ?? {}) as PaymentsConfig;
}

/** The PayPal account that receives this workspace's payments, or null if none is connected. */
export function paymentCreds(ws: Pick<Workspace, "paymentsConfig">): PayCreds | null {
  const c = paymentsConfig(ws);
  if (c.provider === "platform") {
    const clientId = setting("PAYPAL_CLIENT_ID");
    const secret = setting("PAYPAL_CLIENT_SECRET");
    return clientId && secret ? { env: setting("PAYPAL_ENV") === "live" ? "live" : "sandbox", clientId, secret } : null;
  }
  if (c.provider === "paypal" && c.clientId && c.secretEnc) {
    try {
      return { env: c.env === "live" ? "live" : "sandbox", clientId: c.clientId, secret: decryptSecret(c.secretEnc) };
    } catch {
      return null;
    }
  }
  return null;
}

export const paymentsConnected = (ws: Pick<Workspace, "paymentsConfig">) => Boolean(paymentCreds(ws));

export async function savePaymentsConfig(workspaceId: string, cfg: { provider: "paypal" | "platform"; env?: "sandbox" | "live"; clientId?: string; secret?: string; label?: string } | null) {
  let data: PaymentsConfig = {};
  if (cfg?.provider === "platform") data = { provider: "platform", label: cfg.label };
  else if (cfg?.provider === "paypal") data = { provider: "paypal", env: cfg.env, clientId: cfg.clientId, secretEnc: cfg.secret ? encryptSecret(cfg.secret) : undefined, label: cfg.label };
  await db.workspace.update({ where: { id: workspaceId }, data: { paymentsConfig: data as object } });
}

// ---------------------------------------------------------------------------
// PayPal REST (Orders v2) with any account

const apiBase = (c: PayCreds) => (c.env === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com");
const tokens = new Map<string, { v: string; exp: number }>();

async function ppToken(c: PayCreds) {
  const key = `${c.env}:${c.clientId}:${c.secret.slice(-6)}`;
  const t = tokens.get(key);
  if (t && t.exp > Date.now() + 60_000) return t.v;
  const r = await fetch(`${apiBase(c)}/v1/oauth2/token`, {
    method: "POST",
    headers: { authorization: `Basic ${Buffer.from(`${c.clientId}:${c.secret}`).toString("base64")}`, "content-type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  if (!r.ok) throw new Error(r.status === 401 ? "PayPal didn't accept this Client ID and Secret." : `PayPal error ${r.status}`);
  const j = (await r.json()) as { access_token: string; expires_in: number };
  tokens.set(key, { v: j.access_token, exp: Date.now() + j.expires_in * 1000 });
  return j.access_token;
}

async function pp<T>(c: PayCreds, path: string, body?: unknown, extraHeaders: Record<string, string> = {}): Promise<T> {
  const r = await fetch(`${apiBase(c)}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { authorization: `Bearer ${await ppToken(c)}`, "content-type": "application/json", ...extraHeaders },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const j = (await r.json().catch(() => ({}))) as T & { message?: string; details?: { description?: string }[] };
  if (!r.ok) throw new Error(j.details?.[0]?.description ?? j.message ?? `PayPal error ${r.status}`);
  return j;
}

/** Checks keys (free call). */
export async function testPaypalCreds(c: PayCreds) {
  await ppToken(c);
  return `Connected to PayPal ${c.env === "live" ? "LIVE" : "sandbox"}.`;
}

/** Creates a PayPal order for a payment link and returns the URL where the customer approves it. */
export async function startCheckout(link: PaymentLink & { workspace: Workspace }): Promise<string> {
  const c = paymentCreds(link.workspace);
  if (!c) throw new Error("This business hasn't connected a payment account yet.");
  const items = link.items as unknown as LineItem[];
  const v = (n: number) => n.toFixed(2);
  const order = await pp<{ id: string; links: { rel: string; href: string }[] }>(
    c,
    "/v2/checkout/orders",
    {
      intent: "CAPTURE",
      purchase_units: [
        {
          reference_id: link.id,
          custom_id: link.id,
          invoice_id: `${link.workspaceId.slice(-6)}-${link.number}-${Date.now().toString(36)}`,
          description: link.title.slice(0, 127),
          amount: {
            currency_code: link.currency,
            value: v(link.amount),
            breakdown: { item_total: { currency_code: link.currency, value: v(link.amount) } },
          },
          items: items.map((i) => ({ name: i.name.slice(0, 127), quantity: String(i.quantity), unit_amount: { currency_code: link.currency, value: v(i.unitPrice) } })),
        },
      ],
      payment_source: {
        paypal: {
          experience_context: {
            brand_name: link.workspace.name.slice(0, 127),
            user_action: "PAY_NOW",
            shipping_preference: "NO_SHIPPING",
            return_url: `${SITE_URL}/api/pay/${link.id}/return`,
            cancel_url: payUrl(link.id),
          },
        },
      },
    },
    { "PayPal-Request-Id": `${link.id}-${Date.now()}` },
  );
  await db.paymentLink.update({ where: { id: link.id }, data: { providerOrderId: order.id } });
  const approve = order.links.find((l) => l.rel === "payer-action" || l.rel === "approve");
  if (!approve) throw new Error("PayPal didn't return a checkout link.");
  return approve.href;
}

/** Captures an approved order. Returns true when the money is received. */
export async function completeCheckout(link: PaymentLink & { workspace: Workspace }, orderId: string): Promise<boolean> {
  if (link.status === "paid") return true;
  if (link.providerOrderId !== orderId) return false;
  const c = paymentCreds(link.workspace);
  if (!c) return false;
  const r = await pp<{
    status: string;
    payer?: { email_address?: string; name?: { given_name?: string; surname?: string } };
    purchase_units?: { payments?: { captures?: { id: string; status: string; amount: { value: string; currency_code: string } }[] } }[];
  }>(c, `/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {}, { "PayPal-Request-Id": `cap-${orderId}` });
  const cap = r.purchase_units?.[0]?.payments?.captures?.[0];
  // Never trust the redirect alone: the captured amount must match the link.
  if (r.status !== "COMPLETED" || !cap || cap.status !== "COMPLETED" || Number(cap.amount.value) !== link.amount || cap.amount.currency_code !== link.currency) return false;
  const payerName = [r.payer?.name?.given_name, r.payer?.name?.surname].filter(Boolean).join(" ") || null;
  const updated = await db.paymentLink.update({
    where: { id: link.id },
    data: { status: "paid", paidAt: new Date(), captureId: cap.id, payerEmail: r.payer?.email_address ?? null, payerName },
  });
  await onPaid({ ...updated, workspace: link.workspace });
  return true;
}

/** Everything that happens when a customer pays: inbox, widget card, phone notification, live call. */
async function onPaid(link: PaymentLink & { workspace: Workspace }) {
  const total = money(link.amount, link.currency);
  if (link.cardMessageId) {
    const m = await db.message.findUnique({ where: { id: link.cardMessageId } });
    if (m?.card) {
      const card = { ...(m.card as unknown as Card), status: "paid" as const, button: undefined };
      const upd = await db.message.update({ where: { id: m.id }, data: { card: card as object }, include: { conversation: true } });
      emitVisitor(upd.conversation.visitorId, "message:update", msgDto(upd));
      emitAgents(link.workspaceId, "message:update", msgDto(upd));
    }
  }
  if (link.conversationId) {
    const msg = await db.message.create({
      data: {
        conversationId: link.conversationId,
        senderType: "SYSTEM",
        body: `✅ Payment received: ${total} · ${link.title}${link.payerName || link.payerEmail ? ` · ${[link.payerName, link.payerEmail].filter(Boolean).join(", ")}` : ""} · PayPal ${link.captureId}`,
      },
    });
    emitAgents(link.workspaceId, "message:new", msgDto(msg));
    // If the customer is still on the phone, the agent thanks them right away.
    const calls = (globalThis as unknown as { __voiceSessions?: Map<string, { paymentReceived(text: string): void }> }).__voiceSessions;
    calls?.get(link.conversationId)?.paymentReceived(`${total} for ${link.title}`);
  }
  void pushToWorkspace(link.workspaceId, {
    title: `💰 ${total} received`,
    body: `${link.title}${link.payerName ? ` · ${link.payerName}` : ""}`,
    data: link.conversationId ? { type: "conversation", conversationId: link.conversationId } : { type: "payment" },
  });
}

/** Creates a payment link and its card in the conversation (shown live in the visitor's chat window). */
export async function createPaymentLink(opts: {
  workspace: Workspace;
  conversationId?: string | null;
  title: string;
  items: LineItem[];
  currency?: string;
  note?: string;
  createdBy: "voice" | "agent";
}) {
  const currency = (opts.currency ?? "USD").toUpperCase();
  const amount = Math.round(opts.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0) * 100) / 100;
  const link = await db.paymentLink.create({
    data: {
      workspaceId: opts.workspace.id,
      conversationId: opts.conversationId ?? null,
      title: opts.title,
      items: opts.items as unknown as object,
      amount,
      currency,
      note: opts.note,
      createdBy: opts.createdBy,
    },
  });
  if (opts.conversationId) {
    const card: Card = {
      kind: "payment",
      title: opts.title,
      subtitle: `Invoice #${link.number} · ${opts.workspace.name}`,
      lines: opts.items.map((i) => ({ label: `${i.quantity > 1 ? `${i.quantity} × ` : ""}${i.name}`, value: money(i.quantity * i.unitPrice, currency) })),
      price: money(amount, currency),
      button: { label: "Pay now", url: payUrl(link.id) },
      status: "open",
    };
    const msg = await db.message.create({
      data: { conversationId: opts.conversationId, senderType: "AI", body: `💳 Payment link: ${opts.title} — ${money(amount, currency)}\n${payUrl(link.id)}`, card: card as object },
      include: { conversation: true },
    });
    await db.paymentLink.update({ where: { id: link.id }, data: { cardMessageId: msg.id } });
    emitVisitor(msg.conversation.visitorId, "message", msgDto(msg));
    emitAgents(opts.workspace.id, "message:new", msgDto(msg));
  }
  return { ...link, url: payUrl(link.id) };
}

/** Posts an information card (product, plan, page) to the visitor's chat window. */
export async function showCard(opts: { workspaceId: string; conversationId: string; card: Card; summary: string }) {
  const msg = await db.message.create({
    data: { conversationId: opts.conversationId, senderType: "AI", body: opts.summary, card: opts.card as object },
    include: { conversation: true },
  });
  emitVisitor(msg.conversation.visitorId, "message", msgDto(msg));
  emitAgents(opts.workspaceId, "message:new", msgDto(msg));
  return msg;
}
