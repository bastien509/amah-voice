"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, Loader2, Smartphone, Trash2, UserPlus, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/app/bits";
import { useApp } from "@/components/app/provider";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import type { WidgetSettings } from "@/lib/widget-settings";
import { PlacementSection, WidgetPreview, type Device } from "@/components/app/widget-placement";
import { ProfilePhotoDialog, UserAvatar } from "@/components/app/profile-photo";

const SWATCHES = ["#0F766E", "#2563EB", "#7C3AED", "#DB2777", "#EA580C", "#16A34A", "#0F172A", "#B45309"];

export default function SettingsPage() {
  const [tab, setTab] = useState("widget");
  // Deep links like /app/settings#mobile open the matching tab.
  useEffect(() => {
    const fromHash = () => {
      const h = location.hash.slice(1);
      if (["widget", "workspace", "team", "mobile", "account"].includes(h)) setTab(h);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);
  return (
    <div>
      <PageHeader title="Settings" description="Customize your chat widget, your workspace and your team." />
      <div className="p-4 lg:p-8">
        <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
          <TabsList>
            <TabsTrigger value="widget">Chat widget</TabsTrigger>
            <TabsTrigger value="workspace">Workspace</TabsTrigger>
            <TabsTrigger value="team">Team</TabsTrigger>
            <TabsTrigger value="mobile">Mobile app</TabsTrigger>
            <TabsTrigger value="account">My account</TabsTrigger>
          </TabsList>
          <TabsContent value="widget" className="mt-6">
            <WidgetTab />
          </TabsContent>
          <TabsContent value="workspace" className="mt-6">
            <WorkspaceTab />
          </TabsContent>
          <TabsContent value="team" className="mt-6">
            <TeamTab />
          </TabsContent>
          <TabsContent value="mobile" className="mt-6">
            <MobileTab />
          </TabsContent>
          <TabsContent value="account" className="mt-6 space-y-4">
            <PhotoCard />
            <AccountTab />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function WidgetTab() {
  const [w, setW] = useState<WidgetSettings | null>(null);
  const [device, setDevice] = useState<Device>("desktop");
  const [busy, setBusy] = useState(false);
  const [wa, setWa] = useState<{ connected: boolean; label?: string } | null>(null);
  useEffect(() => {
    api<{ widget: WidgetSettings }>("/api/settings/widget").then((r) => setW(r.widget)).catch((e) => toast.error(e.message));
    api<{ whatsapp: { connected: boolean; label?: string } }>("/api/channels")
      .then((r) => setWa(r.whatsapp))
      .catch(() => setWa({ connected: false }));
  }, []);
  if (!w) return <Loader2 className="size-5 animate-spin text-muted-foreground" />;
  const set = (p: Partial<WidgetSettings>) => setW({ ...w, ...p });

  async function save() {
    setBusy(true);
    try {
      await api("/api/settings/widget", { method: "PATCH", body: w });
      toast.success("Widget updated — visitors see it on their next page load");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
      <form
        className="space-y-6 rounded-2xl border bg-card p-5 sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="space-y-2">
          <Label>Brand color</Label>
          <div className="flex flex-wrap items-center gap-2">
            {SWATCHES.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => set({ color: c })}
                className={cn("size-8 rounded-full ring-offset-2 transition", w.color.toLowerCase() === c.toLowerCase() && "ring-2 ring-ink")}
                style={{ background: c }}
                aria-label={`Use color ${c}`}
              />
            ))}
            <label className="flex items-center gap-2 rounded-lg border px-2 py-1 text-sm">
              <input type="color" value={w.color} onChange={(e) => set({ color: e.target.value })} className="size-6 cursor-pointer border-0 bg-transparent" aria-label="Custom color" />
              {w.color.toUpperCase()}
            </label>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="w-title">Header title</Label>
            <Input id="w-title" value={w.title} onChange={(e) => set({ title: e.target.value })} maxLength={60} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="w-launch">Launcher text</Label>
            <Input id="w-launch" value={w.launcherText} onChange={(e) => set({ launcherText: e.target.value })} maxLength={40} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="w-sub">Header subtitle</Label>
            <Input id="w-sub" value={w.subtitle} onChange={(e) => set({ subtitle: e.target.value })} maxLength={140} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="w-greet">Greeting message</Label>
            <Textarea id="w-greet" value={w.greeting} onChange={(e) => set({ greeting: e.target.value })} maxLength={300} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="w-off">Message when your team is offline</Label>
            <Input id="w-off" value={w.offlineMessage} onChange={(e) => set({ offlineMessage: e.target.value })} maxLength={300} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-3">
            <label className="flex items-center justify-between gap-3 text-sm">
              Ask for email after first message
              <Switch checked={w.askEmail === "after_first_message"} onCheckedChange={(v) => set({ askEmail: v ? "after_first_message" : "never" })} />
            </label>
            <label className="flex items-center justify-between gap-3 text-sm">
              Notify me about new visitors
              <Switch checked={w.notifyNewVisitors} onCheckedChange={(v) => set({ notifyNewVisitors: v })} />
            </label>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Unlike some tools, visitors can always send their first message without giving an email. Asking afterwards gets more conversations started.</p>
        <WhatsAppButtonSection w={w} set={set} wa={wa} />
        <PlacementSection w={w} set={set} device={device} setDevice={setDevice} />
        <Button type="submit" disabled={busy}>
          {busy && <Loader2 className="size-4 animate-spin" />} Save widget
        </Button>
      </form>
      <WidgetPreview w={w} device={device} setDevice={setDevice} whatsapp={Boolean(wa?.connected && w.whatsapp.show)} />
    </div>
  );
}

function WorkspaceTab() {
  const { me, refreshMe } = useApp();
  const [name, setName] = useState(me.workspace.name);
  const [url, setUrl] = useState(me.workspace.websiteUrl ?? "");
  const [busy, setBusy] = useState(false);
  const owner = me.role === "OWNER";
  async function save() {
    setBusy(true);
    try {
      await api("/api/settings/workspace", { method: "PATCH", body: { name, websiteUrl: url } });
      await refreshMe();
      toast.success("Workspace saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="max-w-xl space-y-4 rounded-2xl border bg-card p-5 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="ws-name">Business name</Label>
        <Input id="ws-name" value={name} onChange={(e) => setName(e.target.value)} disabled={!owner} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ws-url">Website</Label>
        <Input id="ws-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com" disabled={!owner} />
      </div>
      {owner ? (
        <Button type="submit" disabled={busy}>
          {busy && <Loader2 className="size-4 animate-spin" />} Save
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">Only the workspace owner can change these.</p>
      )}
    </form>
  );
}

interface Member {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: "OWNER" | "AGENT";
  avatarColor: string;
  online: boolean;
}

function TeamTab() {
  const { me } = useApp();
  const [data, setData] = useState<{ seats: number; members: Member[] } | null>(null);
  const [inviting, setInviting] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const load = () => api<{ seats: number; members: Member[] }>("/api/team").then(setData).catch((e) => toast.error(e.message));
  useEffect(() => {
    load();
  }, []);

  async function add() {
    setBusy(true);
    try {
      await api("/api/team", { body: form });
      toast.success(`${form.name} can now sign in with ${form.email}`);
      setForm({ name: "", email: "", password: "" });
      setInviting(false);
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't add");
    } finally {
      setBusy(false);
    }
  }
  async function remove(m: Member) {
    if (!confirm(`Remove ${m.name} from your team?`)) return;
    try {
      await api(`/api/team/${m.id}`, { method: "DELETE" });
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't remove");
    }
  }

  if (!data) return <Loader2 className="size-5 animate-spin text-muted-foreground" />;
  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {data.members.length} of {data.seats} seats used
        </p>
        {me.role === "OWNER" && (
          <Button onClick={() => setInviting(true)} disabled={data.members.length >= data.seats}>
            <UserPlus className="size-4" /> Add teammate
          </Button>
        )}
      </div>
      <ul className="divide-y rounded-2xl border bg-card">
        {data.members.map((m) => (
          <li key={m.id} className="flex items-center gap-3 p-4">
            <span className="relative flex size-9 items-center justify-center rounded-full text-xs font-semibold text-white" style={{ background: m.avatarColor }}>
              {m.name.slice(0, 2).toUpperCase()}
              <span className={cn("absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-card", m.online ? "bg-live" : "bg-slate-300")} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-ink">
                {m.name} {m.userId === me.user.id && <span className="text-muted-foreground">(you)</span>}
              </div>
              <div className="truncate text-xs text-muted-foreground">{m.email}</div>
            </div>
            <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">{m.role === "OWNER" ? "Owner" : "Agent"}</span>
            {me.role === "OWNER" && m.userId !== me.user.id && (
              <button onClick={() => remove(m)} className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" aria-label={`Remove ${m.name}`}>
                <Trash2 className="size-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <Dialog open={inviting} onOpenChange={setInviting}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a teammate</DialogTitle>
            <DialogDescription>They sign in on the web or the mobile app with this email and starting password.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="t-n">Name</Label>
              <Input id="t-n" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="t-e">Email</Label>
              <Input id="t-e" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="t-p">Starting password</Label>
              <Input id="t-p" type="text" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required autoComplete="off" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setInviting(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy && <Loader2 className="size-4 animate-spin" />} Add teammate
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MobileTab() {
  const { me } = useApp();
  return (
    <div id="mobile" className="grid max-w-4xl gap-6 rounded-2xl border bg-card p-6 md:grid-cols-[1fr_220px]">
      <div>
        <div className="flex size-11 items-center justify-center rounded-xl bg-accent text-primary">
          <Smartphone className="size-5" />
        </div>
        <h2 className="mt-4 text-lg font-semibold text-ink">Answer visitors from your phone</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The Amah Live app sends a push notification when someone visits your website or writes to you, shows the page they&apos;re on, and lets you reply in seconds.
        </p>
        <ol className="mt-5 space-y-2 text-sm text-ink">
          <li>1. Download the app on your Android phone.</li>
          <li>
            2. Sign in with <span className="font-medium">{me.user.email}</span>.
          </li>
          <li>3. Allow notifications when asked.</li>
        </ol>
        <Button className="mt-6" render={<a href="/download/amah-live.apk" />}>
          <Download className="size-4" /> Download for Android
        </Button>
        <p className="mt-2 text-xs text-muted-foreground">iPhone version coming soon.</p>
      </div>
      <div className="hidden items-center justify-center md:flex">
        <div className="h-[380px] w-[190px] rounded-[28px] border-[6px] border-ink bg-background p-3 shadow-xl">
          <div className="text-[10px] font-semibold text-ink">Inbox</div>
          {["Visitor #A3F2", "Maria G.", "WhatsApp +509…"].map((n, i) => (
            <div key={n} className="mt-2 rounded-lg border bg-card p-2">
              <div className="flex items-center gap-1 text-[9px] font-medium text-ink">
                {i === 0 && <span className="live-dot !size-1.5" />}
                {n}
              </div>
              <div className="text-[8px] text-muted-foreground">{["Is this still in stock?", "Thanks for the help!", "Do you deliver today?"][i]}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function PhotoCard() {
  const { me } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex max-w-md items-center gap-4 rounded-2xl border bg-card p-5 sm:p-6">
      <UserAvatar user={me.user} className="size-14 text-lg" />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-ink">Profile photo</div>
        <div className="text-xs text-muted-foreground">Shown to your team next to your replies.</div>
      </div>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        {me.user.avatarUrl ? "Change" : "Upload"}
      </Button>
      <ProfilePhotoDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

function WhatsAppButtonSection({ w, set, wa }: { w: WidgetSettings; set: (p: Partial<WidgetSettings>) => void; wa: { connected: boolean; label?: string } | null }) {
  return (
    <section className="space-y-3 rounded-xl border p-4" aria-labelledby="wa-btn-h">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id="wa-btn-h" className="flex items-center gap-2 text-sm font-semibold text-ink">
            <span className="flex size-6 items-center justify-center rounded-md bg-[#25D366] text-white">
              <Phone className="size-3.5" />
            </span>
            Chat on WhatsApp button
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Shows a WhatsApp card in the chat window and a WhatsApp icon in its header. Visitors tap it to message you on WhatsApp instead.
          </p>
        </div>
        <Switch checked={w.whatsapp.show} onCheckedChange={(v) => set({ whatsapp: { ...w.whatsapp, show: v } })} disabled={!wa?.connected} aria-label="Show the WhatsApp button" />
      </div>
      {!wa ? null : !wa.connected ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
          Connect WhatsApp first in{" "}
          <Link href="/app/channels#social" className="font-medium text-primary underline">
            Channels & install
          </Link>
          . The button appears automatically once it&apos;s connected.
        </p>
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor="wa-msg">First message, pre-filled for the visitor</Label>
          <Input
            id="wa-msg"
            value={w.whatsapp.message}
            onChange={(e) => set({ whatsapp: { ...w.whatsapp, message: e.target.value } })}
            placeholder="Hi! I have a question."
            maxLength={300}
            disabled={!w.whatsapp.show}
          />
          <p className="text-xs text-muted-foreground">Opens WhatsApp with {wa.label ?? "your number"}. Visitors can edit the message before sending.</p>
        </div>
      )}
    </section>
  );
}

function AccountTab() {
  const { me } = useApp();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [busy, setBusy] = useState(false);
  const mismatch = confirmPw.length > 0 && next !== confirmPw;

  async function submit() {
    if (next !== confirmPw) return;
    setBusy(true);
    try {
      await api("/api/auth/password", { body: { current, next } });
      toast.success("Password changed. Use the new one next time you sign in, on the web and in the app.");
      setCurrent("");
      setNext("");
      setConfirmPw("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't change password");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="max-w-md space-y-4 rounded-2xl border bg-card p-5 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div>
        <h2 className="text-base font-semibold text-ink">Change password</h2>
        <p className="mt-1 text-sm text-muted-foreground">Signed in as {me.user.email}</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pw-cur">Current password</Label>
        <Input id="pw-cur" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pw-new">New password</Label>
        <Input id="pw-new" type="password" autoComplete="new-password" minLength={10} value={next} onChange={(e) => setNext(e.target.value)} required />
        <p className="text-xs text-muted-foreground">At least 10 characters. A short phrase is easier to remember and harder to guess.</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pw-conf">Confirm new password</Label>
        <Input id="pw-conf" type="password" autoComplete="new-password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} required aria-invalid={mismatch} />
        {mismatch && <p className="text-xs text-destructive">The passwords don&apos;t match.</p>}
      </div>
      <Button type="submit" disabled={busy || mismatch || !current || next.length < 10}>
        {busy && <Loader2 className="size-4 animate-spin" />} Change password
      </Button>
    </form>
  );
}
