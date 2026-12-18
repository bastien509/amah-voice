import { db } from "@/lib/db";
import { planForPaypalId, verifyWebhook } from "@/server/paypal";

interface Evt {
  event_type: string;
  resource: {
    id?: string;
    plan_id?: string;
    billing_agreement_id?: string;
    custom_id?: string;
    state?: string;
    amount?: { total?: string; currency?: string };
  };
}

export async function POST(req: Request) {
  const raw = await req.text();
  let evt: Evt;
  try {
    evt = JSON.parse(raw);
  } catch {
    return new Response("bad json", { status: 400 });
  }
  try {
    if (!(await verifyWebhook(req.headers, evt))) return new Response("unverified", { status: 401 });
  } catch (e) {
    console.error("[paypal] verify failed", e);
    return new Response("verify error", { status: 500 });
  }

  const subId = evt.event_type.startsWith("PAYMENT.SALE") ? evt.resource.billing_agreement_id : evt.resource.id;
  if (!subId) return new Response("ok");
  const ws = await db.workspace.findFirst({ where: { OR: [{ paypalSubId: subId }, ...(evt.resource.custom_id ? [{ id: evt.resource.custom_id }] : [])] } });
  if (!ws) return new Response("ok");

  switch (evt.event_type) {
    case "BILLING.SUBSCRIPTION.ACTIVATED": {
      const plan = evt.resource.plan_id ? planForPaypalId(evt.resource.plan_id) : null;
      await db.workspace.update({ where: { id: ws.id }, data: { subStatus: "ACTIVE", paypalSubId: subId, ...(plan ? { plan } : {}) } });
      break;
    }
    case "PAYMENT.SALE.COMPLETED":
      if (evt.resource.id) {
        await db.payment.upsert({
          where: { paypalTxnId: evt.resource.id },
          create: {
            paypalTxnId: evt.resource.id,
            paypalSubId: subId,
            workspaceId: ws.id,
            amount: Number(evt.resource.amount?.total ?? 0),
            currency: evt.resource.amount?.currency ?? "USD",
            status: evt.resource.state ?? "completed",
          },
          update: {},
        });
      }
      // New billing period paid: reset monthly usage.
      await db.workspace.update({ where: { id: ws.id }, data: { subStatus: "ACTIVE", periodStart: new Date(), convUsed: 0, aiUsed: 0 } });
      break;
    case "BILLING.SUBSCRIPTION.SUSPENDED":
    case "BILLING.SUBSCRIPTION.PAYMENT.FAILED":
      await db.workspace.update({ where: { id: ws.id }, data: { subStatus: "SUSPENDED" } });
      break;
    case "BILLING.SUBSCRIPTION.CANCELLED":
    case "BILLING.SUBSCRIPTION.EXPIRED":
      if (ws.paypalSubId === subId) {
        await db.workspace.update({ where: { id: ws.id }, data: { plan: "FREE", subStatus: "CANCELLED", paypalSubId: null } });
      }
      break;
  }
  return new Response("ok");
}
