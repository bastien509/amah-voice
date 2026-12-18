"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import { PageHeader } from "@/components/app/bits";
import { useApp } from "@/components/app/provider";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";

interface PlanRow {
  id: "FREE" | "STARTER" | "GROWTH" | "PRO";
  name: string;
  price: number;
  tagline: string;
  highlights: string[];
  paypalPlanId: string | null;
}
interface Billing {
  plan: PlanRow["id"];
  subStatus: string;
  hasSubscription: boolean;
  usage: { conversations: number; ai: number; periodStart: string };
  plans: PlanRow[];
  paypal: { clientId: string; env: string } | null;
  workspaceId: string;
}

declare global {
  interface Window {
    paypal?: {
      Buttons: (o: {
        style?: Record<string, string>;
        createSubscription: (d: unknown, a: { subscription: { create: (o: { plan_id: string; custom_id: string }) => Promise<string> } }) => Promise<string>;
        onApprove: (d: { subscriptionID: string }) => Promise<void>;
        onError: (e: unknown) => void;
        onCancel?: () => void;
      }) => { render: (el: HTMLElement) => Promise<void>; close: () => void };
    };
  }
}

function loadPaypal(clientId: string) {
  return new Promise<void>((resolve, reject) => {
    if (window.paypal) return resolve();
    const s = document.createElement("script");
    s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&vault=true&intent=subscription`;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("PayPal couldn't load. Check your connection or ad blocker."));
    document.head.append(s);
  });
}

export default function BillingPage() {
  const { me, refreshMe } = useApp();
  const [b, setB] = useState<Billing | null>(null);
  const [checkout, setCheckout] = useState<PlanRow | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const load = () => api<Billing>("/api/billing").then(setB).catch((e) => toast.error(e.message));
  useEffect(() => {
    load();
  }, []);

  async function cancel() {
    try {
      await api("/api/billing/cancel", { method: "POST" });
      toast.success("Subscription cancelled. You're on the Free plan.");
      await Promise.all([load(), refreshMe()]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't cancel");
    }
  }

  if (!b)
    return (
      <div className="flex justify-center py-24 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );
  const owner = me.role === "OWNER";
  const order = ["FREE", "STARTER", "GROWTH", "PRO"];

  return (
    <div>
      <PageHeader title="Plan & billing" description="Simple monthly plans. Upgrade, downgrade or cancel anytime — billed securely through PayPal." />
      <div className="space-y-6 p-4 lg:p-8">
        {b.subStatus === "SUSPENDED" && (
          <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle className="size-5 shrink-0" /> PayPal couldn&apos;t collect your last payment. Update your payment method in PayPal to keep your plan.
          </div>
        )}
        {!b.paypal && (
          <div className="rounded-xl border bg-muted/50 p-4 text-sm text-muted-foreground">Online payments are being set up. Paid plans will be available shortly.</div>
        )}
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {b.plans.map((p) => {
            const current = p.id === b.plan;
            const higher = order.indexOf(p.id) > order.indexOf(b.plan);
            return (
              <div key={p.id} className={cn("flex flex-col rounded-2xl border bg-card p-5", current && "border-primary ring-1 ring-primary", p.id === "GROWTH" && !current && "border-ink/20")}>
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-ink">{p.name}</h2>
                  {current && <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">Current</span>}
                  {p.id === "GROWTH" && !current && <span className="rounded-full bg-ink px-2 py-0.5 text-xs font-medium text-white">Most popular</span>}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{p.tagline}</p>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="text-3xl font-semibold text-ink">${p.price}</span>
                  <span className="text-sm text-muted-foreground">/ month</span>
                </div>
                <ul className="mt-5 flex-1 space-y-2 text-sm">
                  {p.highlights.map((h) => (
                    <li key={h} className="flex gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      <span className="text-ink/90">{h}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-6">
                  {current ? (
                    b.hasSubscription && owner ? (
                      <Button variant="outline" className="w-full" onClick={() => setCancelOpen(true)}>
                        Cancel subscription
                      </Button>
                    ) : (
                      <Button variant="outline" className="w-full" disabled>
                        Your plan
                      </Button>
                    )
                  ) : p.id === "FREE" ? (
                    <Button variant="outline" className="w-full" disabled={!b.hasSubscription || !owner} onClick={() => setCancelOpen(true)}>
                      Downgrade to Free
                    </Button>
                  ) : (
                    <Button className="w-full" variant={higher ? "default" : "outline"} disabled={!b.paypal || !p.paypalPlanId || !owner} onClick={() => setCheckout(p)}>
                      {higher ? "Upgrade" : "Switch"} to {p.name}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        {!owner && <p className="text-sm text-muted-foreground">Only the workspace owner can change the plan.</p>}
      </div>

      {b.paypal && checkout && (
        <Checkout plan={checkout} clientId={b.paypal.clientId} workspaceId={b.workspaceId} onClose={() => setCheckout(null)} onDone={() => Promise.all([load(), refreshMe()])} />
      )}

      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel your subscription?</AlertDialogTitle>
            <AlertDialogDescription>
              PayPal stops billing you right away and your workspace moves to the Free plan (50 conversations a month, website chat only). Your conversations are kept.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep my plan</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={cancel}>
              Cancel subscription
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Checkout({ plan, clientId, workspaceId, onClose, onDone }: { plan: PlanRow; clientId: string; workspaceId: string; onClose: () => void; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "activating" | "error">("loading");
  const [err, setErr] = useState("");
  const cb = useRef({ onClose, onDone });
  cb.current = { onClose, onDone };

  useEffect(() => {
    let buttons: { close: () => void } | null = null;
    loadPaypal(clientId)
      .then(() => {
        if (!box.current || !window.paypal) return;
        box.current.innerHTML = "";
        const btn = window.paypal.Buttons({
          style: { shape: "rect", color: "black", layout: "vertical", label: "subscribe" },
          createSubscription: (_d, actions) => actions.subscription.create({ plan_id: plan.paypalPlanId!, custom_id: workspaceId }),
          onApprove: async (d) => {
            setState("activating");
            try {
              await api("/api/billing/activate", { body: { subscriptionId: d.subscriptionID } });
              toast.success(`Welcome to ${plan.name}! Your new limits are active.`);
              cb.current.onDone();
              cb.current.onClose();
            } catch (e) {
              setErr(e instanceof Error ? e.message : "Activation failed");
              setState("error");
            }
          },
          onError: () => {
            setErr("PayPal reported an error. No payment was taken. Please try again.");
            setState("error");
          },
        });
        buttons = btn;
        return btn.render(box.current).then(() => setState("ready"));
      })
      .catch((e) => {
        setErr(e.message);
        setState("error");
      });
    return () => buttons?.close();
  }, [clientId, plan, workspaceId]);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Subscribe to {plan.name}</DialogTitle>
          <DialogDescription>
            ${plan.price} per month, billed by PayPal. Cancel anytime from this page.
          </DialogDescription>
        </DialogHeader>
        {state === "loading" && (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading secure PayPal checkout…
          </div>
        )}
        {state === "activating" && (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Confirming your subscription with PayPal…
          </div>
        )}
        {state === "error" && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{err}</div>}
        <div ref={box} className={cn(state !== "ready" && "hidden")} />
      </DialogContent>
    </Dialog>
  );
}
