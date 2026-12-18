import { db } from "@/lib/db";
import { SITE_URL } from "@/lib/site";
import { completeCheckout } from "@/server/payments";

/** PayPal sends the customer back here after approving: capture the payment, then show the receipt. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const orderId = new URL(req.url).searchParams.get("token") ?? "";
  const link = await db.paymentLink.findUnique({ where: { id }, include: { workspace: true } });
  if (!link) return new Response("Not found", { status: 404 });
  let ok = false;
  try {
    ok = await completeCheckout(link, orderId);
  } catch (e) {
    console.error("[pay] capture", e instanceof Error ? e.message : e);
  }
  return Response.redirect(`${SITE_URL}/pay/${id}${ok ? "?paid=1" : "?error=capture"}`, 303);
}
