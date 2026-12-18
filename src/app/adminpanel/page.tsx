"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Stat } from "@/components/app/bits";
import { AdminHeader, PlanBadge, money } from "@/components/admin/shell";
import { api } from "@/lib/client";

interface Overview {
  workspaces: number;
  installed: number;
  suspended: number;
  users: number;
  byPlan: Record<string, { total: number; paying: number; complimentary: number }>;
  mrr: number;
  revenue30: number;
  payments30: number;
  revenueAll: number;
  conversations30: number;
  messages30: number;
  aiConversations: number;
  aiCostEstimate: number;
  liveVisitors: number;
  agentsOnline: number;
  signupDays: { date: string; signups: number }[];
  services: { ai: boolean; paypal: boolean; push: boolean };
}

export default function AdminOverview() {
  const [d, setD] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const load = () =>
      api<Overview>("/api/admin/overview")
        .then(setD)
        .catch((e) => setError(e.message));
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, []);

  if (error) return <div className="m-8 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>;
  if (!d)
    return (
      <div className="flex justify-center py-24 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );

  const max = Math.max(3, ...d.signupDays.map((x) => x.signups));
  const paying = Object.values(d.byPlan).reduce((s, p) => s + p.paying, 0);

  return (
    <div>
      <AdminHeader title="Overview" description="The whole Amah Live service at a glance. Refreshes every 30 seconds." />
      <div className="space-y-6 p-4 lg:p-8">
        <section className="flex flex-wrap gap-2" aria-label="Services">
          {(
            [
              ["AI (Claude)", d.services.ai],
              ["PayPal billing", d.services.paypal],
              ["Mobile push", d.services.push],
            ] as const
          ).map(([label, ok]) => (
            <Link
              key={label}
              href="/adminpanel/settings"
              className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${ok ? "bg-card text-ink" : "border-amber-300 bg-amber-50 text-amber-900"}`}
            >
              {ok ? <CheckCircle2 className="size-4 text-emerald-600" /> : <XCircle className="size-4 text-amber-600" />}
              {label}: {ok ? "connected" : "not set up"}
            </Link>
          ))}
        </section>

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Monthly recurring revenue" value={money(d.mrr)} hint={`${paying} paying subscription${paying === 1 ? "" : "s"}`} accent />
          <Stat label="Revenue, last 30 days" value={money(d.revenue30)} hint={`${d.payments30} payment${d.payments30 === 1 ? "" : "s"} · ${money(d.revenueAll)} all time`} />
          <Stat label="Workspaces" value={d.workspaces} hint={`${d.installed} installed the widget · ${d.suspended} suspended`} />
          <Stat label="Users" value={d.users} hint={`${d.agentsOnline} agent${d.agentsOnline === 1 ? "" : "s"} online now`} />
          <Stat label="Live visitors (all sites)" value={d.liveVisitors} hint="Right now" />
          <Stat label="Conversations, 30 days" value={d.conversations30.toLocaleString()} hint={`${d.messages30.toLocaleString()} messages`} />
          <Stat label="AI conversations this period" value={d.aiConversations.toLocaleString()} hint="Across all workspaces" />
          <Stat label="Estimated AI cost" value={money(d.aiCostEstimate)} hint="At ~$0.005 per AI conversation (Haiku)" />
        </section>

        <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="rounded-2xl border bg-card p-5">
            <h2 className="text-sm font-semibold text-ink">New workspaces, last 30 days</h2>
            <div className="mt-6 flex h-40 items-end gap-1" role="img" aria-label="Bar chart of daily sign-ups">
              {d.signupDays.map((x) => (
                <div key={x.date} className="group relative flex h-full flex-1 items-end">
                  <div className="w-full rounded-t bg-primary" style={{ height: `${(x.signups / max) * 100}%`, minHeight: x.signups ? 3 : 0 }} />
                  <div className="pointer-events-none absolute -top-8 left-1/2 z-10 hidden -translate-x-1/2 rounded bg-ink px-2 py-1 text-[11px] whitespace-nowrap text-white group-hover:block">
                    {x.date}: {x.signups}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border bg-card p-5">
            <h2 className="text-sm font-semibold text-ink">Workspaces by plan</h2>
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1.5 font-medium">Plan</th>
                  <th className="py-1.5 text-right font-medium">Total</th>
                  <th className="py-1.5 text-right font-medium">Paying</th>
                  <th className="py-1.5 text-right font-medium">Free of charge</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(d.byPlan).map(([plan, v]) => (
                  <tr key={plan} className="border-t">
                    <td className="py-2">
                      <PlanBadge plan={plan} />
                    </td>
                    <td className="py-2 text-right tabular-nums">{v.total}</td>
                    <td className="py-2 text-right tabular-nums">{plan === "FREE" ? "—" : v.paying}</td>
                    <td className="py-2 text-right tabular-nums">{plan === "FREE" ? "—" : v.complimentary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-muted-foreground">&ldquo;Free of charge&rdquo; = a paid plan given by an admin (no PayPal subscription), like Petiht.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
