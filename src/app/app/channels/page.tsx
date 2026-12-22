"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, CheckCircle2, Copy, ExternalLink, Loader2, Lock, MessageCircle, Music2, Phone, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/app/bits";
import { VoiceAgentSection } from "@/components/app/voice-agent";
import { PaymentsSection } from "@/components/app/payments-section";
import { useApp } from "@/components/app/provider";
import { api, timeAgo } from "@/lib/client";
import { cn } from "@/lib/utils";

type Kind = "whatsapp" | "messenger" | "tiktok";
interface ChannelsRes {
  allowed: string[];
  webhooks: { meta: string; tiktok: string; verifyToken: string };
  whatsapp: { connected: boolean; label?: string; provider?: "twilio" | "meta"; sandbox?: boolean };
  whatsappEasy: { available: boolean; sandbox: string | null };
  messenger: { connected: boolean; label?: string };
  tiktok: { connected: boolean; label?: string };
}

/** Channels sellers can connect today. Messenger and TikTok are built, but not offered yet. */
const OFFERED: Kind[] = ["whatsapp"];

const META: Record<Kind, { name: string; icon: React.ElementType; color: string; blurb: string; plan: string; fields: { key: string; label: string; placeholder: string; secret?: boolean }[]; steps: React.ReactNode[] }> = {
  whatsapp: {
    name: "WhatsApp",
    icon: Phone,
    color: "bg-emerald-500",
    blurb: "Answer WhatsApp Business messages from the same inbox.",
    plan: "WHATSAPP",
    fields: [
      { key: "phoneNumberId", label: "Phone number ID", placeholder: "1234567890123456" },
      { key: "accessToken", label: "Permanent access token", placeholder: "EAAG…", secret: true },
      { key: "appSecret", label: "App secret", placeholder: "32 characters", secret: true },
    ],
    steps: [
      <>In <a className="text-primary underline" href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer">Meta for Developers</a>, create a Business app and add the <b>WhatsApp</b> product.</>,
      <>Under WhatsApp → API Setup, add your business number and copy its <b>Phone number ID</b>.</>,
      <>In Business Settings → System users, generate a <b>permanent token</b> with <code>whatsapp_business_messaging</code> permission.</>,
      <>In WhatsApp → Configuration, set the webhook below and subscribe to <b>messages</b>.</>,
    ],
  },
  messenger: {
    name: "Messenger",
    icon: MessageCircle,
    color: "bg-blue-600",
    blurb: "Reply to your Facebook Page's messages without leaving Amah Live.",
    plan: "MESSENGER",
    fields: [
      { key: "pageId", label: "Facebook Page ID", placeholder: "102345678901234" },
      { key: "pageAccessToken", label: "Page access token", placeholder: "EAAG…", secret: true },
      { key: "appSecret", label: "App secret", placeholder: "32 characters", secret: true },
    ],
    steps: [
      <>In <a className="text-primary underline" href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer">Meta for Developers</a>, add the <b>Messenger</b> product to your app.</>,
      <>Connect your Page and generate a <b>Page access token</b> (needs <code>pages_messaging</code>).</>,
      <>Set the webhook below and subscribe to <b>messages</b>. We subscribe your Page automatically when you connect.</>,
    ],
  },
  tiktok: {
    name: "TikTok",
    icon: Music2,
    color: "bg-zinc-900",
    blurb: "Handle direct messages sent to your TikTok Business account.",
    plan: "TIKTOK",
    fields: [
      { key: "businessId", label: "TikTok Business ID", placeholder: "7123456789012345678" },
      { key: "accessToken", label: "Access token", placeholder: "act.…", secret: true },
      { key: "clientSecret", label: "App client secret", placeholder: "From TikTok for Developers", secret: true },
    ],
    steps: [
      <>Apply for the <b>Business Messaging API</b> in <a className="text-primary underline" href="https://business-api.tiktok.com/portal" target="_blank" rel="noreferrer">TikTok API for Business</a> (availability depends on your region).</>,
      <>Authorize your TikTok Business account and copy the <b>Business ID</b> and <b>access token</b>.</>,
      <>Set the webhook URL below for direct-message events.</>,
    ],
  },
};

function CopyBox({ value, label, multiline }: { value: string; label: string; multiline?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative">
      <pre className={cn("overflow-x-auto rounded-xl bg-ink p-4 pr-14 font-mono text-[12.5px] leading-relaxed text-emerald-100", !multiline && "py-2.5 whitespace-nowrap")} aria-label={label}>
        {value}
      </pre>
      <button
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          toast.success("Copied");
          setTimeout(() => setCopied(false), 1500);
        }}
        className="absolute top-2 right-2 flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs text-white hover:bg-white/20"
        aria-label={`Copy ${label}`}
      >
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      </button>
    </div>
  );
}

export default function ChannelsPage() {
  const { me } = useApp();
  const [ch, setCh] = useState<ChannelsRes | null>(null);
  const [connecting, setConnecting] = useState<Kind | null>(null);
  const [origin, setOrigin] = useState("");
  const load = () => api<ChannelsRes>("/api/channels").then(setCh).catch((e) => toast.error(e.message));
  useEffect(() => {
    setOrigin(me.appUrl || location.origin);
    load();
  }, [me.appUrl]);

  const snippet = `<script src="${origin}/widget.js" data-key="${me.workspace.publicKey}" async></script>`;

  async function disconnect(k: Kind) {
    try {
      await api(`/api/channels/${k}`, { method: "DELETE" });
      toast.success(`${META[k].name} disconnected`);
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't disconnect");
    }
  }

  return (
    <div>
      <PageHeader title="Channels & install" description="Put the chat on your website and bring every conversation into one inbox." />
      <div className="space-y-8 p-4 lg:p-8">
        <section className="rounded-2xl border bg-card p-5 sm:p-6" aria-labelledby="install">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="install" className="text-base font-semibold text-ink">
                Website chat widget
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Paste this line just before <code className="rounded bg-muted px-1">&lt;/body&gt;</code> on every page of your site.
              </p>
            </div>
            {me.workspace.installedAt ? (
              <span className="flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
                <CheckCircle2 className="size-3.5" /> Installed · first visitor {timeAgo(me.workspace.installedAt)}
              </span>
            ) : (
              <span className="flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
                <span className="size-1.5 rounded-full bg-amber-500" /> Waiting for the first visitor
              </span>
            )}
          </div>
          <div className="mt-4">{origin && <CopyBox value={snippet} label="Install code" multiline />}</div>
          <div className="mt-5 grid gap-3 text-sm md:grid-cols-3">
            <Tip title="WordPress">Appearance → Theme File Editor → footer.php, or use a “header & footer scripts” plugin.</Tip>
            <Tip title="Shopify">Online Store → Themes → Edit code → theme.liquid, paste before &lt;/body&gt;.</Tip>
            <Tip title="Wix / Squarespace / Webflow">Settings → Custom code → add to the footer of all pages.</Tip>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Single-page app? Page changes are tracked automatically. You can also call <code className="rounded bg-muted px-1">AmahLive.open()</code> or{" "}
            <code className="rounded bg-muted px-1">AmahLive.identify(&#123; name, email &#125;)</code> from your code.
          </p>
        </section>

        <section id="social" aria-labelledby="social-h">
          <h2 id="social-h" className="text-base font-semibold text-ink">
            Messaging apps
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Messages from these apps land in your inbox, and the AI agent can answer them too.</p>
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            {OFFERED.map((k) => {
              const m = META[k];
              const state = ch?.[k];
              const allowed = ch?.allowed.includes(m.plan);
              return (
                <div key={k} className="flex flex-col rounded-2xl border bg-card p-5">
                  <div className="flex items-center gap-3">
                    <span className={cn("flex size-10 items-center justify-center rounded-xl text-white", m.color)}>
                      <m.icon className="size-5" />
                    </span>
                    <div>
                      <div className="font-semibold text-ink">{m.name}</div>
                      {state?.connected ? (
                        <div className="flex items-center gap-1 text-xs text-emerald-700">
                          <span className="size-1.5 rounded-full bg-live" /> Connected · {state.label}
                        </div>
                      ) : k === "whatsapp" && ch?.whatsappEasy.available ? (
                        <div className="text-xs text-muted-foreground">Not connected · no Meta setup needed</div>
                      ) : (
                        <div className="text-xs text-muted-foreground">Not connected</div>
                      )}
                    </div>
                  </div>
                  <p className="mt-3 flex-1 text-sm text-muted-foreground">{m.blurb}</p>
                  <div className="mt-4">
                    {!ch ? (
                      <Loader2 className="size-4 animate-spin text-muted-foreground" />
                    ) : !allowed ? (
                      <Button variant="outline" className="w-full" render={<Link href="/app/billing" />}>
                        <Lock className="size-4" /> Available on {k === "messenger" ? "Starter" : "Growth"}
                      </Button>
                    ) : state?.connected ? (
                      <Button variant="outline" className="w-full" onClick={() => disconnect(k)} disabled={me.role !== "OWNER"}>
                        <Unplug className="size-4" /> Disconnect
                      </Button>
                    ) : (
                      <Button className="w-full" onClick={() => setConnecting(k)} disabled={me.role !== "OWNER"}>
                        Connect {m.name}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <VoiceAgentSection />

        <PaymentsSection />
      </div>

      {ch && connecting === "whatsapp" && ch.whatsappEasy.available ? (
        <WhatsAppEasyDialog sandbox={ch.whatsappEasy.sandbox} onClose={() => setConnecting(null)} onDone={load} onAdvanced={() => setConnecting("meta-whatsapp" as Kind)} />
      ) : (
        ch && <ConnectDialog kind={connecting === ("meta-whatsapp" as Kind) ? "whatsapp" : connecting} webhooks={ch.webhooks} onClose={() => setConnecting(null)} onDone={load} />
      )}
    </div>
  );
}

function Tip({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-background p-3.5">
      <div className="font-medium text-ink">{title}</div>
      <div className="mt-1 text-[13px] text-muted-foreground">{children}</div>
    </div>
  );
}

function ConnectDialog({ kind, webhooks, onClose, onDone }: { kind: Kind | null; webhooks: ChannelsRes["webhooks"]; onClose: () => void; onDone: () => void }) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setVals({});
  }, [kind]);
  if (!kind) return null;
  const m = META[kind];

  async function submit() {
    setBusy(true);
    try {
      const r = await api<{ label: string }>(`/api/channels/${kind}`, { method: "PUT", body: vals });
      toast.success(`${m.name} connected: ${r.label}`);
      onDone();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't connect");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Connect {m.name}</DialogTitle>
          <DialogDescription>We check the credentials with {kind === "tiktok" ? "TikTok" : "Meta"} before saving. Tokens are stored on our server and never shown again.</DialogDescription>
        </DialogHeader>
        <ol className="space-y-2 text-sm text-ink/90">
          {m.steps.map((s, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-accent-foreground">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
        <div className="space-y-2 rounded-xl bg-muted/60 p-3 text-xs">
          <div className="font-medium text-ink">Webhook settings</div>
          <CopyBox value={kind === "tiktok" ? webhooks.tiktok : webhooks.meta} label="Callback URL" />
          {kind !== "tiktok" && <CopyBox value={webhooks.verifyToken} label="Verify token" />}
        </div>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {m.fields.map((f) => (
            <div key={f.key} className="space-y-1.5">
              <Label htmlFor={f.key}>{f.label}</Label>
              <Input id={f.key} type={f.secret ? "password" : "text"} autoComplete="off" value={vals[f.key] ?? ""} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} placeholder={f.placeholder} required />
            </div>
          ))}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <ExternalLink className="size-4" />} Verify & connect
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function WhatsAppEasyDialog({ sandbox, onClose, onDone, onAdvanced }: { sandbox: string | null; onClose: () => void; onDone: () => void; onAdvanced: () => void }) {
  const [number, setNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(n = number) {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ label: string }>("/api/channels/whatsapp/twilio", { method: "PUT", body: { number: n } });
      toast.success(`WhatsApp connected: ${r.label}`);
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
          <DialogTitle>Connect WhatsApp</DialogTitle>
          <DialogDescription>
            Amah Live connects your WhatsApp Business number for you. No Meta developer account, app or tokens needed.
          </DialogDescription>
        </DialogHeader>
        <ol className="space-y-2 text-sm text-ink/90">
          {[
            <>Your WhatsApp Business number is activated on Amah Live (our team does this with you once).</>,
            <>Enter that number below. We check it&apos;s ready and link it to this workspace.</>,
            <>Customers&apos; WhatsApp messages land in your inbox, and the AI agent can answer them.</>,
          ].map((s, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-accent-foreground">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Label htmlFor="wa-number">Your WhatsApp Business number</Label>
          <Input id="wa-number" type="tel" inputMode="tel" autoComplete="tel" placeholder="+509 3712 3456" value={number} onChange={(e) => setNumber(e.target.value)} required aria-invalid={Boolean(error)} />
          <p className="text-xs text-muted-foreground">Include the country code.</p>
          {error && (
            <p role="alert" className="rounded-lg bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
          {sandbox && (
            <div className="rounded-xl border border-dashed p-3 text-xs text-muted-foreground">
              <span className="font-medium text-ink">Just testing?</span> Use the shared test number{" "}
              <button type="button" className="font-medium text-primary underline" onClick={() => void submit(sandbox)} disabled={busy}>
                {sandbox}
              </button>
              . Only one workspace can use it at a time, and testers first send the sandbox&apos;s join code to it on WhatsApp.
            </div>
          )}
          <DialogFooter className="items-center sm:justify-between">
            <button type="button" className="text-xs text-muted-foreground underline hover:text-ink" onClick={onAdvanced}>
              Advanced: use my own Meta app
            </button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy || !number.trim()}>
                {busy && <Loader2 className="size-4 animate-spin" />} Connect
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
