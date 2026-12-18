"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Bot, Check, Inbox, Palette, Plug, Smartphone, Users, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader, Stat } from "@/components/app/bits";
import { useApp, useEvent } from "@/components/app/provider";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";

interface Stats {
  liveVisitors: number;
  openConversations: number;
  waiting: number;
  visitors14d: number;
  conversations14d: number;
  aiShare: number;
  days: { date: string; conversations: number; ai: number; agent: number }[];
  byChannel: Record<string, number>;
}

export default function Dashboard() {
  const { me, liveCount } = useApp();
  const [stats, setStats] = useState<Stats | null>(null);
  const [aiOn, setAiOn] = useState<boolean | null>(null);
  const [channels, setChannels] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    api<Stats>("/api/stats")
      .then(setStats)
      .catch((e) => setError(e.message));

  useEffect(() => {
    load();
    api<{ ai: { enabled?: boolean } }>("/api/settings/ai").then((r) => setAiOn(Boolean(r.ai.enabled))).catch(() => {});
    api<Record<string, { connected?: boolean }>>("/api/channels")
      .then((r) => setChannels(["whatsapp", "messenger", "tiktok"].filter((k) => r[k]?.connected).length))
      .catch(() => {});
  }, []);
  useEvent("conversation:update", () => load());

  const steps = [
    { done: Boolean(me.workspace.installedAt), title: "Add the chat to your website", body: "Paste one line of code before </body>.", href: "/app/channels", icon: Plug },
    { done: false, title: "Make the widget yours", body: "Colors, greeting and position.", href: "/app/settings", icon: Palette, optional: true },
    { done: Boolean(aiOn), title: "Turn on the AI agent", body: "Teach it your FAQ, it answers 24/7.", href: "/app/ai", icon: Bot },
    { done: channels > 0, title: "Connect WhatsApp, Messenger or TikTok", body: "All messages in one inbox.", href: "/app/channels#social", icon: Zap },
    { done: false, title: "Reply from your phone", body: "Install the mobile app to get push alerts.", href: "/app/settings#mobile", icon: Smartphone, optional: true },
  ];
  const required = steps.filter((s) => !s.optional);
  const progress = required.filter((s) => s.done).length;

  return (
    <div>
      <PageHeader
        title={`Welcome, ${me.user.name.split(" ")[0]}`}
        description="Here's what's happening on your website and channels."
        actions={
          <Button render={<Link href="/app/inbox" />}>
            <Inbox className="size-4" /> Open inbox
          </Button>
        }
      />
      <div className="space-y-6 p-4 lg:p-8">
        {progress < required.length && (
          <section className="rounded-2xl border bg-card p-5 sm:p-6" aria-labelledby="setup">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="setup" className="text-base font-semibold text-ink">
                  Finish setting up
                </h2>
                <p className="text-sm text-muted-foreground">
                  {progress} of {required.length} essentials done. It takes about five minutes.
                </p>
              </div>
              <div className="h-2 w-40 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(progress / required.length) * 100}%` }} />
              </div>
            </div>
            <ol className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              {steps.map((s) => (
                <li key={s.title}>
                  <Link
                    href={s.href}
                    className={cn("group flex h-full flex-col rounded-xl border p-4 transition-colors hover:border-primary/40", s.done && "bg-accent/40")}
                  >
                    <div className="flex items-center justify-between">
                      <span className={cn("flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground", s.done && "bg-primary text-primary-foreground")}>
                        {s.done ? <Check className="size-4" /> : <s.icon className="size-4" />}
                      </span>
                      {s.optional && <span className="text-[11px] text-muted-foreground">Optional</span>}
                    </div>
                    <div className="mt-3 text-sm font-medium text-ink">{s.title}</div>
                    <div className="mt-1 text-xs text-muted-foreground">{s.body}</div>
                    {!s.done && (
                      <span className="mt-auto flex items-center gap-1 pt-3 text-xs font-medium text-primary">
                        Set up <ArrowRight className="size-3 transition group-hover:translate-x-0.5" />
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        )}

        {error && <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Key numbers">
          <Link href="/app/visitors" className="block">
            <div className="rounded-2xl border bg-card p-5 transition-colors hover:border-primary/40">
              <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
                {liveCount > 0 && <span className="live-dot" />} Visitors online now
              </div>
              <div className="mt-2 text-[28px] font-semibold text-ink tabular-nums">{liveCount}</div>
              <div className="mt-1 text-xs text-muted-foreground">{me.features.liveVisitors ? "Watch them browse in real time →" : "Upgrade to see who they are →"}</div>
            </div>
          </Link>
          {stats ? (
            <>
              <Stat label="Open conversations" value={stats.openConversations} hint={stats.waiting ? `${stats.waiting} waiting for a reply` : "Everyone has an answer"} />
              <Stat label="Conversations · 14 days" value={stats.conversations14d} hint={`${stats.visitors14d} website visitors`} />
              <Stat label="Answered by AI" value={`${stats.aiShare}%`} hint="Share of replies in the last 14 days" accent />
            </>
          ) : (
            Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-[118px] rounded-2xl" />)
          )}
        </section>

        <section className="grid gap-4 xl:grid-cols-3">
          <div className="rounded-2xl border bg-card p-5 xl:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Conversations, last 14 days</h2>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <Legend className="bg-primary" label="Conversations" />
                <Legend className="bg-chart-2" label="AI replies" />
              </div>
            </div>
            {stats ? <Bars days={stats.days} /> : <Skeleton className="mt-6 h-44" />}
          </div>
          <div className="rounded-2xl border bg-card p-5">
            <h2 className="text-sm font-semibold text-ink">Usage this period</h2>
            <Meter label="Conversations" used={me.workspace.usage.conversations} limit={me.workspace.usage.conversationsLimit} />
            <Meter label="AI-answered conversations" used={me.workspace.usage.ai} limit={me.workspace.usage.aiLimit} />
            {stats && (
              <div className="mt-6">
                <div className="text-xs font-medium text-muted-foreground">By channel (14 days)</div>
                <ul className="mt-2 space-y-1.5 text-sm">
                  {Object.entries(stats.byChannel).map(([k, v]) => (
                    <li key={k} className="flex justify-between">
                      <span className="text-muted-foreground">{{ WEB: "Website", WHATSAPP: "WhatsApp", MESSENGER: "Messenger", TIKTOK: "TikTok", PHONE: "Phone calls" }[k]}</span>
                      <span className="font-medium text-ink tabular-nums">{v}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <Button variant="outline" className="mt-6 w-full" render={<Link href="/app/billing" />}>
              <Users className="size-4" /> See plans
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn("size-2 rounded-sm", className)} /> {label}
    </span>
  );
}

function Bars({ days }: { days: Stats["days"] }) {
  const max = Math.max(4, ...days.map((d) => Math.max(d.conversations, d.ai)));
  return (
    <div className="mt-6">
      <div className="flex h-44 items-end gap-1.5 sm:gap-2" role="img" aria-label="Bar chart of daily conversations and AI replies">
        {days.map((d) => (
          <div key={d.date} className="group relative flex h-full flex-1 items-end gap-0.5">
            <div className="flex-1 rounded-t bg-primary transition-opacity group-hover:opacity-80" style={{ height: `${(d.conversations / max) * 100}%`, minHeight: d.conversations ? 3 : 0 }} />
            <div className="flex-1 rounded-t bg-chart-2 transition-opacity group-hover:opacity-80" style={{ height: `${(d.ai / max) * 100}%`, minHeight: d.ai ? 3 : 0 }} />
            <div className="pointer-events-none absolute -top-12 left-1/2 z-10 hidden -translate-x-1/2 rounded-md bg-ink px-2 py-1 text-[11px] whitespace-nowrap text-white group-hover:block">
              {new Date(d.date).toLocaleDateString([], { month: "short", day: "numeric" })}: {d.conversations} chats · {d.ai} AI
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
        <span>{new Date(days[0].date).toLocaleDateString([], { month: "short", day: "numeric" })}</span>
        <span>Today</span>
      </div>
    </div>
  );
}

function Meter({ label, used, limit }: { label: string; used: number; limit: number | null }) {
  const pct = limit ? Math.min(100, (used / limit) * 100) : 4;
  return (
    <div className="mt-4">
      <div className="flex justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium text-ink tabular-nums">
          {used.toLocaleString()} / {limit ? limit.toLocaleString() : "Unlimited"}
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full bg-primary", pct > 85 && "bg-amber-500")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
