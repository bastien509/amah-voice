"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  PlugZap,
  Trash2,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminHeader } from "@/components/admin/shell";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";

interface Setting {
  key: string;
  group: string;
  label: string;
  hint: string;
  secret: boolean;
  source: "admin" | "server" | "missing";
  isSet: boolean;
  preview: string | null;
}

const GROUPS: { name: string; test?: "ai" | "paypal" | "twilio"; intro: string }[] = [
  {
    name: "AI",
    test: "ai",
    intro:
      "Powers the AI agent, Copilot and Unanswered questions for every customer.",
  },
  {
    name: "PayPal",
    test: "paypal",
    intro:
      "Customer subscriptions. Create the 3 billing plans in PayPal, then paste their IDs here.",
  },
  {
    name: "WhatsApp",
    test: "twilio",
    intro: "Amah Live's Twilio account. Customers connect WhatsApp through it in one step, with no Meta app or tokens.",
  },
  {
    name: "Push",
    intro: "Firebase Cloud Messaging for the mobile app's notifications.",
  },
  {
    name: "Channels",
    intro:
      "Only needed if you run one shared Meta or TikTok app for all customers.",
  },
];

export default function AdminSettings() {
  const [settings, setSettings] = useState<Setting[] | null>(null);
  useEffect(() => {
    api<{ settings: Setting[] }>("/api/admin/settings")
      .then((r) => setSettings(r.settings))
      .catch((e) => toast.error(e.message));
  }, []);

  if (!settings)
    return (
      <div className="flex justify-center py-24 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );

  return (
    <div>
      <AdminHeader
        title="Keys & settings"
        description="Values saved here are encrypted in the database, override the server's .env file and apply immediately, with no restart. Saved secrets are never shown again; only their last 4 characters."
      />
      <div className="space-y-6 p-4 lg:p-8">
        {GROUPS.map((g) => (
          <Group
            key={g.name}
            group={g}
            settings={settings.filter((s) => s.group === g.name)}
            onChange={setSettings}
          />
        ))}
      </div>
    </div>
  );
}

function Group({
  group,
  settings,
  onChange,
}: {
  group: (typeof GROUPS)[number];
  settings: Setting[];
  onChange: (s: Setting[]) => void;
}) {
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(
    null,
  );
  const [creating, setCreating] = useState(false);
  const plansMissing =
    group.name === "PayPal" &&
    settings.some((s) => s.key.startsWith("PAYPAL_PLAN_") && !s.isSet);
  const webhookMissing =
    group.name === "PayPal" &&
    settings.some((s) => s.key === "PAYPAL_WEBHOOK_ID" && !s.isSet);

  async function createWebhook() {
    setCreating(true);
    try {
      const r = await api<{ id: string; settings: Setting[] }>(
        "/api/admin/paypal/webhook",
        { method: "POST" },
      );
      onChange(r.settings);
      toast.success("PayPal webhook connected");
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Couldn't create the webhook",
      );
    } finally {
      setCreating(false);
    }
  }

  async function createPlans() {
    setCreating(true);
    try {
      const r = await api<{
        created: { plan: string; id: string }[];
        settings: Setting[];
      }>("/api/admin/paypal/plans", { method: "POST" });
      onChange(r.settings);
      toast.success(
        `Created ${r.created.length} plan${r.created.length === 1 ? "" : "s"} in PayPal`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't create the plans");
    } finally {
      setCreating(false);
    }
  }

  async function test() {
    if (!group.test) return;
    setTesting(true);
    setResult(null);
    try {
      setResult(
        await api<{ ok: boolean; message: string }>(
          "/api/admin/settings/test",
          { body: { service: group.test } },
        ),
      );
    } catch (e) {
      setResult({
        ok: false,
        message: e instanceof Error ? e.message : "Test failed",
      });
    } finally {
      setTesting(false);
    }
  }

  return (
    <section
      className="rounded-2xl border bg-card"
      aria-labelledby={`g-${group.name}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b p-5">
        <div>
          <h2
            id={`g-${group.name}`}
            className="text-base font-semibold text-ink"
          >
            {group.name}
          </h2>
          <p className="text-sm text-muted-foreground">{group.intro}</p>
        </div>
        {group.test && (
          <div className="flex flex-col items-end gap-1.5">
            <div className="flex gap-2">
              {webhookMissing && (
                <Button
                  size="sm"
                  onClick={createWebhook}
                  disabled={creating}
                  title="Registers https://live.amah.ai/api/webhooks/paypal in your PayPal app and saves its ID"
                >
                  {creating && <Loader2 className="size-3.5 animate-spin" />}{" "}
                  Create webhook
                </Button>
              )}
              {plansMissing && (
                <Button
                  size="sm"
                  onClick={createPlans}
                  disabled={creating}
                  title="Creates the Starter, Growth and Pro monthly plans in your PayPal account and saves their IDs"
                >
                  {creating && <Loader2 className="size-3.5 animate-spin" />}{" "}
                  Create plans in PayPal
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={test}
                disabled={testing}
              >
                {testing ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <PlugZap className="size-3.5" />
                )}{" "}
                Test connection
              </Button>
            </div>
            {result && (
              <span
                className={cn(
                  "flex items-center gap-1 text-xs",
                  result.ok ? "text-emerald-700" : "text-destructive",
                )}
              >
                {result.ok ? (
                  <CheckCircle2 className="size-3.5" />
                ) : (
                  <XCircle className="size-3.5" />
                )}{" "}
                {result.message}
              </span>
            )}
          </div>
        )}
      </div>
      <ul className="divide-y">
        {settings.map((s) => (
          <SettingRow key={s.key} s={s} onChange={onChange} />
        ))}
      </ul>
    </section>
  );
}

function SettingRow({
  s,
  onChange,
}: {
  s: Setting;
  onChange: (s: Setting[]) => void;
}) {
  const [value, setValue] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save(v: string) {
    setBusy(true);
    try {
      const r = await api<{ settings: Setting[] }>("/api/admin/settings", {
        method: "PUT",
        body: { key: s.key, value: v },
      });
      onChange(r.settings);
      setValue("");
      toast.success(
        v ? `${s.label} saved` : `${s.label} removed from the panel`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setBusy(false);
    }
  }

  const badge =
    s.source === "admin"
      ? { text: "Set here", cls: "bg-accent text-accent-foreground" }
      : s.source === "server"
        ? { text: "Set on server", cls: "bg-muted text-muted-foreground" }
        : { text: "Not set", cls: "bg-amber-50 text-amber-800" };

  return (
    <li className="grid gap-3 p-5 lg:grid-cols-[minmax(0,260px)_minmax(0,1fr)] lg:items-center">
      <div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-ink">{s.label}</span>
          <span
            className={cn(
              "rounded px-1.5 py-0.5 text-[11px] font-medium",
              badge.cls,
            )}
          >
            {badge.text}
          </span>
        </div>
        <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
          {s.key}
        </div>
        {s.hint && (
          <div className="mt-0.5 text-xs text-muted-foreground">{s.hint}</div>
        )}
      </div>
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) save(value);
        }}
      >
        <div className="relative flex-1">
          <Input
            type={s.secret && !show ? "password" : "text"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={s.preview ? `Current: ${s.preview}` : "Paste value"}
            autoComplete="off"
            spellCheck={false}
            className="pr-9 font-mono text-[13px]"
            aria-label={s.label}
          />
          {s.secret && (
            <button
              type="button"
              onClick={() => setShow(!show)}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-ink"
              aria-label={show ? "Hide" : "Show"}
            >
              {show ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy || !value.trim()}>
            {busy && <Loader2 className="size-4 animate-spin" />} Save
          </Button>
          {s.source === "admin" && (
            <Button
              type="button"
              variant="outline"
              onClick={() => save("")}
              disabled={busy}
              title="Remove the panel's value (the server .env value applies again)"
            >
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
      </form>
    </li>
  );
}
