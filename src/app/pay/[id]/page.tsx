import { notFound } from "next/navigation";
import { CheckCircle2, Lock } from "lucide-react";
import { db } from "@/lib/db";
import { money, type LineItem } from "@/server/payments";
import { PrintButton } from "./print-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payment", robots: { index: false, follow: false } };

const ERRORS: Record<string, string> = {
  checkout: "We couldn't open PayPal right now. Please try again in a moment.",
  capture: "The payment wasn't completed. You haven't been charged twice — please try again.",
};

export default async function PayPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ paid?: string; error?: string }> }) {
  const { id } = await params;
  const q = await searchParams;
  const link = await db.paymentLink.findUnique({ where: { id }, include: { workspace: { select: { name: true, websiteUrl: true } } } });
  if (!link) notFound();
  const items = link.items as unknown as LineItem[];
  const paid = link.status === "paid";
  const date = (paid ? link.paidAt! : link.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

  return (
    <main className="min-h-dvh bg-background px-4 py-10 sm:py-16">
      <div className="mx-auto max-w-lg">
        <div className="overflow-hidden rounded-2xl border bg-card shadow-sm print:shadow-none">
          <header className="flex items-start justify-between gap-4 border-b p-6">
            <div>
              <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{paid ? "Receipt" : "Invoice"}</div>
              <h1 className="mt-1 text-xl font-semibold text-ink">{link.workspace.name}</h1>
              {link.workspace.websiteUrl && <div className="text-sm text-muted-foreground">{link.workspace.websiteUrl.replace(/^https?:\/\//, "")}</div>}
            </div>
            <div className="text-right text-sm">
              <div className="font-medium text-ink">#{link.number}</div>
              <div className="text-muted-foreground">{date}</div>
              {paid ? (
                <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="size-3.5" /> Paid
                </span>
              ) : (
                <span className="mt-2 inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">Due</span>
              )}
            </div>
          </header>

          <div className="p-6">
            <div className="text-sm font-medium text-ink">{link.title}</div>
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2 font-medium">Item</th>
                  <th className="py-2 text-right font-medium">Qty</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i, n) => (
                  <tr key={n} className="border-b last:border-0">
                    <td className="py-2.5 text-ink">{i.name}</td>
                    <td className="py-2.5 text-right tabular-nums">{i.quantity}</td>
                    <td className="py-2.5 text-right tabular-nums">{money(i.quantity * i.unitPrice, link.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-4 flex items-baseline justify-between border-t pt-4">
              <span className="text-sm font-medium text-ink">Total</span>
              <span className="text-2xl font-semibold text-ink tabular-nums">{money(link.amount, link.currency)}</span>
            </div>
            {link.note && <p className="mt-3 text-sm text-muted-foreground">{link.note}</p>}

            {q.error && ERRORS[q.error] && !paid && (
              <p role="alert" className="mt-5 rounded-lg bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {ERRORS[q.error]}
              </p>
            )}

            {paid ? (
              <div className="mt-6 space-y-3">
                <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">
                  {q.paid ? "Thank you! Your payment went through." : "This invoice has been paid."}
                  {link.payerEmail && <span className="block text-emerald-800/80">Paid with PayPal ({link.payerEmail})</span>}
                </div>
                <div className="print:hidden">
                  <PrintButton />
                </div>
              </div>
            ) : link.status === "open" ? (
              <div className="mt-6 space-y-2">
                <a
                  href={`/api/pay/${link.id}/checkout`}
                  className="flex h-12 w-full items-center justify-center rounded-xl bg-[#FFC439] text-[15px] font-semibold text-[#111] transition-colors hover:bg-[#f2b72f] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  Pay {money(link.amount, link.currency)} with PayPal
                </a>
                <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                  <Lock className="size-3.5" /> Secure checkout by PayPal. Card or PayPal balance.
                </p>
              </div>
            ) : (
              <p className="mt-6 rounded-lg bg-muted p-3 text-sm text-muted-foreground">This payment link is no longer active.</p>
            )}
          </div>
        </div>
        <p className="mt-6 text-center text-xs text-muted-foreground">Payments by Amah Live for {link.workspace.name}</p>
      </div>
    </main>
  );
}
