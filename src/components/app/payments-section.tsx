"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Copy, CreditCard, ExternalLink, Loader2, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useApp } from "@/components/app/provider";
import { api, timeAgo } from "@/lib/client";
import { cn } from "@/lib/utils";

interface LinkRow {
  id: string;
  number: number;
  title: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: string;
  paidAt: string | null;
  payerEmail: string | null;
  url: string;
  conversationId: string | null;
}
interface PaymentsRes {
  connected: boolean;
  provider: "paypal" | "platform" | null;
  env: "sandbox" | "live" | null;
  clientId: string | null;
  canUsePlatform: boolean;
  links: LinkRow[];
}

const fmt = (n: number, c: string) => new Intl.NumberFormat("en-US", { style: "currency", currency: c }).format(n);

/** Payment account for payment links (the voice agent's invoices + "Pay now"). */
export function PaymentsSection() {
  const { me } = useApp();
  const [d, setD] = useState<PaymentsRes | null>(null);
  const [open, setOpen] = useState(false);
  const owner = me.role === "OWNER";
  const load = useCallback(() => {
    api<PaymentsRes>("/api/settings/payments")
      .then(setD)
      .catch((e) => toast.error(e.message));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function disconnect() {
    if (!confirm("Disconnect your payment account? Your agent won't be able to create payment links until you connect one again.")) return;
    try {
      await api("/api/settings/payments", { method: "DELETE" });
      toast.success("Payment account disconnected");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't disconnect");
    }
  }

  async function usePlatform() {
    try {
      await api("/api/settings/payments", { method: "PUT", body: { provider: "platform" } });
      toast.success("Using Amah Live's PayPal for payment links");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't connect");
    }
  }

  return (
    <section id="payments" aria-labelledby="pay-h" className="rounded-2xl border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b p-5 sm:p-6">
        <div className="flex gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#FFC439] text-[#111]">
            <CreditCard className="size-5" />
          </span>
          <div>
            <h2 id="pay-h" className="text-base font-semibold text-ink">
              Payments
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Let your AI phone agent close sales: it creates an invoice with a secure <b>Pay now</b> link, shows it on the caller&apos;s screen and on WhatsApp, and
              tells them when the payment arrives. Money goes straight to your PayPal account.
            </p>
          </div>
        </div>
        {d?.connected && (
          <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="size-3.5" />
            {d.provider === "platform" ? "Amah Live PayPal" : `PayPal ${d.env === "live" ? "live" : "sandbox"} · ${d.clientId}`}
          </span>
        )}
      </div>

      {!d ? (
        <div className="p-6">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="space-y-5 p-5 sm:p-6">
          {!d.connected ? (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setOpen(true)} disabled={!owner}>
                <CreditCard className="size-4" /> Connect my PayPal
              </Button>
              {d.canUsePlatform && (
                <Button variant="outline" onClick={usePlatform} disabled={!owner}>
                  Use Amah Live&apos;s PayPal (admin)
                </Button>
              )}
            </div>
          ) : (
            owner && (
              <div className="flex gap-2 text-sm">
                {d.provider === "paypal" && (
                  <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
                    Change PayPal keys
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={disconnect}>
                  <Unplug className="size-4" /> Disconnect
                </Button>
              </div>
            )
          )}

          <div className="rounded-xl border">
            <div className="border-b px-4 py-3 text-sm font-semibold text-ink">Recent payment links</div>
            {d.links.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">No payment links yet. Your agent creates them during calls when a customer wants to buy.</p>
            ) : (
              <ul className="divide-y">
                {d.links.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                    <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-semibold", l.status === "paid" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800")}>
                      {l.status === "paid" ? "Paid" : "Open"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink">
                        #{l.number} · {l.title}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {l.status === "paid" && l.paidAt ? `Paid ${timeAgo(l.paidAt)}${l.payerEmail ? ` by ${l.payerEmail}` : ""}` : `Created ${timeAgo(l.createdAt)}`}
                      </span>
                    </span>
                    <span className="font-semibold text-ink tabular-nums">{fmt(l.amount, l.currency)}</span>
                    <span className="flex gap-1">
                      <button
                        type="button"
                        className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-ink"
                        aria-label="Copy link"
                        onClick={() => {
                          void navigator.clipboard.writeText(l.url);
                          toast.success("Link copied");
                        }}
                      >
                        <Copy className="size-4" />
                      </button>
                      <a href={l.url} target="_blank" rel="noreferrer" className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-ink" aria-label="Open invoice">
                        <ExternalLink className="size-4" />
                      </a>
                      {l.conversationId && (
                        <Link href={`/app/inbox?c=${l.conversationId}`} className="rounded px-1.5 py-1 text-xs text-primary hover:underline">
                          Chat
                        </Link>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
      {open && <ConnectPaypal onClose={() => setOpen(false)} onDone={load} />}
    </section>
  );
}

function ConnectPaypal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [env, setEnv] = useState<"live" | "sandbox">("live");
  const [clientId, setClientId] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/settings/payments", { method: "PUT", body: { provider: "paypal", env, clientId: clientId.trim(), secret: secret.trim() } });
      toast.success("PayPal connected");
      onDone();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't connect");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Connect your PayPal</DialogTitle>
          <DialogDescription>Payments from your customers go directly to this PayPal account. We check the keys with PayPal before saving; the Secret is encrypted.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <ol className="list-decimal space-y-1 rounded-xl bg-muted/60 p-3 pl-7 text-xs text-muted-foreground">
            <li>
              Open{" "}
              <a href="https://developer.paypal.com/dashboard/applications/live" target="_blank" rel="noreferrer" className="text-primary underline">
                PayPal Developer → Apps &amp; Credentials
              </a>{" "}
              and sign in with your business PayPal.
            </li>
            <li>Choose Live (real payments) or Sandbox (tests), then create an app or open your default one.</li>
            <li>Copy its Client ID and Secret below.</li>
          </ol>
          <div className="grid grid-cols-2 gap-2">
            {(["live", "sandbox"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setEnv(v)}
                aria-pressed={env === v}
                className={cn("rounded-lg border px-3 py-2 text-left text-sm", env === v ? "border-primary bg-accent text-ink" : "text-muted-foreground hover:bg-muted")}
              >
                {v === "live" ? "Live — real payments" : "Sandbox — testing"}
              </button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pp-id">Client ID</Label>
            <Input id="pp-id" value={clientId} onChange={(e) => setClientId(e.target.value)} autoComplete="off" spellCheck={false} className="font-mono text-[13px]" required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pp-secret">Secret</Label>
            <Input id="pp-secret" type="password" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" className="font-mono text-[13px]" required />
          </div>
          {error && (
            <p role="alert" className="rounded-lg bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || clientId.trim().length < 20 || secret.trim().length < 20}>
              {busy && <Loader2 className="size-4 animate-spin" />} Check &amp; connect
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
