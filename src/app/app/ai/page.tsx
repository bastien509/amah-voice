"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Bot, BookOpen, Globe, Loader2, Plus, Send, Sparkles, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty, PageHeader } from "@/components/app/bits";
import { UnansweredQuestions } from "@/components/app/unanswered";
import { useApp } from "@/components/app/provider";
import { api, timeAgo } from "@/lib/client";
import { cn } from "@/lib/utils";

interface AiSettings {
  enabled?: boolean;
  mode?: "always" | "offline";
  name?: string;
  tone?: string;
  instructions?: string;
}
interface Knowledge {
  id: string;
  title: string;
  content: string;
  source: string;
  createdAt: string;
}

export default function AiPage() {
  const { me, refreshMe } = useApp();
  const [ai, setAi] = useState<AiSettings | null>(null);
  const [knowledge, setKnowledge] = useState<Knowledge[]>([]);
  const [configured, setConfigured] = useState(true);
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [importUrl, setImportUrl] = useState(me.workspace.websiteUrl ?? "");
  const [importing, setImporting] = useState(false);

  const load = () =>
    api<{ ai: AiSettings; knowledge: Knowledge[]; configured: boolean }>("/api/settings/ai")
      .then((r) => {
        setAi(r.ai);
        setKnowledge(r.knowledge);
        setConfigured(r.configured);
      })
      .catch((e) => toast.error(e.message));
  useEffect(() => {
    load();
  }, []);

  async function save(patch: AiSettings, quiet = false) {
    setSaving(true);
    try {
      const r = await api<{ ai: AiSettings }>("/api/settings/ai", { method: "PATCH", body: patch });
      setAi(r.ai);
      void refreshMe();
      if (!quiet) toast.success("AI settings saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setSaving(false);
    }
  }

  async function importSite() {
    setImporting(true);
    try {
      const r = await api<{ imported: number }>("/api/knowledge/import", { body: { url: importUrl } });
      toast.success(`Learned from ${r.imported} page${r.imported > 1 ? "s" : ""} of your website`);
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Import failed");
    } finally {
      setImporting(false);
    }
  }

  async function removeItem(id: string) {
    setKnowledge((k) => k.filter((x) => x.id !== id));
    await api(`/api/knowledge/${id}`, { method: "DELETE" }).catch((e) => {
      toast.error(e.message);
      load();
    });
  }

  if (!ai)
    return (
      <div className="flex justify-center py-24 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );

  return (
    <div>
      <PageHeader
        title="AI agent"
        description="An assistant trained on your business answers visitors instantly, day and night, and hands the chat to your team when a human is needed."
        actions={
          <label className="flex items-center gap-3 rounded-xl border bg-card px-4 py-2.5 text-sm font-medium text-ink">
            <Switch checked={Boolean(ai.enabled)} onCheckedChange={(v) => save({ enabled: v })} disabled={saving || !configured} />
            {ai.enabled ? "AI agent is on" : "AI agent is off"}
          </label>
        }
      />
      <div className="grid gap-6 p-4 lg:p-8 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-6">
          {!configured && (
            <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertTriangle className="size-5 shrink-0" />
              The AI service isn&apos;t connected on this server yet. You can prepare your knowledge now; the agent switches on once the server admin adds the Claude API key.
            </div>
          )}

          <UnansweredQuestions onAnswered={load} />

          <section className="rounded-2xl border bg-card p-5 sm:p-6">
            <h2 className="text-base font-semibold text-ink">Personality</h2>
            <form
              className="mt-4 grid gap-4 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                save({ name: ai.name, tone: ai.tone, instructions: ai.instructions, mode: ai.mode });
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="ai-name">Assistant name</Label>
                <Input id="ai-name" value={ai.name ?? ""} onChange={(e) => setAi({ ...ai, name: e.target.value })} maxLength={60} />
              </div>
              <div className="space-y-1.5">
                <Label>When should it reply?</Label>
                <Select value={ai.mode ?? "always"} onValueChange={(v) => setAi({ ...ai, mode: v as AiSettings["mode"] })}>
                  <SelectTrigger className="w-full">
                    <SelectValue>{ai.mode === "offline" ? "Only when no one from the team is online" : "Always first, team takes over"}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="always">Always first, team takes over</SelectItem>
                    <SelectItem value="offline">Only when no one from the team is online</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ai-tone">Tone</Label>
                <Input id="ai-tone" value={ai.tone ?? ""} onChange={(e) => setAi({ ...ai, tone: e.target.value })} placeholder="friendly and concise" maxLength={120} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ai-ins">Rules for the assistant</Label>
                <Textarea
                  id="ai-ins"
                  value={ai.instructions ?? ""}
                  onChange={(e) => setAi({ ...ai, instructions: e.target.value })}
                  placeholder={"e.g. Always offer free shipping over $50.\nNever promise delivery dates.\nFor refunds, ask for the order number."}
                  className="min-h-28"
                  maxLength={4000}
                />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={saving}>
                  {saving && <Loader2 className="size-4 animate-spin" />} Save
                </Button>
              </div>
            </form>
          </section>

          <section className="rounded-2xl border bg-card p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-ink">Knowledge</h2>
                <p className="text-sm text-muted-foreground">The assistant only answers from what you put here. It never invents prices or policies.</p>
              </div>
              <Button variant="outline" onClick={() => setAdding(true)}>
                <Plus className="size-4" /> Add answer
              </Button>
            </div>

            <form
              className="mt-5 flex flex-col gap-2 rounded-xl bg-muted/60 p-3 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                importSite();
              }}
            >
              <div className="relative flex-1">
                <Globe className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={importUrl} onChange={(e) => setImportUrl(e.target.value)} placeholder="https://yourwebsite.com" className="bg-card pl-9" aria-label="Website to learn from" />
              </div>
              <Button type="submit" disabled={importing || !importUrl}>
                {importing ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                {importing ? "Reading your website…" : "Learn from my website"}
              </Button>
            </form>

            {knowledge.length === 0 ? (
              <Empty icon={BookOpen} title="No knowledge yet">
                Import your website above, or add your most common questions and answers.
              </Empty>
            ) : (
              <ul className="mt-4 divide-y rounded-xl border">
                {knowledge.map((k) => (
                  <li key={k.id} className="flex gap-3 p-3.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-ink">{k.title}</span>
                        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground uppercase">{k.source}</span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[13px] text-muted-foreground">{k.content}</p>
                      <div className="mt-1 text-[11px] text-muted-foreground">Added {timeAgo(k.createdAt)}</div>
                    </div>
                    <button onClick={() => removeItem(k.id)} className="h-fit rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" aria-label={`Delete ${k.title}`}>
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <Playground name={ai.name || "Assistant"} disabled={!configured} />
      </div>

      <AddKnowledge open={adding} onClose={() => setAdding(false)} onAdded={load} />
    </div>
  );
}

function AddKnowledge({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: () => void }) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    try {
      await api("/api/knowledge", { body: { title, content } });
      toast.success("Added to knowledge");
      setTitle("");
      setContent("");
      onAdded();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't add");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add an answer</DialogTitle>
          <DialogDescription>Write it the way you&apos;d explain it to a new employee.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="k-t">Question or topic</Label>
            <Input id="k-t" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What are your delivery times?" required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="k-c">Answer</Label>
            <Textarea id="k-c" value={content} onChange={(e) => setContent(e.target.value)} className="min-h-32" placeholder="We ship within 24h. Delivery takes 2–4 business days in the US…" required />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" />} Add
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Playground({ name, disabled }: { name: string; disabled: boolean }) {
  const [msgs, setMsgs] = useState<{ role: "user" | "ai"; text: string; handoff?: boolean }[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  // A block body on purpose: newer browsers return a Promise from scrollIntoView, and React would try to call it
  // as this effect's cleanup when the page is left ("This page couldn't load").
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs, busy]);

  async function ask() {
    const q = text.trim();
    if (!q) return;
    setText("");
    setMsgs((m) => [...m, { role: "user", text: q }]);
    setBusy(true);
    try {
      const r = await api<{ reply: string; handoff: boolean }>("/api/ai/test", { body: { message: q } });
      setMsgs((m) => [...m, { role: "ai", text: r.reply, handoff: r.handoff }]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No answer");
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="flex h-[620px] flex-col overflow-hidden rounded-2xl border bg-card xl:sticky xl:top-6">
      <div className="border-b px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Bot className="size-4 text-primary" /> Try your assistant
        </div>
        <p className="text-xs text-muted-foreground">Ask what a customer would ask. Nothing here reaches real visitors.</p>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-background p-4">
        {msgs.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">Try: “How long does delivery take?”</p>}
        {msgs.map((m, i) => (
          <div key={i} className={cn("flex flex-col", m.role === "user" ? "items-end" : "items-start")}>
            <div className="mb-1 flex items-center gap-1 px-1 text-[11px] text-muted-foreground">
              {m.role === "ai" ? <Bot className="size-3" /> : <UserRound className="size-3" />} {m.role === "ai" ? name : "Visitor"}
            </div>
            <div className={cn("max-w-[85%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap", m.role === "user" ? "rounded-tr-md bg-ink text-white" : "rounded-tl-md border bg-card text-ink")}>
              {m.text}
            </div>
            {m.handoff && <div className="mt-1 px-1 text-[11px] text-amber-700">→ Would hand this chat to your team</div>}
          </div>
        ))}
        {busy && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" /> {name} is thinking…
          </div>
        )}
        <div ref={end} />
      </div>
      <form
        className="flex gap-2 border-t p-3"
        onSubmit={(e) => {
          e.preventDefault();
          ask();
        }}
      >
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={disabled ? "AI service not configured" : "Ask a question…"} disabled={disabled || busy} aria-label="Test question" />
        <Button type="submit" size="icon" disabled={disabled || busy || !text.trim()} aria-label="Ask">
          <Send className="size-4" />
        </Button>
      </form>
    </aside>
  );
}
