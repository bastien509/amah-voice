"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, BookmarkPlus, Bot, CheckCircle2, Clock, ExternalLink, Globe, Inbox, Loader2, Lock, MapPin, Monitor, RotateCcw, Search, Send, UserRound, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { ChannelBadge, Empty, VisitorAvatar } from "@/components/app/bits";
import { CopilotBar } from "@/components/app/copilot-bar";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useApp, useEvent } from "@/components/app/provider";
import { api, duration, shortUrl, timeAgo, type ConversationDto, type LiveDto, type MessageDto, type VisitorDto } from "@/lib/client";
import { cn } from "@/lib/utils";

interface Detail {
  conversation: ConversationDto;
  messages: MessageDto[];
  pageViews: { id: string; url: string; title: string | null; createdAt: string }[];
  live: LiveDto | null;
  pageHistoryLocked: boolean;
  liveLocked?: boolean;
}

export default function InboxPage() {
  return (
    <Suspense>
      <InboxInner />
    </Suspense>
  );
}

function InboxInner() {
  const params = useSearchParams();
  const router = useRouter();
  const selected = params.get("c");
  const [status, setStatus] = useState<"OPEN" | "SOLVED">("OPEN");
  const [q, setQ] = useState("");
  const [list, setList] = useState<ConversationDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const aiOn = useApp().me.aiEnabled;

  const load = useCallback(async () => {
    try {
      setError(null);
      const r = await api<{ conversations: ConversationDto[] }>(`/api/conversations?status=${status}${q ? `&q=${encodeURIComponent(q)}` : ""}`);
      setList(r.conversations);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load conversations");
    }
  }, [status, q]);

  useEffect(() => {
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  useEvent<ConversationDto>("conversation:update", (c) => {
    setList((prev) => {
      if (!prev) return prev;
      const rest = prev.filter((x) => x.id !== c.id);
      if (c.status !== status) return rest;
      return [c, ...rest].sort((a, b) => +new Date(b.lastMessageAt) - +new Date(a.lastMessageAt));
    });
  });
  useEvent<{ visitorId: string }>("visitor:offline", ({ visitorId }) =>
    setList((p) => p?.map((c) => (c.visitor.id === visitorId ? { ...c, online: false } : c)) ?? p),
  );
  useEvent<{ visitor: VisitorDto }>("visitor:online", ({ visitor }) =>
    setList((p) => p?.map((c) => (c.visitor.id === visitor.id ? { ...c, online: true } : c)) ?? p),
  );

  return (
    <div className="flex h-full min-h-0">
      {/* Conversation list */}
      <section className={cn("flex w-full flex-col border-r bg-card md:w-[340px] md:shrink-0", selected && "hidden md:flex")} aria-label="Conversations">
        <div className="space-y-3 border-b p-3">
          <div className="flex rounded-lg bg-muted p-0.5 text-sm" role="tablist">
            {(["OPEN", "SOLVED"] as const).map((s) => (
              <button
                key={s}
                role="tab"
                aria-selected={status === s}
                onClick={() => {
                  setStatus(s);
                  setList(null);
                }}
                className={cn("flex-1 rounded-md py-1.5 font-medium text-muted-foreground transition", status === s && "bg-card text-ink shadow-sm")}
              >
                {s === "OPEN" ? "Open" : "Solved"}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or message" className="h-9 pl-8" aria-label="Search conversations" />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {error && (
            <div className="m-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {error}{" "}
              <button className="underline" onClick={load}>
                Retry
              </button>
            </div>
          )}
          {!list && !error && (
            <div className="space-y-1 p-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex gap-3 p-3">
                  <Skeleton className="size-9 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-1/2" />
                    <Skeleton className="h-3 w-4/5" />
                  </div>
                </div>
              ))}
            </div>
          )}
          {list?.length === 0 && (
            <Empty icon={Inbox} title={status === "OPEN" ? "No open conversations" : "Nothing solved yet"}>
              {status === "OPEN" ? "When a visitor writes on your website, WhatsApp, Messenger or TikTok, the chat appears here instantly." : "Chats you mark as solved are kept here."}
            </Empty>
          )}
          <ul>
            {list?.map((c) => (
              <li key={c.id}>
                <button
                  onClick={() => router.push(`/app/inbox?c=${c.id}`)}
                  className={cn(
                    "flex w-full gap-3 border-b border-border/60 px-3 py-3 text-left transition-colors hover:bg-muted/60",
                    selected === c.id && "bg-accent/70 hover:bg-accent/70",
                  )}
                >
                  <VisitorAvatar id={c.visitor.id} name={c.visitor.displayName} online={c.online} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className={cn("truncate text-sm text-ink", c.unread > 0 && "font-semibold")}>{c.visitor.displayName}</span>
                      <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{timeAgo(c.lastMessageAt)}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <span className={cn("truncate text-[13px] text-muted-foreground", c.unread > 0 && "text-ink")}>{c.lastMessage ?? "Conversation started"}</span>
                      {c.unread > 0 && (
                        <span className="ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground">
                          {c.unread}
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <ChannelBadge channel={c.channel} compact={c.channel === "WEB"} />
                      {c.aiActive && aiOn && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-accent px-1.5 py-0.5 text-[11px] font-medium text-accent-foreground">
                          <Bot className="size-3" /> AI
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {selected ? (
        <Conversation key={selected} id={selected} onBack={() => router.push("/app/inbox")} />
      ) : (
        <div className="hidden flex-1 items-center justify-center md:flex">
          <Empty icon={Inbox} title="Select a conversation">
            Pick a chat on the left to reply. New messages show up in real time.
          </Empty>
        </div>
      )}
    </div>
  );
}

function Conversation({ id, onBack }: { id: string; onBack: () => void }) {
  const { socket, me } = useApp();
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [saving, setSaving] = useState<{ question: string; answer: string } | null>(null);
  const [visitorTyping, setVisitorTyping] = useState("");
  const [now, setNow] = useState(Date.now());
  const scroller = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      setD(await api<Detail>(`/api/conversations/${id}`));
      socket?.emit("seen", { conversationId: id });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't open this conversation");
    }
  }, [id, socket]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [d?.messages.length, visitorTyping]);

  useEvent<MessageDto>("message:new", (m) => {
    if (m.conversationId !== id) return;
    setD((p) => (p && !p.messages.some((x) => x.id === m.id) ? { ...p, messages: [...p.messages, m] } : p));
    if (m.senderType === "VISITOR") {
      setVisitorTyping("");
      if (document.hasFocus()) socket?.emit("seen", { conversationId: id });
    }
  });
  useEvent<ConversationDto>("conversation:update", (c) => c.id === id && setD((p) => (p ? { ...p, conversation: c } : p)));
  useEvent<{ visitorId: string; text: string }>("visitor:typing", (t) => d && t.visitorId === d.conversation.visitor.id && setVisitorTyping(t.text));
  useEvent<{ visitor: VisitorDto; live: LiveDto }>("visitor:page", ({ visitor, live }) => {
    if (!d || d.liveLocked || visitor.id !== d.conversation.visitor.id) return;
    setD((p) =>
      p
        ? {
            ...p,
            live,
            pageViews: [{ id: String(Date.now()), url: live.url, title: live.title, createdAt: new Date().toISOString() }, ...p.pageViews],
          }
        : p,
    );
  });
  useEvent<{ visitor: VisitorDto; live: LiveDto }>("visitor:online", ({ visitor, live }) => d && !d.liveLocked && visitor.id === d.conversation.visitor.id && setD((p) => (p ? { ...p, live } : p)));
  useEvent<{ visitorId: string }>("visitor:offline", ({ visitorId }) => d && visitorId === d.conversation.visitor.id && setD((p) => (p ? { ...p, live: null } : p)));
  useEvent<VisitorDto>("visitor:update", (v) => d && v.id === d.conversation.visitor.id && setD((p) => (p ? { ...p, conversation: { ...p.conversation, visitor: v } } : p)));

  const typingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastTypingSent = useRef(0);
  function onType(v: string) {
    setText(v);
    // At most one "typing" signal every 2 seconds.
    if (Date.now() - lastTypingSent.current > 2000) {
      lastTypingSent.current = Date.now();
      socket?.emit("typing", { conversationId: id, typing: true });
    }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => socket?.emit("typing", { conversationId: id, typing: false }), 1500);
  }

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await api(`/api/conversations/${id}/messages`, { body: { body } });
      setText("");
      socket?.emit("typing", { conversationId: id, typing: false });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Message not sent");
    } finally {
      setSending(false);
    }
  }

  async function patch(data: { status?: "OPEN" | "SOLVED"; aiActive?: boolean }) {
    try {
      await api(`/api/conversations/${id}`, { method: "PATCH", body: data });
      if (data.status === "SOLVED") toast.success("Marked as solved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't update");
    }
  }

  if (error)
    return (
      <div className="flex flex-1 items-center justify-center">
        <Empty icon={Inbox} title="Conversation unavailable" action={<Button onClick={onBack}>Back to inbox</Button>}>
          {error}
        </Empty>
      </div>
    );
  if (!d)
    return (
      <div className="flex flex-1 items-center justify-center text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );

  const c = d.conversation;
  const v = c.visitor;

  return (
    <div className="flex min-w-0 flex-1">
      <section className="flex min-w-0 flex-1 flex-col bg-background" aria-label="Conversation">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-card px-3 sm:px-4">
          <button onClick={onBack} className="rounded-lg p-1.5 hover:bg-muted md:hidden" aria-label="Back">
            <ArrowLeft className="size-5" />
          </button>
          <VisitorAvatar id={v.id} name={v.displayName} online={Boolean(d.live) || c.online} size={32} />
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-ink">{v.displayName}</div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <ChannelBadge channel={c.channel} compact />
              {d.live ? (
                <span className="truncate">
                  Now on <span className="text-ink">{d.live.title || shortUrl(d.live.url)}</span>
                </span>
              ) : (
                <span>Last seen {timeAgo(v.lastSeenAt)}</span>
              )}
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {c.aiActive && me.aiEnabled ? (
              <Button variant="outline" size="sm" onClick={() => patch({ aiActive: false })} title="Stop the AI from replying in this chat">
                <Bot className="size-3.5 text-primary" /> <span className="hidden sm:inline">AI is replying ·</span> Take over
              </Button>
            ) : null}
            {c.status === "OPEN" ? (
              <Button size="sm" onClick={() => patch({ status: "SOLVED" })}>
                <CheckCircle2 className="size-3.5" /> Solve
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={() => patch({ status: "OPEN" })}>
                <RotateCcw className="size-3.5" /> Reopen
              </Button>
            )}
          </div>
        </header>

        <div ref={scroller} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-5 sm:px-6">
          {d.messages.map((m, i) => (
            <MessageRow
              key={m.id}
              m={m}
              meId={me.user.id}
              onSave={
                m.senderType === "AGENT"
                  ? () => setSaving({ answer: m.body, question: [...d.messages.slice(0, i)].reverse().find((x) => x.senderType === "VISITOR")?.body ?? "" })
                  : undefined
              }
            />
          ))}
          {visitorTyping && (
            <div className="flex max-w-[75%] flex-col items-start">
              <div className="mb-1 ml-1 text-[11px] text-muted-foreground">{v.displayName} is typing…</div>
              <div className="rounded-2xl rounded-tl-md border border-dashed border-primary/40 bg-card px-3.5 py-2 text-sm text-muted-foreground italic">
                {visitorTyping === "…" ? "…" : visitorTyping}
              </div>
            </div>
          )}
        </div>

        <form
          className="shrink-0 border-t bg-card p-3"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <div className="mb-2">
            <CopilotBar conversationId={id} text={text} setText={setText} enabled={me.features.copilot} />
          </div>
          <div className="flex items-end gap-2 rounded-xl border bg-background p-2 focus-within:border-primary/50 focus-within:ring-3 focus-within:ring-primary/10">
            <Textarea
              value={text}
              onChange={(e) => onType(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              rows={1}
              placeholder={c.channel === "WEB" && !d.live && !v.email ? "Visitor is offline and left no email — they'll see it on their next visit" : "Write a reply… (Enter to send, Shift+Enter for a new line)"}
              className="max-h-40 min-h-9 flex-1 resize-none border-0 bg-transparent p-1.5 shadow-none focus-visible:ring-0"
              aria-label="Reply"
            />
            <Button type="submit" size="icon" disabled={!text.trim() || sending} aria-label="Send">
              {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            </Button>
          </div>
        </form>
      </section>

      <VisitorPanel d={d} now={now} />
      <SaveAnswer value={saving} onClose={() => setSaving(null)} />
    </div>
  );
}

/** Turns an agent's reply into knowledge the AI assistant can reuse. */
function SaveAnswer({ value, onClose }: { value: { question: string; answer: string } | null; onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (value) {
      setTitle(value.question.slice(0, 160));
      setContent(value.answer);
    }
  }, [value]);
  async function submit() {
    setBusy(true);
    try {
      await api("/api/knowledge", { body: { title, content } });
      toast.success("Saved. Your AI assistant will use this answer.");
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={Boolean(value)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Save as an answer for your AI</DialogTitle>
          <DialogDescription>Next time a customer asks this, your assistant can answer it on its own.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="sa-q">Question</Label>
            <Input id="sa-q" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What the customer asked" required minLength={2} maxLength={160} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sa-a">Answer</Label>
            <Textarea id="sa-a" value={content} onChange={(e) => setContent(e.target.value)} className="min-h-28" required />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || title.trim().length < 2 || content.trim().length < 5}>
              {busy && <Loader2 className="size-4 animate-spin" />} Save answer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MessageRow({ m, meId, onSave }: { m: MessageDto; meId: string; onSave?: () => void }) {
  if (m.senderType === "SYSTEM")
    return (
      <div className="flex justify-center">
        <span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">{m.body}</span>
      </div>
    );
  const mine = m.senderType !== "VISITOR";
  const who = m.senderType === "AI" ? "AI agent" : m.senderType === "BOT" ? "Automation" : m.userId === meId ? "You" : (m.author ?? "Agent");
  return (
    <div className={cn("group/msg flex flex-col", mine ? "items-end" : "items-start")}>
      <div className="mb-1 flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground">
        {mine && (m.senderType === "AI" ? <Bot className="size-3 text-primary" /> : m.senderType === "BOT" ? <Clock className="size-3" /> : <UserRound className="size-3" />)}
        {mine ? who : null}
        <span>{new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
        {onSave && (
          <button type="button" onClick={onSave} className="ml-1 inline-flex items-center gap-1 rounded px-1 text-primary opacity-0 transition group-hover/msg:opacity-100 focus-visible:opacity-100" title="Save this reply as an answer for your AI assistant">
            <BookmarkPlus className="size-3" /> Save as answer
          </button>
        )}
      </div>
      <div
        className={cn(
          "max-w-[78%] rounded-2xl px-3.5 py-2 text-[14px] leading-relaxed break-words whitespace-pre-wrap",
          !mine && "rounded-tl-md border bg-card text-ink",
          mine && m.senderType === "AGENT" && "rounded-tr-md bg-ink text-white",
          mine && m.senderType === "AI" && "rounded-tr-md bg-accent text-accent-foreground ring-1 ring-primary/15",
          mine && m.senderType === "BOT" && "rounded-tr-md bg-secondary text-ink ring-1 ring-border",
        )}
      >
        {m.attachments?.length ? (
          <div className={cn("flex flex-col gap-2", (m.body && !isFileLabel(m.body)) || "-mx-1.5 -my-0.5")}>
            {m.attachments.map((a) => (
              <AttachmentView key={a.id} a={a} />
            ))}
            {m.body && !isFileLabel(m.body) && <span>{m.body}</span>}
          </div>
        ) : (
          m.body
        )}
      </div>
    </div>
  );
}

/** "📷 Photo" / "📄 file.pdf" bodies are only labels for the inbox list: the file itself is shown. */
const isFileLabel = (body: string) => /^((📷 Photo|🎤 Voice message|🎬 Video|📄 .+)\n?)+$/u.test(body.trim());

function AttachmentView({ a }: { a: NonNullable<MessageDto["attachments"]>[number] }) {
  const src = `/api/media/${a.id}`;
  const size = a.size > 1024 * 1024 ? `${(a.size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(a.size / 1024))} KB`;
  if (a.kind === "image")
    return (
      <a href={src} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl" title="Open full size">
        {/* eslint-disable-next-line @next/next/no-img-element -- private, auth-protected file */}
        <img src={src} alt="Photo sent by the customer" loading="lazy" className="block h-auto max-h-96 w-64 max-w-full bg-muted object-contain sm:w-72" />
      </a>
    );
  if (a.kind === "audio") return <audio controls preload="none" src={src} className="w-64 max-w-full" aria-label="Voice message" />;
  if (a.kind === "video") return <video controls preload="metadata" src={src} className="block max-h-80 w-64 max-w-full rounded-xl sm:w-72" />;
  return (
    <a href={src} target="_blank" rel="noreferrer" className="flex items-center gap-2.5 rounded-xl border bg-background px-3 py-2 text-sm text-ink hover:bg-muted">
      <FileText className="size-5 shrink-0 text-primary" />
      <span className="min-w-0">
        <span className="block truncate font-medium">{a.name || (a.mime === "application/pdf" ? "Document.pdf" : "File")}</span>
        <span className="text-xs text-muted-foreground">{size} · open</span>
      </span>
    </a>
  );
}

function VisitorPanel({ d, now }: { d: Detail; now: number }) {
  const v = d.conversation.visitor;
  const [notes, setNotes] = useState(v.notes ?? "");
  const [email, setEmail] = useState(v.email ?? "");
  const [name, setName] = useState(v.name ?? "");
  useEffect(() => {
    setNotes(v.notes ?? "");
    setEmail(v.email ?? "");
    setName(v.name ?? "");
  }, [v.id, v.notes, v.email, v.name]);

  async function save(data: Record<string, string>) {
    try {
      await api(`/api/visitors/${v.id}`, { method: "PATCH", body: data });
      toast.success("Saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save");
    }
  }

  const rows = useMemo(
    () =>
      [
        { icon: MapPin, label: "Location", value: [v.city, v.country].filter(Boolean).join(", ") || null },
        { icon: Monitor, label: "Device", value: [v.browser, v.os].filter(Boolean).join(" · ") || null },
        { icon: Globe, label: "Language", value: v.language },
        { icon: ExternalLink, label: "Came from", value: v.referrer ? shortHost(v.referrer) : v.channel === "WEB" ? "Direct" : null },
        { icon: Clock, label: "Visits", value: `${v.visits} · first ${timeAgo(v.firstSeenAt)}` },
      ].filter((r) => r.value),
    [v],
  );

  return (
    <aside className="hidden w-[300px] shrink-0 overflow-y-auto border-l bg-card xl:block" aria-label="Visitor details">
      <div className="border-b p-4">
        <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Visitor</div>
        <div className="mt-3 space-y-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name !== (v.name ?? "") && save({ name })} placeholder="Add name" className="h-8" aria-label="Name" />
          <Input value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => email !== (v.email ?? "") && save({ email })} placeholder="Add email" className="h-8" aria-label="Email" type="email" />
          {v.phone && <div className="px-1 text-sm text-ink">{v.phone}</div>}
        </div>
        <dl className="mt-4 space-y-2.5">
          {rows.map((r) => (
            <div key={r.label} className="flex items-start gap-2.5 text-[13px]">
              <r.icon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
              <dt className="sr-only">{r.label}</dt>
              <dd className="min-w-0 break-words text-ink">{r.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {d.conversation.channel === "WEB" && (
        <div className="border-b p-4">
          <div className="flex items-center justify-between">
            <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Live activity</div>
            {d.live && (
              <span className="flex items-center gap-1.5 text-xs font-medium text-ink">
                <span className="live-dot" /> On site {duration(now - d.live.since)}
              </span>
            )}
          </div>
          {d.liveLocked ? (
            <Link href="/app/billing" className="mt-3 flex items-start gap-2 rounded-lg border border-dashed p-2.5 text-[13px] text-muted-foreground hover:border-primary/40">
              <Lock className="mt-0.5 size-3.5 shrink-0 text-primary" />
              <span>See the page this visitor is reading right now, live. Available on Starter and above.</span>
            </Link>
          ) : d.live ? (
            <a href={d.live.url} target="_blank" rel="noreferrer" className="mt-3 block rounded-lg border bg-accent/50 p-2.5 text-[13px] hover:border-primary/40">
              <div className="truncate font-medium text-ink">{d.live.title || shortUrl(d.live.url)}</div>
              <div className="truncate text-xs text-muted-foreground">
                {shortUrl(d.live.url)} · {duration(now - d.live.pageSince)}
              </div>
            </a>
          ) : (
            <p className="mt-2 text-[13px] text-muted-foreground">Not on your website right now.</p>
          )}

          <div className="mt-4 text-xs font-medium text-muted-foreground">Visited pages</div>
          <ol className="mt-2 space-y-2">
            {d.pageViews.map((p) => (
              <li key={p.id} className="flex gap-2 text-[13px]">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary/50" />
                <div className="min-w-0">
                  <a href={p.url} target="_blank" rel="noreferrer" className="block truncate text-ink hover:text-primary">
                    {p.title || shortUrl(p.url)}
                  </a>
                  <div className="text-[11px] text-muted-foreground">{timeAgo(p.createdAt)}</div>
                </div>
              </li>
            ))}
          </ol>
          {d.pageHistoryLocked && (
            <Link href="/app/billing" className="mt-3 flex items-center gap-1.5 text-xs text-primary hover:underline">
              <Lock className="size-3" /> Full page history on Starter and above
            </Link>
          )}
        </div>
      )}

      <div className="p-4">
        <label htmlFor="notes" className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Notes
        </label>
        <Textarea
          id="notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => notes !== (v.notes ?? "") && save({ notes })}
          placeholder="Only your team sees this"
          className="mt-2 min-h-24 text-[13px]"
        />
      </div>
    </aside>
  );
}

function shortHost(u: string) {
  try {
    return new URL(u).host;
  } catch {
    return u;
  }
}
