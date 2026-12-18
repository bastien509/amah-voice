"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ExternalLink, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AdminHeader, PlanBadge, money } from "@/components/admin/shell";
import { api } from "@/lib/client";

interface Sales {
  payments: { id: string; amount: number; currency: string; status: string; createdAt: string; paypalTxnId: string; workspace: { id: string; name: string } | null }[];
  byMonth: { month: string; total: number }[];
  subscriptions: {
    workspaceId: string;
    name: string;
    owner: string | null;
    plan: string;
    price: number;
    subStatus: string;
    paypalSubId: string | null;
    billing: "paypal" | "complimentary";
    paypalUrl: string | null;
  }[];
}

export default function AdminSales() {
  const [d, setD] = useState<Sales | null>(null);
  const [cancelling, setCancelling] = useState<Sales["subscriptions"][number] | null>(null);
  const load = () =>
    api<Sales>("/api/admin/sales")
      .then(setD)
      .catch((e) => toast.error(e.message));
  useEffect(() => {
    load();
  }, []);

  async function cancel() {
    if (!cancelling) return;
    try {
      await api(`/api/admin/subscriptions/${cancelling.workspaceId}/cancel`, { method: "POST" });
      toast.success(`PayPal subscription cancelled for ${cancelling.name}`);
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't cancel");
    }
    setCancelling(null);
  }

  if (!d)
    return (
      <div className="flex justify-center py-24 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );

  const max = Math.max(1, ...d.byMonth.map((m) => m.total));
  const paying = d.subscriptions.filter((s) => s.billing === "paypal" && s.subStatus === "ACTIVE");

  return (
    <div>
      <AdminHeader
        title="Sales & payments"
        description="Subscriptions and payments received through PayPal. Refunds and disputes are handled in your PayPal dashboard."
      />
      <div className="space-y-6 p-4 lg:p-8">
        <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="rounded-2xl border bg-card p-5">
            <h2 className="text-sm font-semibold text-ink">Revenue by month</h2>
            {d.byMonth.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">No payments yet. They appear here as PayPal confirms each charge.</p>
            ) : (
              <ul className="mt-4 space-y-2">
                {d.byMonth.map((m) => (
                  <li key={m.month} className="grid grid-cols-[70px_1fr_90px] items-center gap-3 text-sm">
                    <span className="text-muted-foreground">{m.month}</span>
                    <span className="h-2.5 rounded-full bg-primary" style={{ width: `${(m.total / max) * 100}%` }} />
                    <span className="text-right font-medium tabular-nums">{money(m.total)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-2xl border bg-card p-5">
            <div className="text-[13px] text-muted-foreground">Active PayPal subscriptions</div>
            <div className="mt-2 text-[28px] font-semibold text-ink tabular-nums">{paying.length}</div>
            <div className="mt-1 text-xs text-muted-foreground">{money(paying.reduce((s, x) => s + x.price, 0))} per month</div>
          </div>
        </section>

        <section className="overflow-x-auto rounded-2xl border bg-card">
          <h2 className="border-b px-4 py-3 text-sm font-semibold text-ink">Subscriptions</h2>
          {d.subscriptions.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No paid workspaces yet.</p>
          ) : (
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">Workspace</th>
                  <th className="px-4 py-2.5 font-medium">Plan</th>
                  <th className="px-4 py-2.5 font-medium">Billing</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {d.subscriptions.map((s) => (
                  <tr key={s.workspaceId} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <div className="font-medium text-ink">{s.name}</div>
                      <div className="text-xs text-muted-foreground">{s.owner}</div>
                    </td>
                    <td className="px-4 py-3">
                      <PlanBadge plan={s.plan} /> <span className="ml-1 text-xs text-muted-foreground">{money(s.price)}/mo</span>
                    </td>
                    <td className="px-4 py-3 text-xs">{s.billing === "paypal" ? <span className="font-mono">{s.paypalSubId}</span> : <span className="text-amber-700">Free of charge</span>}</td>
                    <td className="px-4 py-3 text-xs">{s.subStatus.toLowerCase()}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {s.paypalUrl && (
                        <Button variant="ghost" size="sm" render={<a href={s.paypalUrl} target="_blank" rel="noreferrer" />}>
                          <ExternalLink className="size-3.5" /> PayPal
                        </Button>
                      )}
                      {s.paypalSubId && (
                        <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setCancelling(s)}>
                          <XCircle className="size-3.5" /> Cancel
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="overflow-x-auto rounded-2xl border bg-card">
          <h2 className="border-b px-4 py-3 text-sm font-semibold text-ink">Payments received</h2>
          {d.payments.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No payments recorded yet.</p>
          ) : (
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium">Workspace</th>
                  <th className="px-4 py-2.5 text-right font-medium">Amount</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">PayPal transaction</th>
                </tr>
              </thead>
              <tbody>
                {d.payments.map((p) => (
                  <tr key={p.id} className="border-b last:border-0">
                    <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(p.createdAt).toLocaleDateString()}</td>
                    <td className="px-4 py-3">{p.workspace?.name ?? <span className="text-muted-foreground">Deleted workspace</span>}</td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums">
                      {p.amount.toFixed(2)} {p.currency}
                    </td>
                    <td className="px-4 py-3 text-xs">{p.status}</td>
                    <td className="px-4 py-3 font-mono text-xs">{p.paypalTxnId}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <AlertDialog open={Boolean(cancelling)} onOpenChange={(o) => !o && setCancelling(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel {cancelling?.name}&apos;s subscription?</AlertDialogTitle>
            <AlertDialogDescription>
              PayPal stops charging this customer and the workspace moves to the Free plan right away. Past payments are not refunded. This can&apos;t be undone; the customer would have to subscribe again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep subscription</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={cancel}>
              Cancel subscription
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
