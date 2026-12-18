import { db } from "@/lib/db";
import { SITE_URL } from "@/lib/site";
import { startCheckout } from "@/server/payments";

/** "Pay with PayPal": creates a fresh PayPal order for the link and sends the customer to PayPal. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const link = await db.paymentLink.findUnique({ where: { id }, include: { workspace: true } });
  if (!link) return new Response("Not found", { status: 404 });
  if (link.status !== "open") return Response.redirect(`${SITE_URL}/pay/${id}`, 303);
  try {
    return Response.redirect(await startCheckout(link), 303);
  } catch (e) {
    console.error("[pay] checkout", e instanceof Error ? e.message : e);
    return Response.redirect(`${SITE_URL}/pay/${id}?error=checkout`, 303);
  }
}
