"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowRight, Brain, Check, Copy, KeyRound, Languages, Loader2, Lock, PhoneCall, PhoneForwarded, PhoneIncoming, PhoneOutgoing, Sparkles } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useApp } from "@/components/app/provider";
import { api, timeAgo } from "@/lib/client";
import { cn } from "@/lib/utils";
import { VOICE_LANGUAGES, VOICES, defaultGreeting, type VoiceSettings } from "@/lib/voice-settings";

interface CallRow {
  id: string;
  direction: string;
  fromNumber: string;
  toNumber: string;
  startedAt: string;
  durationSec: number;
  outcome: string | null;
  summary: string | null;
  status: string;
  conversationId: string | null;
  /** What Twilio Conversation Intelligence found (Agent Connect calls). */
  insights: { sentiment?: string | null; task?: { label: string } | null; invented?: { count: number } | null } | null;
}
interface VoiceRes {
  allowed: boolean;
  managedAllowed: boolean;
  managedAvailable: boolean;
  available: boolean;
  settings: VoiceSettings;
  usage: { usedMinutes: number; limitMinutes: number };
  whatsappConnected: boolean;
  calls: CallRow[];
}

const OUTCOME: Record<string, string> = {
  order: "Order",
  booking: "Booking",
  quote: "Quote",
  callback: "Callback",
  message: "Message",
  transferred: "Transferred",
  answered: "Answered",
  no_conversation: "Hung up",
  other: "Other",
};

const fmtDuration = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const fmtPhone = (n: string) => n.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "+1 ($1) $2-$3");

export function VoiceAgentSection() {
  const { me } = useApp();
  const [d, setD] = useState<VoiceRes | null>(null);
  const [s, setS] = useState<VoiceSettings | null>(null);
  const [busy, setBusy] = useState<"activate" | "save" | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);

  async function disconnect() {
    try {
      await api("/api/channels/voice", { method: "DELETE" });
      toast.success("Phone number disconnected");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't disconnect");
    }
  }
  const owner = me.role === "OWNER";

  const load = useCallback(() => {
    api<VoiceRes>("/api/channels/voice")
      .then((r) => {
        setD(r);
        setS(r.settings);
      })
      .catch((e) => toast.error(e.message));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function activate() {
    setBusy("activate");
    try {
      await api("/api/channels/voice/activate", { method: "POST" });
      toast.success("Your AI phone agent is live");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't activate");
    } finally {
      setBusy(null);
    }
  }

  async function save(next = s) {
    if (!next) return;
    setBusy("save");
    try {
      const r = await api<{ settings: VoiceSettings }>("/api/channels/voice", { method: "PUT", body: next });
      setS(r.settings);
      setD((p) => (p ? { ...p, settings: r.settings } : p));
      toast.success("Phone agent saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section id="voice" aria-labelledby="voice-h" className="rounded-2xl border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b p-5 sm:p-6">
        <div className="flex gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
            <PhoneCall className="size-5" />
          </span>
          <div>
            <h2 id="voice-h" className="flex items-center gap-2 text-base font-semibold text-ink">
              AI phone agent <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[11px] font-semibold text-violet-700">Amah Voice</span>
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Never miss a call. Your agent answers your phone number day and night in English, French, Spanish or Portuguese, takes orders and bookings, sends
              details on WhatsApp, and passes the call to you when needed. Every call lands in your inbox with a summary.
            </p>
          </div>
        </div>
        {d?.allowed && s?.number && (
          <label className="flex items-center gap-2 text-sm font-medium text-ink">
            {s.enabled ? "Answering calls" : "Paused"}
            <Switch
              checked={s.enabled}
              disabled={!owner || busy !== null}
              onCheckedChange={(v) => {
                const next = { ...s, enabled: v };
                setS(next);
                void save(next);
              }}
              aria-label="Answer calls with the AI agent"
            />
          </label>
        )}
      </div>

      {!d || !s ? (
        <div className="p-6">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : !d.allowed ? (
        <Upsell />
      ) : !d.available ? (
        <p className="p-6 text-sm text-muted-foreground">The phone agent is being set up on Amah Live. It will be available here shortly.</p>
      ) : !s.number ? (
        <div className="space-y-5 p-5 sm:p-6">
          <ul className="grid gap-2 text-sm text-ink/90 sm:grid-cols-3">
            {[
              "Natural voice that handles interruptions",
              "Takes orders, bookings and messages",
              "Transfers to your phone when needed",
              "WhatsApp recaps during the call",
              "\"Call me\" button in your website chat",
              `${d.usage.limitMinutes} AI call minutes every month`,
            ].map((t) => (
              <li key={t} className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" /> {t}
              </li>
            ))}
          </ul>
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="flex flex-col rounded-xl border-2 border-primary/40 bg-accent/30 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <KeyRound className="size-4 text-primary" /> Use my Twilio number
                <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-white">Recommended</span>
              </div>
              <p className="mt-1 flex-1 text-xs text-muted-foreground">
                Paste your Twilio Account SID and Auth Token, pick one of your numbers, and your AI agent answers it. Calls are billed by Twilio to your account.
              </p>
              <Button className="mt-3 self-start" onClick={() => setConnectOpen(true)} disabled={!owner}>
                <PhoneCall className="size-4" /> Connect Twilio
              </Button>
            </div>
            <div className="flex flex-col rounded-xl border p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Sparkles className="size-4 text-violet-600" /> Get a number from Amah Live
                {!d.managedAllowed && <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">Pro</span>}
              </div>
              <p className="mt-1 flex-1 text-xs text-muted-foreground">No Twilio account needed: we give you a number and handle everything. Included in the Pro plan.</p>
              {d.managedAllowed ? (
                <Button variant="outline" className="mt-3 self-start" onClick={activate} disabled={!owner || busy !== null || !d.managedAvailable}>
                  {busy === "activate" && <Loader2 className="size-4 animate-spin" />} Get my number
                </Button>
              ) : (
                <Button variant="outline" className="mt-3 self-start" render={<Link href="/app/billing" />}>
                  <Lock className="size-4" /> Upgrade to Pro
                </Button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 p-5 sm:p-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <NumberCard number={s.number} usage={d.usage} provider={s.provider} accountSid={s.accountSid} onChange={() => setConnectOpen(true)} onDisconnect={owner ? disconnect : undefined} />

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="v-name">Agent name</Label>
                <Input id="v-name" value={s.agentName} onChange={(e) => setS({ ...s, agentName: e.target.value })} maxLength={40} disabled={!owner} />
              </div>
              <div className="space-y-1.5">
                <Label>Voice</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(VOICES) as (keyof typeof VOICES)[]).map((v) => (
                    <button
                      key={v}
                      type="button"
                      disabled={!owner}
                      onClick={() => setS({ ...s, voice: v })}
                      className={cn("rounded-lg border px-3 py-2 text-left text-xs", s.voice === v ? "border-primary bg-accent text-ink" : "text-muted-foreground hover:bg-muted")}
                      aria-pressed={s.voice === v}
                    >
                      {VOICES[v].label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <fieldset className="space-y-2">
              <legend className="flex items-center gap-1.5 text-sm font-medium text-ink">
                <Languages className="size-4" /> Languages
              </legend>
              <div className="flex flex-wrap gap-2">
                {VOICE_LANGUAGES.map((l) => {
                  const on = s.languages.includes(l.code);
                  return (
                    <button
                      key={l.code}
                      type="button"
                      disabled={!owner || (on && s.languages.length === 1)}
                      onClick={() => setS({ ...s, languages: on ? s.languages.filter((x) => x !== l.code) : [...s.languages, l.code] })}
                      className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm", on ? "border-primary bg-accent text-ink" : "text-muted-foreground hover:bg-muted")}
                      aria-pressed={on}
                    >
                      {on && <Check className="size-3.5" />} {l.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                {s.languages.length > 1
                  ? "The agent detects the caller's language automatically and answers in it. It greets callers in the first language."
                  : "Add a second language and the agent will switch automatically to match each caller."}
              </p>
            </fieldset>

            <div className="space-y-1.5">
              <Label htmlFor="v-greet">Greeting</Label>
              <Input id="v-greet" value={s.greeting} onChange={(e) => setS({ ...s, greeting: e.target.value })} placeholder={defaultGreeting(s, me.workspace.name)} maxLength={300} disabled={!owner} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="v-transfer">Transfer calls to (your phone)</Label>
              <Input id="v-transfer" type="tel" value={s.transferTo} onChange={(e) => setS({ ...s, transferTo: e.target.value })} placeholder="+1 809 555 0100" disabled={!owner} />
              <p className="text-xs text-muted-foreground">When a caller asks for a person, the agent connects them here and tells you who&apos;s calling first. Leave empty to take messages instead.</p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="v-rules">Phone rules (optional)</Label>
              <Textarea
                id="v-rules"
                rows={3}
                value={s.instructions}
                onChange={(e) => setS({ ...s, instructions: e.target.value })}
                placeholder="e.g. We deliver in Santo Domingo only. Always ask for the delivery address. Bookings need 24 hours notice."
                maxLength={3000}
                disabled={!owner}
              />
              <p className="text-xs text-muted-foreground">The agent also uses everything you taught your AI agent (FAQ and website pages).</p>
            </div>

            <div className="space-y-3 rounded-xl border p-4">
              <label className="flex items-center justify-between gap-3 text-sm">
                <span>
                  Send recaps and links on WhatsApp during the call
                  {!d.whatsappConnected && <span className="block text-xs text-muted-foreground">Connect WhatsApp above to use this.</span>}
                </span>
                <Switch checked={s.whatsappFollowup && d.whatsappConnected} disabled={!owner || !d.whatsappConnected} onCheckedChange={(v) => setS({ ...s, whatsappFollowup: v })} />
              </label>
              <label className="flex items-center justify-between gap-3 text-sm">
                <span>
                  &ldquo;Call me&rdquo; button in your website chat
                  <span className="block text-xs text-muted-foreground">
                    Visitors enter their number and your agent calls them right away, knowing the page they&apos;re on. They confirm the number with a code first
                    (Twilio Verify), so nobody can make your agent call someone else.
                  </span>
                </span>
                <Switch checked={s.callMe} disabled={!owner} onCheckedChange={(v) => setS({ ...s, callMe: v })} />
              </label>
              <label className="flex items-center justify-between gap-3 text-sm">
                <span>
                  Let the agent create payment links
                  <span className="block text-xs text-muted-foreground">
                    Invoice + PayPal &ldquo;Pay now&rdquo;, shown on the caller&apos;s screen. Connect a payment account in{" "}
                    <a href="#payments" className="text-primary underline">
                      Payments
                    </a>
                    .
                  </span>
                </span>
                <Switch checked={s.paymentLinks} disabled={!owner} onCheckedChange={(v) => setS({ ...s, paymentLinks: v })} />
              </label>
              {s.paymentLinks && (
                <label className="flex items-center justify-between gap-3 text-sm">
                  Highest amount per payment link (USD)
                  <Input
                    type="number"
                    min={1}
                    value={s.maxPaymentAmount}
                    onChange={(e) => setS({ ...s, maxPaymentAmount: Math.max(1, Number(e.target.value) || 500) })}
                    className="w-28"
                    disabled={!owner}
                    aria-label="Highest amount per payment link"
                  />
                </label>
              )}
              <label className="flex items-center justify-between gap-3 text-sm">
                Longest call (minutes)
                <Input
                  type="number"
                  min={2}
                  max={20}
                  value={s.maxCallMinutes}
                  onChange={(e) => setS({ ...s, maxCallMinutes: Math.max(2, Math.min(20, Number(e.target.value) || 10)) })}
                  className="w-20"
                  disabled={!owner}
                  aria-label="Longest call in minutes"
                />
              </label>
            </div>

            {owner && (
              <Button type="submit" disabled={busy !== null}>
                {busy === "save" && <Loader2 className="size-4 animate-spin" />} Save phone agent
              </Button>
            )}
          </form>

          <div className="space-y-5">
            {s.number && <AgentConnectCard settings={s} owner={owner} onChange={(next) => { setS(next); setD({ ...d, settings: next }); }} />}
            <TestCall disabled={!s.enabled || !owner} />
            <RecentCalls calls={d.calls} />
          </div>
        </div>
      )}
      {connectOpen && <ConnectTwilioDialog current={s} onClose={() => setConnectOpen(false)} onDone={load} />}
    </section>
  );
}

interface AccountInfo {
  name: string;
  status: string;
  type: string;
  numbers: { number: string; name: string; taken: boolean }[];
}

/** Bring your own Twilio: keys → pick a number → connected. The token is encrypted on our server. */
function ConnectTwilioDialog({ current, onClose, onDone }: { current: VoiceSettings | null; onClose: () => void; onDone: () => void }) {
  const [sid, setSid] = useState(current?.provider === "own" ? (current.accountSid ?? "") : "");
  const [token, setToken] = useState("");
  const [info, setInfo] = useState<AccountInfo | null>(null);
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reuseToken = current?.provider === "own" && current.accountSid === sid.trim() && !token;

  async function check() {
    setBusy(true);
    setError(null);
    try {
      const r = await api<AccountInfo>("/api/channels/voice/twilio", { body: { accountSid: sid.trim(), ...(token.trim() ? { authToken: token.trim() } : {}) } });
      setInfo(r);
      setPick(r.numbers.find((n) => !n.taken)?.number ?? "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't check these keys");
    } finally {
      setBusy(false);
    }
  }

  async function connect() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/channels/voice/twilio", { method: "PUT", body: { accountSid: sid.trim(), number: pick, ...(token.trim() ? { authToken: token.trim() } : {}) } });
      toast.success(`${pick} now answers with your AI agent`);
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
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Connect your Twilio number</DialogTitle>
          <DialogDescription>Your AI agent will answer calls to your Twilio number. Twilio bills calls to your account; AI minutes come from your Amah Live plan.</DialogDescription>
        </DialogHeader>
        {!info ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void check();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="tw-sid">Account SID</Label>
              <Input id="tw-sid" value={sid} onChange={(e) => setSid(e.target.value)} placeholder="AC…" autoComplete="off" spellCheck={false} className="font-mono text-[13px]" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tw-token">Auth Token</Label>
              <Input
                id="tw-token"
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder={reuseToken ? "Saved — leave empty to keep it" : "32 characters"}
                autoComplete="off"
                className="font-mono text-[13px]"
                required={!reuseToken}
              />
              <p className="text-xs text-muted-foreground">
                Both are on your{" "}
                <a href="https://console.twilio.com" target="_blank" rel="noreferrer" className="text-primary underline">
                  Twilio console
                </a>{" "}
                home page. The token is encrypted and never shown again.
              </p>
            </div>
            <ol className="space-y-1 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
              <li>
                <b className="text-ink">Before you start:</b> use an upgraded (paid) Twilio account; AI voice isn&apos;t available on trial accounts.
              </li>
              <li>
                In Twilio, open Voice → Settings → General and accept the <b className="text-ink">Predictive and Generative AI/ML Features Addendum</b>.
              </li>
              <li>You need a Twilio phone number with voice. We point its calls to your AI agent automatically.</li>
            </ol>
            {error && (
              <p role="alert" className="rounded-lg bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy || !sid.trim()}>
                {busy && <Loader2 className="size-4 animate-spin" />} Check my account
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
              <Check className="size-4" /> Connected to “{info.name}”
            </div>
            {info.type === "Trial" && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                This is a Twilio trial account. Upgrade it in Twilio first: AI voice (Conversation Relay) only works on upgraded accounts.
              </p>
            )}
            {info.numbers.length === 0 ? (
              <p className="text-sm text-muted-foreground">This account has no phone number that can take calls. Buy one in Twilio (Phone Numbers → Buy a number), then check again.</p>
            ) : (
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-ink">Which number should your AI agent answer?</legend>
                {info.numbers.map((n) => (
                  <label key={n.number} className={cn("flex items-center gap-3 rounded-lg border px-3 py-2 text-sm", n.taken ? "opacity-50" : "cursor-pointer hover:bg-muted", pick === n.number && "border-primary bg-accent")}>
                    <input type="radio" name="tw-number" value={n.number} checked={pick === n.number} disabled={n.taken} onChange={() => setPick(n.number)} />
                    <span className="font-medium tabular-nums">{n.number}</span>
                    <span className="truncate text-xs text-muted-foreground">{n.taken ? "used by another workspace" : n.name}</span>
                  </label>
                ))}
                <p className="text-xs text-muted-foreground">We set this number&apos;s incoming calls to your Amah Live agent. Its SMS and WhatsApp settings aren&apos;t changed.</p>
              </fieldset>
            )}
            {error && (
              <p role="alert" className="rounded-lg bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setInfo(null)}>
                Back
              </Button>
              <Button onClick={connect} disabled={busy || !pick}>
                {busy && <Loader2 className="size-4 animate-spin" />} Connect {pick}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function NumberCard({
  number,
  usage,
  provider,
  accountSid,
  onChange,
  onDisconnect,
}: {
  number: string;
  usage: VoiceRes["usage"];
  provider: "own" | "amah";
  accountSid: string | null;
  onChange: () => void;
  onDisconnect?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const pct = Math.min(100, (usage.usedMinutes / Math.max(1, usage.limitMinutes)) * 100);
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-muted/50 p-4">
      <div>
        <div className="text-xs text-muted-foreground">Your business number</div>
        <div className="mt-0.5 flex items-center gap-2 text-xl font-semibold text-ink tabular-nums">
          {fmtPhone(number)}
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(number);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="rounded-md p-1 text-muted-foreground hover:bg-card hover:text-ink"
            aria-label="Copy number"
          >
            {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
          </button>
        </div>
        <div className="text-xs text-muted-foreground">
          {provider === "own" ? `Your Twilio account ${accountSid ? `…${accountSid.slice(-6)}` : ""}` : "Amah Live number"} · Put it on your website and social pages.
        </div>
        {onDisconnect && (
          <div className="mt-2 flex gap-3 text-xs">
            {provider === "own" && (
              <button type="button" className="font-medium text-primary hover:underline" onClick={onChange}>
                Change number
              </button>
            )}
            <button type="button" className="text-muted-foreground hover:text-destructive hover:underline" onClick={() => confirm("Disconnect this number? Calls to it won't be answered by your AI agent anymore.") && onDisconnect()}>
              Disconnect
            </button>
          </div>
        )}
      </div>
      <div className="w-48">
        <div className="flex justify-between text-xs">
          <span className="text-muted-foreground">Call minutes</span>
          <span className="font-medium text-ink tabular-nums">
            {usage.usedMinutes} / {usage.limitMinutes}
          </span>
        </div>
        <div className="mt-1.5 h-1.5 rounded-full bg-card">
          <div className={cn("h-full rounded-full", pct > 85 ? "bg-amber-500" : "bg-primary")} style={{ width: `${pct}%` }} />
        </div>
      </div>
    </div>
  );
}

/**
 * Twilio Agent Connect on or off. It acts at once (it sets things up in the owner's Twilio account),
 * so it isn't part of the "Save phone agent" form.
 */
function AgentConnectCard({ settings, owner, onChange }: { settings: VoiceSettings; owner: boolean; onChange: (s: VoiceSettings) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const on = settings.engine === "tac";
  async function turn(next: boolean) {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ settings: VoiceSettings }>("/api/channels/voice/agent-connect", { method: "POST", body: { on: next } });
      onChange(r.settings);
      toast.success(next ? "Your agent now remembers customers" : "Twilio Agent Connect is off");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't change this");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-3 rounded-xl border p-4">
      <label className="flex items-start justify-between gap-3">
        <span className="space-y-1">
          <span className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Brain className="size-4 text-primary" aria-hidden /> Remember every customer
          </span>
          <span className="block text-xs text-muted-foreground">
            Calls run through Twilio Agent Connect. Each call is kept in your Twilio Conversation Orchestrator, and your agent remembers each caller from their earlier calls and
            texts with Twilio Conversation Memory.
          </span>
        </span>
        <span className="flex items-center gap-2 pt-0.5">
          {busy && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Working" />}
          <Switch checked={on} disabled={!owner || busy} onCheckedChange={(v) => void turn(v)} aria-label="Remember every customer with Twilio Agent Connect" />
        </span>
      </label>
      {busy && !on && <p className="text-xs text-muted-foreground">Setting up memory in your Twilio account. This can take up to a minute.</p>}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {on && settings.agentConnect && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          <dt>Memory store</dt>
          <dd className="truncate font-mono">{settings.agentConnect.storeId}</dd>
          <dt>Conversations</dt>
          <dd className="truncate font-mono">{settings.agentConnect.configurationId}</dd>
        </dl>
      )}
    </div>
  );
}

function TestCall({ disabled }: { disabled: boolean }) {
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  async function call() {
    setBusy(true);
    try {
      await api("/api/channels/voice/test-call", { method: "POST", body: { phone } });
      toast.success("Calling you now — pick up to talk to your agent");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't call");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="space-y-2 rounded-xl border p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void call();
      }}
    >
      <div className="text-sm font-semibold text-ink">Try it: get a call from your agent</div>
      <div className="flex gap-2">
        <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Your phone, e.g. +1 809…" aria-label="Your phone number" disabled={disabled} />
        <Button type="submit" disabled={disabled || busy || phone.trim().length < 7}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <PhoneOutgoing className="size-4" />} Call me
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Uses your call minutes. Or just dial your number from any phone.</p>
    </form>
  );
}

const TASK: Record<string, string> = { RESOLVED: "Resolved", UNRESOLVED: "Not resolved", ESCALATED: "Handed to a person", AGENT_DECLINED: "Declined" };

/** What Twilio Conversation Intelligence found in a call, as small labels. */
function TwilioFindings({ i }: { i: NonNullable<CallRow["insights"]> }) {
  const chips = [
    i.task ? { text: TASK[i.task.label] ?? i.task.label, warn: i.task.label !== "RESOLVED" } : null,
    i.sentiment ? { text: `${i.sentiment[0].toUpperCase()}${i.sentiment.slice(1)}`, warn: i.sentiment === "negative" } : null,
    i.invented ? { text: i.invented.count ? `${i.invented.count} possible invented ${i.invented.count === 1 ? "fact" : "facts"}` : "No invented facts", warn: i.invented.count > 0 } : null,
  ].filter((x): x is { text: string; warn: boolean } => x !== null);
  if (!chips.length) return null;
  return (
    <span className="mt-1 flex flex-wrap items-center gap-1 text-[11px]" title="Found by Twilio Conversation Intelligence">
      {chips.map((c) => (
        <span key={c.text} className={cn("rounded px-1.5 py-0.5", c.warn ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800")}>
          {c.text}
        </span>
      ))}
      <span className="text-muted-foreground">· Twilio</span>
    </span>
  );
}

function RecentCalls({ calls }: { calls: CallRow[] }) {
  return (
    <div className="rounded-xl border">
      <div className="border-b px-4 py-3 text-sm font-semibold text-ink">Recent calls</div>
      {calls.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">No calls yet. Call your number to hear your agent.</p>
      ) : (
        <ul className="divide-y">
          {calls.map((c) => {
            const Icon = c.status === "transferred" ? PhoneForwarded : c.direction === "outbound" ? PhoneOutgoing : PhoneIncoming;
            return (
              <li key={c.id}>
                <Link href={c.conversationId ? `/app/inbox?c=${c.conversationId}` : "/app/inbox"} className="flex gap-3 px-4 py-3 hover:bg-muted/50">
                  <Icon className="mt-0.5 size-4 shrink-0 text-violet-600" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate font-medium text-ink">{fmtPhone(c.direction === "outbound" ? c.toNumber : c.fromNumber)}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(c.startedAt)}</span>
                    </span>
                    <span className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                      {c.outcome && <span className="rounded bg-violet-50 px-1.5 py-0.5 font-medium text-violet-700">{OUTCOME[c.outcome] ?? c.outcome}</span>}
                      {fmtDuration(c.durationSec)}
                    </span>
                    {c.insights && <TwilioFindings i={c.insights} />}
                    {c.summary && <span className="mt-1 line-clamp-2 block text-xs text-ink/80">{c.summary}</span>}
                  </span>
                  <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Upsell() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
      <p className="max-w-xl text-sm text-muted-foreground">
        Give your business a phone line answered by AI, in several languages, with transfers to your phone and WhatsApp recaps.
      </p>
      <Button variant="outline" render={<Link href="/app/billing" />}>
        <Lock className="size-4" /> Available on Pro
      </Button>
    </div>
  );
}
