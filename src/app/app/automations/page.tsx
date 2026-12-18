"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, MoreHorizontal, Pencil, Plus, Trash2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Empty, PageHeader } from "@/components/app/bits";
import { api } from "@/lib/client";
import { describeTrigger, type Trigger } from "@/lib/automation";

interface Automation {
  id: string;
  name: string;
  enabled: boolean;
  trigger: Trigger;
  message: string;
  fired: number;
}

const TEMPLATES: Omit<Automation, "id" | "fired" | "enabled">[] = [
  { name: "Welcome new visitors", trigger: { type: "first_visit", seconds: 10 }, message: "Hi! 👋 First time here? Ask me anything, I'm happy to help." },
  { name: "Help on the pricing page", trigger: { type: "page_url", contains: "pricing", seconds: 20 }, message: "Comparing plans? I can help you pick the right one in a minute." },
  { name: "Don't leave yet", trigger: { type: "exit_intent" }, message: "Before you go — any question I can answer for you?" },
  { name: "Welcome back", trigger: { type: "returning_visitor", seconds: 5 }, message: "Welcome back! 😊 Can I help you pick up where you left off?" },
];

const TRIGGER_LABEL: Record<Trigger["type"], string> = {
  time_on_page: "Time spent on any page",
  page_url: "Visitor opens a specific page",
  first_visit: "First-time visitor",
  returning_visitor: "Returning visitor",
  exit_intent: "Visitor is about to leave (desktop)",
  scroll_depth: "Visitor scrolls down a page",
};

export default function AutomationsPage() {
  const [list, setList] = useState<Automation[] | null>(null);
  const [limit, setLimit] = useState(1);
  const [editing, setEditing] = useState<Partial<Automation> | null>(null);
  const [deleting, setDeleting] = useState<Automation | null>(null);

  const load = () =>
    api<{ automations: Automation[]; limit: number }>("/api/automations")
      .then((r) => {
        setList(r.automations);
        setLimit(r.limit);
      })
      .catch((e) => toast.error(e.message));
  useEffect(() => {
    load();
  }, []);

  async function toggle(a: Automation, enabled: boolean) {
    setList((p) => p?.map((x) => (x.id === a.id ? { ...x, enabled } : x)) ?? p);
    try {
      await api(`/api/automations/${a.id}`, { method: "PATCH", body: { enabled } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't update");
      load();
    }
  }

  async function remove() {
    if (!deleting) return;
    try {
      await api(`/api/automations/${deleting.id}`, { method: "DELETE" });
      toast.success("Automation deleted");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't delete");
    }
    setDeleting(null);
  }

  const atLimit = (list?.length ?? 0) >= limit;

  return (
    <div>
      <PageHeader
        title="Automations"
        description="Start conversations automatically at the right moment. Visitors who get a timely message are far more likely to ask a question and buy."
        actions={
          <Button onClick={() => setEditing({ enabled: true, trigger: { type: "time_on_page", seconds: 15 }, name: "", message: "" })} disabled={atLimit}>
            <Plus className="size-4" /> New automation
          </Button>
        }
      />
      <div className="space-y-6 p-4 lg:p-8">
        {atLimit && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            You&apos;re using {list?.length} of {limit} automations on your plan.
            <Link href="/app/billing" className="font-medium underline">
              Upgrade for more
            </Link>
          </div>
        )}
        {!list && (
          <div className="flex justify-center py-16 text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
          </div>
        )}
        {list?.length === 0 && (
          <div className="rounded-2xl border bg-card">
            <Empty icon={Zap} title="No automations yet">
              Pick a template below or create your own.
            </Empty>
          </div>
        )}
        {list && list.length > 0 && (
          <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
            {list.map((a) => (
              <li key={a.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-5 sm:px-5">
                <Switch checked={a.enabled} onCheckedChange={(v) => toggle(a, v)} aria-label={`Turn ${a.name} ${a.enabled ? "off" : "on"}`} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-ink">{a.name}</div>
                  <div className="text-xs text-muted-foreground">{describeTrigger(a.trigger)}</div>
                  <div className="mt-1.5 line-clamp-1 text-[13px] text-ink/80">“{a.message}”</div>
                </div>
                <div className="text-sm text-muted-foreground tabular-nums sm:w-24 sm:text-right">
                  <span className="font-medium text-ink">{a.fired}</span> sent
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger className="rounded-lg p-2 hover:bg-muted" aria-label="More actions">
                    <MoreHorizontal className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setEditing(a)}>
                      <Pencil className="size-4" /> Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem variant="destructive" onClick={() => setDeleting(a)}>
                      <Trash2 className="size-4" /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
        )}

        <section>
          <h2 className="text-sm font-semibold text-ink">Templates</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {TEMPLATES.map((t) => (
              <button
                key={t.name}
                disabled={atLimit}
                onClick={() => setEditing({ ...t, enabled: true })}
                className="rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary/40 disabled:opacity-50"
              >
                <div className="text-sm font-medium text-ink">{t.name}</div>
                <div className="mt-1 text-xs text-muted-foreground">{describeTrigger(t.trigger)}</div>
                <div className="mt-3 line-clamp-2 text-[13px] text-ink/80">“{t.message}”</div>
              </button>
            ))}
          </div>
        </section>
      </div>

      <Editor value={editing} onClose={() => setEditing(null)} onSaved={load} />

      <AlertDialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>Visitors will stop receiving this message. This can&apos;t be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={remove}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Editor({ value, onClose, onSaved }: { value: Partial<Automation> | null; onClose: () => void; onSaved: () => void }) {
  const [a, setA] = useState<Partial<Automation>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (value) setA(value);
  }, [value]);
  const t = a.trigger ?? { type: "time_on_page", seconds: 15 };

  function setTrigger(type: Trigger["type"]) {
    const defaults: Record<Trigger["type"], Trigger> = {
      time_on_page: { type: "time_on_page", seconds: 15 },
      page_url: { type: "page_url", contains: "/pricing", seconds: 10 },
      first_visit: { type: "first_visit", seconds: 10 },
      returning_visitor: { type: "returning_visitor", seconds: 5 },
      exit_intent: { type: "exit_intent" },
      scroll_depth: { type: "scroll_depth", percent: 60 },
    };
    setA({ ...a, trigger: defaults[type] });
  }

  async function save() {
    setBusy(true);
    try {
      const payload = { name: a.name, enabled: a.enabled ?? true, trigger: a.trigger, message: a.message };
      if (a.id) await api(`/api/automations/${a.id}`, { method: "PATCH", body: payload });
      else await api("/api/automations", { body: payload });
      toast.success(a.id ? "Automation updated" : "Automation is live");
      onSaved();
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
          <DialogTitle>{a.id ? "Edit automation" : "New automation"}</DialogTitle>
          <DialogDescription>Choose when the message is sent. Each visitor gets it at most once a day.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="a-name">Name</Label>
            <Input id="a-name" value={a.name ?? ""} onChange={(e) => setA({ ...a, name: e.target.value })} placeholder="e.g. Help on pricing page" required />
          </div>
          <div className="space-y-1.5">
            <Label>When</Label>
            <Select value={t.type} onValueChange={(v) => setTrigger(v as Trigger["type"])}>
              <SelectTrigger className="w-full">
                <SelectValue>{TRIGGER_LABEL[t.type]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(TRIGGER_LABEL) as Trigger["type"][]).map((k) => (
                  <SelectItem key={k} value={k}>
                    {TRIGGER_LABEL[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {t.type === "page_url" && (
              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="a-url">Page address contains</Label>
                <Input id="a-url" value={t.contains} onChange={(e) => setA({ ...a, trigger: { ...t, contains: e.target.value } })} placeholder="/pricing" required />
              </div>
            )}
            {"seconds" in t && (
              <div className="space-y-1.5">
                <Label htmlFor="a-sec">After (seconds)</Label>
                <Input
                  id="a-sec"
                  type="number"
                  min={t.type === "time_on_page" ? 1 : 0}
                  max={3600}
                  value={t.seconds}
                  onChange={(e) => setA({ ...a, trigger: { ...t, seconds: Number(e.target.value) } as Trigger })}
                />
              </div>
            )}
            {t.type === "scroll_depth" && (
              <div className="space-y-1.5">
                <Label htmlFor="a-pct">Scrolled (%)</Label>
                <Input id="a-pct" type="number" min={10} max={100} value={t.percent} onChange={(e) => setA({ ...a, trigger: { ...t, percent: Number(e.target.value) } })} />
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="a-msg">Message</Label>
            <Textarea id="a-msg" value={a.message ?? ""} onChange={(e) => setA({ ...a, message: e.target.value })} className="min-h-24" required maxLength={1000} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" />} {a.id ? "Save changes" : "Create automation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
