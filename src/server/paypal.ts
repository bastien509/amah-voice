import type { PlanId } from "@/lib/plans";
import { setting } from "@/server/config";

const base = () => (setting("PAYPAL_ENV") === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com");

export const paypalConfigured = () => Boolean(setting("PAYPAL_CLIENT_ID") && setting("PAYPAL_CLIENT_SECRET"));

/** Maps our plans to the PayPal billing plan IDs created in the PayPal dashboard (or by scripts/paypal-setup.ts). */
export function paypalPlanIds(): Partial<Record<PlanId, string>> {
  return {
    STARTER: setting("PAYPAL_PLAN_STARTER") || undefined,
    GROWTH: setting("PAYPAL_PLAN_GROWTH") || undefined,
    PRO: setting("PAYPAL_PLAN_PRO") || undefined,
  };
}

export function planForPaypalId(paypalPlanId: string): PlanId | null {
  const e = Object.entries(paypalPlanIds()).find(([, v]) => v === paypalPlanId);
  return (e?.[0] as PlanId) ?? null;
}

let token: { v: string; exp: number; creds: string } | null = null;
async function accessToken() {
  const creds = `${setting("PAYPAL_CLIENT_ID")}:${setting("PAYPAL_CLIENT_SECRET")}`;
  if (token && token.creds === creds && token.exp > Date.now() + 60_000) return token.v;
  const r = await fetch(`${base()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      authorization: `Basic ${Buffer.from(`${setting("PAYPAL_CLIENT_ID")}:${setting("PAYPAL_CLIENT_SECRET")}`).toString("base64")}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!r.ok) throw new Error(`PayPal auth failed (${r.status})`);
  const j = (await r.json()) as { access_token: string; expires_in: number };
  token = { v: j.access_token, exp: Date.now() + j.expires_in * 1000, creds };
  return token.v;
}

export async function paypal<T = Record<string, unknown>>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const r = await fetch(`${base()}${path}`, {
    method: init.method ?? "GET",
    headers: { authorization: `Bearer ${await accessToken()}`, "content-type": "application/json" },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  if (r.status === 204) return {} as T;
  const j = (await r.json().catch(() => ({}))) as T & { message?: string };
  if (!r.ok) throw new Error(`PayPal ${path}: ${(j as { message?: string }).message ?? r.status}`);
  return j;
}

export interface PaypalSubscription {
  id: string;
  status: "APPROVAL_PENDING" | "APPROVED" | "ACTIVE" | "SUSPENDED" | "CANCELLED" | "EXPIRED";
  plan_id: string;
  custom_id?: string;
}

export const getSubscription = (id: string) => paypal<PaypalSubscription>(`/v1/billing/subscriptions/${encodeURIComponent(id)}`);

export async function verifyWebhook(headers: Headers, event: unknown) {
  const webhookId = setting("PAYPAL_WEBHOOK_ID");
  if (!webhookId) return false;
  const r = await paypal<{ verification_status: string }>("/v1/notifications/verify-webhook-signature", {
    method: "POST",
    body: {
      auth_algo: headers.get("paypal-auth-algo"),
      cert_url: headers.get("paypal-cert-url"),
      transmission_id: headers.get("paypal-transmission-id"),
      transmission_sig: headers.get("paypal-transmission-sig"),
      transmission_time: headers.get("paypal-transmission-time"),
      webhook_id: webhookId,
      webhook_event: event,
    },
  });
  return r.verification_status === "SUCCESS";
}

/** Checks the PayPal credentials by requesting an access token. */
export async function testPaypal(): Promise<string> {
  if (!paypalConfigured()) throw new Error("PayPal client ID and secret are not both set.");
  token = null;
  await accessToken();
  return `Connected to PayPal ${setting("PAYPAL_ENV") === "live" ? "LIVE" : "sandbox"}.`;
}
