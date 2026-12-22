"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, BookmarkPlus, Bot, CheckCircle2, ChevronDown, Clock, Inbox, Loader2, Lock, PanelRight, PanelRightClose, Paperclip, RotateCcw, Search, Send, UserRound, FileText, X } from "lucide-react";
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
              {status === "OPEN" ? "When a visitor writes on your website or WhatsApp, or calls your number, the conversation appears here instantly." : "Chats you mark as solved are kept here."}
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
  const [files, setFiles] = useState<File[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState<{ question: string; answer: string } | null>(null);
  const [visitorTyping, setVisitorTyping] = useState("");
  const [now, setNow] = useState(Date.now());
  const scroller = useRef<HTMLDivElement>(null);
  const [infoOpen, setInfoOpen] = useState(() => typeof window !== "undefined" && localStorage.getItem(INFO_KEY) !== "0" && window.matchMedia("(min-width: 1280px)").matches);
  function toggleInfo(open: boolean) {
    setInfoOpen(open);
    if (window.matchMedia("(min-width: 1280px)").matches) localStorage.setItem(INFO_KEY, open ? "1" : "0");
  }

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

  function addFiles(list: File[]) {
    const big = list.find((f) => f.size > MAX_FILE);
    if (big) return toast.error(`${big.name} is larger than 16 MB`);
    if (files.length + list.length > 5) toast.error("Up to 5 files at a time");
    setFiles((p) => [...p, ...list].slice(0, 5));
  }

  async function send() {
    const body = text.trim();
    if ((!body && !files.length) || sending) return;
    setSending(true);
    try {
      if (files.length) await sendFiles(id, body, files);
      else await api(`/api/conversations/${id}/messages`, { body: { body } });
      setText("");
      setFiles([]);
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
            <Button
              variant={infoOpen ? "secondary" : "outline"}
              size="icon-sm"
              onClick={() => toggleInfo(!infoOpen)}
              aria-label={infoOpen ? "Hide customer details" : "Show customer details"}
              aria-pressed={infoOpen}
              title="Customer details"
            >
              <PanelRight className="size-4" />
            </Button>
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
          <div
            className="rounded-xl border bg-background p-2 focus-within:border-primary/50 focus-within:ring-3 focus-within:ring-primary/10 data-[drop=true]:border-primary data-[drop=true]:ring-3 data-[drop=true]:ring-primary/20"
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes("Files")) return;
              e.preventDefault();
              e.currentTarget.dataset.drop = "true";
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) e.currentTarget.dataset.drop = "false";
            }}
            onDrop={(e) => {
              if (!e.dataTransfer.files.length) return;
              e.preventDefault();
              e.currentTarget.dataset.drop = "false";
              addFiles(Array.from(e.dataTransfer.files));
            }}
          >
            {files.length > 0 && (
              <ul className="mb-2 flex flex-wrap gap-2" aria-label="Files to send">
                {files.map((f, i) => (
                  <PendingFile key={`${f.name}-${f.size}-${i}`} file={f} onRemove={() => setFiles((p) => p.filter((_, j) => j !== i))} />
                ))}
              </ul>
            )}
            <div className="flex items-end gap-2">
            <input
              ref={fileInput}
              type="file"
              multiple
              hidden
              accept={ACCEPT}
              onChange={(e) => {
                addFiles(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
            <Button type="button" variant="ghost" size="icon" className="text-muted-foreground hover:text-primary" onClick={() => fileInput.current?.click()} disabled={sending} aria-label="Attach photos, videos or files" title="Attach photos, videos or files">
              <Paperclip className="size-4" />
            </Button>
            <Textarea
              value={text}
              onChange={(e) => onType(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              onPaste={(e) => {
                const pasted = Array.from(e.clipboardData.files);
                if (!pasted.length) return;
                e.preventDefault();
                addFiles(pasted);
              }}
              rows={1}
              placeholder={c.channel === "WEB" && !d.live && !v.email ? "Visitor is offline and left no email — they'll see it on their next visit" : "Write a reply… (Enter to send, Shift+Enter for a new line)"}
              className="max-h-40 min-h-9 flex-1 resize-none border-0 bg-transparent p-1.5 shadow-none focus-visible:ring-0"
              aria-label="Reply"
            />
            <Button type="submit" size="icon" disabled={(!text.trim() && !files.length) || sending} aria-label="Send">
              {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            </Button>
            </div>
          </div>
        </form>
      </section>

      <VisitorPanel d={d} now={now} open={infoOpen} onClose={() => toggleInfo(false)} />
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

const MAX_FILE = 16 * 1024 * 1024;
const ACCEPT = "image/*,video/*,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip";

/** Sends a reply with files (multipart: the JSON api() helper can't carry them). */
async function sendFiles(conversationId: string, body: string, files: File[]) {
  const fd = new FormData();
  if (body) fd.append("body", body);
  for (const f of files) fd.append("files", f, f.name);
  let r: Response;
  try {
    r = await fetch(`/api/conversations/${conversationId}/messages`, { method: "POST", body: fd, credentials: "same-origin" });
  } catch {
    throw new Error("You're offline or the server can't be reached. Check your connection and try again.");
  }
  const data = (await r.json().catch(() => ({}))) as { error?: string };
  if (!r.ok) throw new Error(r.status === 413 ? "This file is too large to send." : (data.error ?? `Request failed (${r.status})`));
}

/** A file waiting in the composer: a thumbnail for photos, the name for everything else. */
function PendingFile({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [thumb, setThumb] = useState<string | null>(null);
  useEffect(() => {
    if (!file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the object URL must be created and revoked with the effect
    setThumb(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const size = file.size > 1048576 ? `${(file.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`;
  return (
    <li className="relative flex h-14 items-center gap-2 overflow-hidden rounded-lg border bg-muted/40 pr-8 text-sm">
      {thumb ? (
        // eslint-disable-next-line @next/next/no-img-element -- local preview of a file not uploaded yet
        <img src={thumb} alt="" className="size-14 object-cover" />
      ) : (
        <span className="grid size-14 place-items-center bg-muted text-primary">
          <FileText className="size-5" />
        </span>
      )}
      <span className="max-w-40 min-w-0 py-1">
        <span className="block truncate font-medium text-ink">{file.name}</span>
        <span className="text-xs text-muted-foreground">{size}</span>
      </span>
      <button type="button" onClick={onRemove} className="absolute top-1 right-1 grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-background hover:text-ink" aria-label={`Remove ${file.name}`}>
        <X className="size-3.5" />
      </button>
    </li>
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
        <img src={src} alt={a.name || "Photo"} loading="lazy" className="block h-auto max-h-96 w-64 max-w-full bg-muted object-contain sm:w-72" />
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

const INFO_KEY = "amah.customerPanel";

/** Customer details beside the conversation: contact data (only what we know) and the pages they viewed. */
function VisitorPanel({ d, now, open, onClose }: { d: Detail; now: number; open: boolean; onClose: () => void }) {
  const v = d.conversation.visitor;

  async function save(data: Record<string, string>) {
    try {
      await api(`/api/visitors/${v.id}`, { method: "PATCH", body: data });
      toast.success("Saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save");
    }
  }

  const facts = [
    { label: "Location", value: [v.city, v.country].filter(Boolean).join(", ") },
    { label: "Browser", value: [v.browser, v.os].filter(Boolean).join(" · ") },
    { label: "Language", value: v.language ?? "" },
    { label: "Came from", value: v.referrer ? shortHost(v.referrer) : "" },
    { label: "Visits", value: v.channel === "WEB" ? `${v.visits} · first ${timeAgo(v.firstSeenAt)}` : "" },
  ].filter((f) => f.value);

  return (
    <>
      {open && <button aria-label="Close customer details" onClick={onClose} className="fixed inset-0 z-30 bg-black/20 xl:hidden" />}
      <aside
        className={cn(
          "w-[320px] max-w-[88vw] shrink-0 overflow-y-auto border-l bg-card",
          "fixed inset-y-0 right-0 z-40 shadow-xl xl:static xl:z-auto xl:shadow-none",
          open ? "block" : "hidden",
        )}
        aria-label="Customer details"
      >
        <PanelSection
          title="Customer data"
          action={
            <button onClick={onClose} className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-ink" aria-label="Hide customer details" title="Hide">
              <PanelRightClose className="size-4" />
            </button>
          }
        >
          <dl className="grid grid-cols-[88px_1fr] items-center gap-x-3 gap-y-1.5 text-[13px]">
            <EditableField key={`n${v.id}${v.name}`} label="Name" value={v.name} placeholder="Add name" onSave={(name) => save({ name })} />
            <EditableField key={`e${v.id}${v.email}`} label="Email" type="email" value={v.email} placeholder="Add email" onSave={(email) => save({ email })} />
            <EditableField key={`p${v.id}${v.phone}`} label="Phone" type="tel" value={v.phone} placeholder="Add phone" onSave={(phone) => save({ phone })} />
            {facts.map((f) => (
              <div key={f.label} className="contents">
                <dt className="py-1 text-muted-foreground">{f.label}</dt>
                <dd className="min-w-0 py-1 break-words text-ink">{f.value}</dd>
              </div>
            ))}
          </dl>
        </PanelSection>

        <LastViewed d={d} now={now} />

        <PanelSection title="Notes">
          <NotesField key={`${v.id}${v.notes}`} value={v.notes} onSave={(notes) => save({ notes })} />
        </PanelSection>
      </aside>
    </>
  );
}

function PanelSection({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="border-b px-4 py-3.5 last:border-b-0">
      <header className="flex items-center gap-2">
        <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex items-center gap-1 text-sm font-semibold text-ink">
          {title}
          <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", !open && "-rotate-90")} />
        </button>
        <div className="ml-auto">{action}</div>
      </header>
      {open && <div className="mt-3">{children}</div>}
    </section>
  );
}

/** Looks like text; becomes an input on focus and saves on blur or Enter. */
function EditableField({ label, value, placeholder, type = "text", onSave }: { label: string; value: string | null; placeholder: string; type?: string; onSave: (v: string) => void }) {
  const [val, setVal] = useState(value ?? "");
  const id = `field-${label.toLowerCase()}`;
  return (
    <>
      <dt className="py-1 text-muted-foreground">
        <label htmlFor={id}>{label}</label>
      </dt>
      <dd className="min-w-0">
        <input
          id={id}
          type={type}
          value={val}
          placeholder={placeholder}
          onChange={(e) => setVal(e.target.value)}
          onBlur={() => val.trim() !== (value ?? "") && onSave(val.trim())}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className="h-7 w-full truncate rounded-md border border-transparent bg-transparent px-1.5 -mx-1.5 text-[13px] text-ink outline-none placeholder:text-muted-foreground/70 hover:border-border focus:border-primary/50 focus:bg-background focus:ring-2 focus:ring-primary/10"
        />
      </dd>
    </>
  );
}

function NotesField({ value, onSave }: { value: string | null; onSave: (v: string) => void }) {
  const [notes, setNotes] = useState(value ?? "");
  return (
    <Textarea
      aria-label="Notes"
      value={notes}
      onChange={(e) => setNotes(e.target.value)}
      onBlur={() => notes !== (value ?? "") && onSave(notes)}
      placeholder="Only your team sees this"
      className="min-h-20 text-[13px]"
    />
  );
}

function fullDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

function LastViewed({ d, now }: { d: Detail; now: number }) {
  const [all, setAll] = useState(false);
  const views = d.pageViews;
  if (d.conversation.channel !== "WEB" && !views.length) return null;
  const liveNow = Boolean(d.live && !d.liveLocked);
  const [last, ...rest] = views;
  // While they're on the site the live page is on top, so the history includes the latest saved view too.
  const history = liveNow ? views : rest;

  return (
    <PanelSection
      title="Last viewed page"
      action={
        d.live ? (
          <span className="flex items-center gap-1.5 text-xs font-medium text-ink">
            <span className="live-dot" /> On site {duration(now - d.live.since)}
          </span>
        ) : null
      }
    >
      {liveNow && d.live ? (
        <a href={d.live.url} target="_blank" rel="noreferrer" className="group block">
          <div className="truncate text-[13px] text-ink group-hover:text-primary group-hover:underline">{d.live.url}</div>
          <div className="mt-0.5 text-xs text-muted-foreground">Viewing now · {duration(now - d.live.pageSince)}</div>
        </a>
      ) : last ? (
        <a href={last.url} target="_blank" rel="noreferrer" className="group block">
          <div className="truncate text-[13px] text-ink group-hover:text-primary group-hover:underline">{last.url}</div>
          <div className="mt-0.5 text-xs text-muted-foreground">{fullDate(last.createdAt)}</div>
        </a>
      ) : (
        <p className="text-[13px] text-muted-foreground">No pages viewed yet.</p>
      )}

      {all && history.length > 0 && (
        <ol className="mt-3 space-y-2.5 border-l pl-3">
          {history.map((p) => (
            <li key={p.id} className="min-w-0">
              <a href={p.url} target="_blank" rel="noreferrer" className="block truncate text-[13px] text-ink hover:text-primary hover:underline" title={p.url}>
                {p.title || shortUrl(p.url)}
              </a>
              <div className="truncate text-[11px] text-muted-foreground">
                {shortUrl(p.url)} · {fullDate(p.createdAt)}
              </div>
            </li>
          ))}
        </ol>
      )}

      {history.length > 0 && (
        <button onClick={() => setAll(!all)} className="mt-2.5 text-[13px] font-medium text-ink underline underline-offset-2 hover:text-primary">
          {all ? "Show less" : "Show all"}
        </button>
      )}
      {d.pageHistoryLocked && (
        <Link href="/app/billing" className="mt-3 flex items-center gap-1.5 text-xs text-primary hover:underline">
          <Lock className="size-3" /> Full page history on Starter and above
        </Link>
      )}
    </PanelSection>
  );
}

function shortHost(u: string) {
  try {
    return new URL(u).host;
  } catch {
    return u;
  }
}
