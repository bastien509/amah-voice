"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { Eye, Loader2, Lock, MessageSquarePlus, MessagesSquare, Plug, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Empty, PageHeader, VisitorAvatar } from "@/components/app/bits";
import { useApp, useEvent } from "@/components/app/provider";
import { api, duration, shortUrl, timeAgo, type LiveDto, type VisitorDto } from "@/lib/client";

interface Row {
  visitor: VisitorDto;
  live: LiveDto;
  conversationId: string | null;
}

export default function VisitorsPage() {
  return (
    <Suspense>
      <VisitorsGate />
    </Suspense>
  );
}

function VisitorsGate() {
  const { me } = useApp();
  return me.features.liveVisitors ? <VisitorsInner /> : <LockedLive />;
}

/** Free plan: shows how many people are on the site, and what upgrading unlocks. */
function LockedLive() {
  const { liveCount } = useApp();
  return (
    <div>
      <PageHeader title="Live visitors" description="See who's on your website right now, which page they're reading, and start a chat at the right moment." />
      <div className="p-4 lg:p-8">
        <div className="relative overflow-hidden rounded-2xl border bg-card">
          {/* Blurred sample rows behind the upgrade card */}
          <div aria-hidden className="pointer-events-none space-y-px p-2 opacity-60 blur-[3px] select-none">
            {["Toronto · Chrome · /pricing", "Miami · Safari · /products/linen-shirt", "Port-au-Prince · Android · /checkout", "Madrid · Firefox · /blog"].map((t, i) => (
              <div key={t} className="flex items-center gap-3 rounded-xl px-4 py-4">
                <span className="size-9 rounded-full" style={{ background: ["#7C3AED", "#EA580C", "#0891B2", "#65A30D"][i] }} />
                <div className="h-3 w-40 rounded bg-muted" />
                <div className="ml-6 text-sm text-ink">{t}</div>
              </div>
            ))}
          </div>
          <div className="absolute inset-0 flex items-center justify-center bg-card/40 p-6">
            <div className="max-w-md rounded-2xl border bg-card p-6 text-center shadow-[0_12px_40px_rgba(15,23,42,0.12)]">
              <div className="mx-auto flex w-fit items-center gap-2 rounded-full bg-accent px-3 py-1 text-sm font-medium text-accent-foreground">
                {liveCount > 0 && <span className="live-dot" />}
                {liveCount === 0 ? "No one is on your website right now" : liveCount === 1 ? "1 person is on your website right now" : `${liveCount} people are on your website right now`}
              </div>
              <h2 className="mt-4 text-lg font-semibold text-ink">See who they are and what they&apos;re looking at</h2>
              <ul className="mt-3 space-y-1.5 text-left text-sm text-muted-foreground">
                <li>• Every visitor live, with city, device and the page they&apos;re on</li>
                <li>• A notification on your phone when someone arrives</li>
                <li>• Start a chat with anyone who is browsing</li>
              </ul>
              <Button className="mt-5 w-full" render={<Link href="/app/billing" />}>
                <Lock className="size-4" /> Unlock with Starter, $19/month
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function VisitorsInner() {
  const { me } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [now, setNow] = useState(Date.now());
  const [chatWith, setChatWith] = useState<Row | null>(null);
  const [typing, setTyping] = useState<Record<string, string>>({});
  const openId = params.get("v");

  const load = useCallback(async () => {
    try {
      setRows((await api<{ visitors: Row[] }>("/api/visitors/live")).visitors);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't load visitors");
      setRows([]);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [load]);

  useEvent<{ visitor: VisitorDto; live: LiveDto }>("visitor:online", (d) =>
    setRows((p) => [{ ...d, conversationId: null }, ...(p ?? []).filter((r) => r.visitor.id !== d.visitor.id)]),
  );
  useEvent<{ visitor: VisitorDto; live: LiveDto }>("visitor:page", (d) =>
    setRows((p) => p?.map((r) => (r.visitor.id === d.visitor.id ? { ...r, live: d.live } : r)) ?? p),
  );
  useEvent<{ visitorId: string }>("visitor:offline", ({ visitorId }) => setRows((p) => p?.filter((r) => r.visitor.id !== visitorId) ?? p));
  useEvent<VisitorDto>("visitor:update", (v) => setRows((p) => p?.map((r) => (r.visitor.id === v.id ? { ...r, visitor: v } : r)) ?? p));
  useEvent<{ visitorId: string; text: string }>("visitor:typing", (t) => setTyping((p) => ({ ...p, [t.visitorId]: t.text })));

  return (
    <div>
      <PageHeader
        title="Live visitors"
        description="Everyone on your website right now. Pages update as they browse, so you can start a conversation at the right moment."
        actions={
          rows && rows.length > 0 ? (
            <span className="flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-sm font-medium text-ink">
              <span className="live-dot" /> {rows.length} online
            </span>
          ) : null
        }
      />
      <div className="p-4 lg:p-8">
        {!rows && (
          <div className="flex justify-center py-20 text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
          </div>
        )}
        {rows?.length === 0 && (
          <div className="rounded-2xl border bg-card">
            <Empty
              icon={me.workspace.installedAt ? Users : Plug}
              title={me.workspace.installedAt ? "No one is on your website right now" : "Install the chat widget to see visitors"}
              action={
                me.workspace.installedAt ? undefined : (
                  <Button render={<Link href="/app/channels" />}>
                    <Plug className="size-4" /> Get the install code
                  </Button>
                )
              }
            >
              {me.workspace.installedAt
                ? "This list updates by itself. You'll get a notification as soon as someone arrives."
                : "Paste one line of code into your website. Visitors will appear here the moment they open a page."}
            </Empty>
          </div>
        )}
        {rows && rows.length > 0 && (
          <div className="overflow-hidden rounded-2xl border bg-card">
            <div className="hidden grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_110px_110px_150px] gap-4 border-b bg-muted/40 px-5 py-2.5 text-xs font-medium text-muted-foreground xl:grid">
              <span>Visitor</span>
              <span>Current page</span>
              <span>On site</span>
              <span>Visits</span>
              <span className="text-right">Action</span>
            </div>
            <ul>
              <AnimatePresence initial={false}>
                {rows.map((r) => (
                  <motion.li
                    key={r.visitor.id}
                    layout
                    initial={{ opacity: 0, backgroundColor: "oklch(0.955 0.025 185)" }}
                    animate={{ opacity: 1, backgroundColor: "oklch(1 0 0)" }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.6 }}
                    className="grid grid-cols-1 gap-3 border-b px-5 py-4 last:border-0 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_110px_110px_150px] xl:items-center xl:gap-4"
                  >
                    <button className="flex min-w-0 items-center gap-3 text-left" onClick={() => router.push(`/app/visitors?v=${r.visitor.id}`)}>
                      <VisitorAvatar id={r.visitor.id} name={r.visitor.displayName} online />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-ink">{r.visitor.displayName}</div>
                        <div className="truncate text-xs text-muted-foreground">
                          {[r.visitor.city, r.visitor.browser, r.visitor.device].filter(Boolean).join(" · ")}
                        </div>
                      </div>
                    </button>
                    <div className="min-w-0">
                      <a href={r.live.url} target="_blank" rel="noreferrer" className="block truncate text-sm text-ink hover:text-primary">
                        {r.live.title || shortUrl(r.live.url)}
                      </a>
                      <div className="truncate text-xs text-muted-foreground">
                        {typing[r.visitor.id] ? <span className="text-primary">Typing a message…</span> : `${shortUrl(r.live.url)} · ${duration(now - r.live.pageSince)} on page`}
                      </div>
                    </div>
                    <div className="text-sm text-ink tabular-nums">
                      <span className="text-muted-foreground xl:hidden">On site </span>
                      {duration(now - r.live.since)}
                    </div>
                    <div className="text-sm text-ink">
                      {r.visitor.visits === 1 ? <span className="rounded-md bg-accent px-1.5 py-0.5 text-xs font-medium text-accent-foreground">New</span> : `${r.visitor.visits} visits`}
                    </div>
                    <div className="flex xl:justify-end">
                      {r.conversationId ? (
                        <Button size="sm" variant="outline" render={<Link href={`/app/inbox?c=${r.conversationId}`} />}>
                          <MessagesSquare className="size-3.5" /> Open chat
                        </Button>
                      ) : (
                        <Button size="sm" onClick={() => setChatWith(r)}>
                          <MessageSquarePlus className="size-3.5" /> Start chat
                        </Button>
                      )}
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </div>
        )}
      </div>

      <StartChat row={chatWith} onClose={() => setChatWith(null)} />
      <VisitorSheet id={openId} onClose={() => router.push("/app/visitors")} />
    </div>
  );
}

function StartChat({ row, onClose }: { row: Row | null; onClose: () => void }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (row) setText(`Hi! 👋 I see you're looking at ${row.live.title || "our website"}. Can I help with anything?`);
  }, [row]);

  async function send() {
    if (!row || !text.trim()) return;
    setBusy(true);
    try {
      const r = await api<{ conversationId: string }>(`/api/visitors/${row.visitor.id}/message`, { body: { body: text } });
      toast.success("Message sent — the chat opened on their screen");
      onClose();
      router.push(`/app/inbox?c=${r.conversationId}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't send");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={Boolean(row)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Start a chat with {row?.visitor.displayName}</DialogTitle>
          <DialogDescription>The chat window opens on their screen with your message.</DialogDescription>
        </DialogHeader>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} className="min-h-28" aria-label="Message" />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={send} disabled={busy || !text.trim()}>
            {busy && <Loader2 className="size-4 animate-spin" />} Send message
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface VisitorDetail {
  visitor: VisitorDto;
  live: LiveDto | null;
  pageViews: { id: string; url: string; title: string | null; createdAt: string }[];
  conversations: { id: string; status: string; channel: string; lastMessage: string | null; lastMessageAt: string }[];
  pageHistoryLocked: boolean;
}

function VisitorSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const [d, setD] = useState<VisitorDetail | null>(null);
  useEffect(() => {
    setD(null);
    if (id) api<VisitorDetail>(`/api/visitors/${id}`).then(setD).catch((e) => toast.error(e.message));
  }, [id]);
  useEvent<{ visitor: VisitorDto; live: LiveDto }>("visitor:page", ({ visitor, live }) => {
    if (visitor.id !== id) return;
    setD((p) => (p ? { ...p, live, pageViews: [{ id: String(Date.now()), url: live.url, title: live.title, createdAt: new Date().toISOString() }, ...p.pageViews] } : p));
  });

  return (
    <Sheet open={Boolean(id)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{d?.visitor.displayName ?? "Visitor"}</SheetTitle>
          <SheetDescription>{d ? [d.visitor.city, d.visitor.browser, d.visitor.os].filter(Boolean).join(" · ") : "Loading…"}</SheetDescription>
        </SheetHeader>
        {d && (
          <div className="space-y-6 px-4 pb-6">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <Info label="Status" value={d.live ? "On your site now" : `Last seen ${timeAgo(d.visitor.lastSeenAt)}`} />
              <Info label="Visits" value={String(d.visitor.visits)} />
              <Info label="Email" value={d.visitor.email ?? "—"} />
              <Info label="Came from" value={d.visitor.referrer ? safeHost(d.visitor.referrer) : "Direct"} />
            </div>
            <div>
              <div className="mb-2 flex items-center gap-2 text-sm font-medium text-ink">
                <Eye className="size-4 text-muted-foreground" /> Pages visited
              </div>
              <ol className="relative space-y-3 border-l pl-4">
                {d.pageViews.map((p, i) => (
                  <li key={p.id} className="relative">
                    <span className={`absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-card ${i === 0 && d.live ? "bg-live" : "bg-primary/50"}`} />
                    <a href={p.url} target="_blank" rel="noreferrer" className="block truncate text-sm text-ink hover:text-primary">
                      {p.title || shortUrl(p.url)}
                    </a>
                    <div className="text-xs text-muted-foreground">
                      {shortUrl(p.url)} · {timeAgo(p.createdAt)}
                    </div>
                  </li>
                ))}
              </ol>
              {d.pageHistoryLocked && (
                <Link href="/app/billing" className="mt-3 flex items-center gap-1.5 text-xs text-primary hover:underline">
                  <Lock className="size-3" /> Upgrade to see the full page history
                </Link>
              )}
            </div>
            {d.conversations.length > 0 && (
              <div>
                <div className="mb-2 text-sm font-medium text-ink">Conversations</div>
                <ul className="space-y-2">
                  {d.conversations.map((c) => (
                    <li key={c.id}>
                      <Link href={`/app/inbox?c=${c.id}`} className="block rounded-lg border p-3 text-sm hover:border-primary/40">
                        <div className="truncate text-ink">{c.lastMessage ?? "Conversation"}</div>
                        <div className="text-xs text-muted-foreground">
                          {c.status === "OPEN" ? "Open" : "Solved"} · {timeAgo(c.lastMessageAt)}
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-0.5 truncate text-ink">{value}</div>
    </div>
  );
}

function safeHost(u: string) {
  try {
    return new URL(u).host;
  } catch {
    return u;
  }
}
