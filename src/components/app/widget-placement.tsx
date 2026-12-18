"use client";

import { useState } from "react";
import { Monitor, Plus, Smartphone, X, Phone, ChevronRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { BUTTON_PX, type ButtonSize, type DevicePlacement, type PageRules, type WidgetSettings } from "@/lib/widget-settings";

export type Device = "desktop" | "mobile";

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg bg-muted p-0.5">
      {options.map((o) => (
        <button
          type="button"
          role="radio"
          aria-checked={value === o.value}
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn("rounded-md px-3 py-1.5 text-sm text-muted-foreground transition", value === o.value && "bg-card font-medium text-ink shadow-sm")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 sm:grid-cols-[170px_1fr] sm:items-center">
      <div>
        <div className="text-sm font-medium text-ink">{label}</div>
        {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
      </div>
      <div>{children}</div>
    </div>
  );
}

function Distance({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-3">
      <label htmlFor={id} className="w-16 shrink-0 text-xs text-muted-foreground">
        {label}
      </label>
      <input id={id} type="range" min={0} max={200} step={2} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-1.5 flex-1 cursor-pointer accent-[var(--primary)]" />
      <Input type="number" min={0} max={400} value={value} onChange={(e) => onChange(Math.max(0, Math.min(400, Number(e.target.value) || 0)))} className="h-8 w-20" aria-label={`${label} in pixels`} />
      <span className="text-xs text-muted-foreground">px</span>
    </div>
  );
}

export function PlacementSection({ w, set, device, setDevice }: { w: WidgetSettings; set: (p: Partial<WidgetSettings>) => void; device: Device; setDevice: (d: Device) => void }) {
  const p = w[device];
  const update = (patch: Partial<DevicePlacement>) => set({ [device]: { ...p, ...patch } } as Partial<WidgetSettings>);
  const [draft, setDraft] = useState("");
  const pages = w.pages;
  const setPages = (patch: Partial<PageRules>) => set({ pages: { ...pages, ...patch } });

  function addPattern() {
    let v = draft.trim();
    if (!v) return;
    if (/^https?:\/\//i.test(v)) {
      try {
        const u = new URL(v);
        v = u.pathname + u.search;
      } catch {}
    }
    if (!v.startsWith("/") && !v.startsWith("*")) v = `/${v}`;
    if (!pages.patterns.includes(v)) setPages({ patterns: [...pages.patterns, v] });
    setDraft("");
  }

  return (
    <section className="space-y-5 border-t pt-6" aria-labelledby="vis-h">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="vis-h" className="text-base font-semibold text-ink">
            Visibility and position
          </h2>
          <p className="text-sm text-muted-foreground">Choose where the chat button sits and how big it is, separately for computers and phones.</p>
        </div>
        <Segmented
          label="Device"
          value={device}
          onChange={setDevice}
          options={[
            { value: "desktop", label: "Desktop" },
            { value: "mobile", label: "Mobile" },
          ]}
        />
      </div>

      <div className="space-y-4 border-t pt-5">
        <Row label="Show the chat" hint={device === "desktop" ? "On computers and tablets" : "On phones (screens up to 768px)"}>
          <Switch checked={p.display} onCheckedChange={(v) => update({ display: v })} aria-label={`Show the chat on ${device}`} />
        </Row>

        <div className={cn("space-y-4", !p.display && "pointer-events-none opacity-40")} aria-disabled={!p.display}>
          {device === "desktop" && (
            <Row label="Button type" hint="A side tab stays out of the way of page content">
              <Segmented
                label="Button type"
                value={p.buttonType}
                onChange={(v) => update({ buttonType: v })}
                options={[
                  { value: "corner", label: "Corner bubble" },
                  { value: "sidebar", label: "Side tab" },
                ]}
              />
            </Row>
          )}
          <Row label="Position">
            <Segmented
              label="Position"
              value={p.position}
              onChange={(v) => update({ position: v })}
              options={[
                { value: "left", label: "Left" },
                { value: "right", label: "Right" },
              ]}
            />
          </Row>
          {p.buttonType === "corner" || device === "mobile" ? (
            <>
              <Row label="Button size">
                <Segmented<ButtonSize>
                  label="Button size"
                  value={p.size}
                  onChange={(v) => update({ size: v })}
                  options={[
                    { value: "small", label: "Small" },
                    { value: "medium", label: "Medium" },
                    { value: "large", label: "Large" },
                  ]}
                />
              </Row>
              <Row label="Distance" hint="Move the button away from other buttons on your site">
                <div className="space-y-2">
                  <Distance id={`${device}-x`} label={p.position === "left" ? "From left" : "From right"} value={p.offsetX} onChange={(v) => update({ offsetX: v })} />
                  <Distance id={`${device}-y`} label="From bottom" value={p.offsetY} onChange={(v) => update({ offsetY: v })} />
                </div>
              </Row>
            </>
          ) : null}
        </div>
      </div>

      <div className="space-y-3 border-t pt-5">
        <Row label="Pages" hint="Applies to desktop and mobile">
          <Select value={pages.mode} onValueChange={(v) => setPages({ mode: v as PageRules["mode"] })}>
            <SelectTrigger className="w-full sm:w-80">
              <SelectValue>{{ all: "Show on every page", hide: "Hide on these pages", only: "Show only on these pages" }[pages.mode]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Show on every page</SelectItem>
              <SelectItem value="hide">Hide on these pages</SelectItem>
              <SelectItem value="only">Show only on these pages</SelectItem>
            </SelectContent>
          </Select>
        </Row>
        {pages.mode !== "all" && (
          <div className="space-y-3 sm:pl-[186px]">
            <div className="flex gap-2">
              <Input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addPattern();
                  }
                }}
                placeholder="/pricing   or   /blog/*   or   *checkout*"
                aria-label="Page address"
              />
              <button type="button" onClick={addPattern} className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-3 text-sm hover:bg-muted">
                <Plus className="size-4" /> Add
              </button>
            </div>
            {pages.patterns.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {pages.patterns.map((pt) => (
                  <li key={pt} className="inline-flex items-center gap-1 rounded-md bg-accent py-1 pr-1 pl-2.5 font-mono text-xs text-accent-foreground">
                    {pt}
                    <button type="button" onClick={() => setPages({ patterns: pages.patterns.filter((x) => x !== pt) })} className="rounded p-0.5 hover:bg-primary/10" aria-label={`Remove ${pt}`}>
                      <X className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-amber-700">
                {pages.mode === "only" ? "Add at least one page, otherwise the chat won't show anywhere." : "Add the pages where the chat should be hidden."}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              Use <code className="rounded bg-muted px-1">/</code> for the home page and <code className="rounded bg-muted px-1">*</code> as a wildcard: <code className="rounded bg-muted px-1">/blog/*</code> matches every blog post. You can paste a full link.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

const ChatIcon = ({ px }: { px: number }) => (
  <svg viewBox="0 0 24 24" width={px} height={px} aria-hidden>
    <path d="M4 5.5A2.5 2.5 0 016.5 3h11A2.5 2.5 0 0120 5.5v8a2.5 2.5 0 01-2.5 2.5H10l-4.2 3.6c-.5.4-1.3.1-1.3-.6V16A2.5 2.5 0 014 13.5v-8z" fill="currentColor" />
  </svg>
);

/** Scaled-down page with the button placed exactly as configured, plus the open chat window. */
export function WidgetPreview({ w, device, setDevice, whatsapp = false }: { w: WidgetSettings; device: Device; setDevice: (d: Device) => void; whatsapp?: boolean }) {
  const p = w[device];
  const mobile = device === "mobile";
  const scale = mobile ? 0.62 : 0.42;
  const btn = BUTTON_PX[p.size] * scale;
  const sidebar = !mobile && p.buttonType === "sidebar";
  const side = p.position === "left" ? "left" : "right";
  const pageHidden = w.pages.mode === "only" && w.pages.patterns.length === 0;

  return (
    <div className="space-y-4 xl:sticky xl:top-6" aria-label="Widget preview">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-ink">Preview</span>
        <div className="inline-flex rounded-lg bg-muted p-0.5">
          {(["desktop", "mobile"] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDevice(d)}
              className={cn("flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs text-muted-foreground", device === d && "bg-card font-medium text-ink shadow-sm")}
            >
              {d === "desktop" ? <Monitor className="size-3.5" /> : <Smartphone className="size-3.5" />} {d === "desktop" ? "Desktop" : "Mobile"}
            </button>
          ))}
        </div>
      </div>

      {/* Device frame with placed button */}
      <div
        className={cn(
          "relative mx-auto overflow-hidden border-[5px] border-ink bg-[repeating-linear-gradient(0deg,var(--muted)_0,var(--muted)_8px,transparent_8px,transparent_22px)]",
          mobile ? "h-[380px] w-[200px] rounded-[26px]" : "h-[240px] w-full rounded-xl",
        )}
      >
        <div className="h-5 border-b bg-card/90" />
        {!p.display || pageHidden ? (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-xs text-muted-foreground">
            {p.display ? "Hidden: no page added to the “Show only on” list" : `Chat hidden on ${device}`}
          </div>
        ) : sidebar ? (
          <span
            className="absolute top-1/2 flex items-center px-1.5 py-2.5 text-[9px] font-semibold text-white shadow"
            style={{
              background: w.color,
              [side]: 0,
              writingMode: "vertical-rl",
              transform: `translateY(-50%)${side === "left" ? " rotate(180deg)" : ""}`,
              borderRadius: side === "right" ? "8px 0 0 8px" : "0 8px 8px 0",
            }}
          >
            {w.launcherText || "Chat"}
          </span>
        ) : (
          <span
            className="absolute flex items-center justify-center rounded-full text-white shadow-lg transition-all"
            style={{ background: w.color, width: btn, height: btn, [side]: p.offsetX * scale, bottom: p.offsetY * scale }}
          >
            <ChatIcon px={btn * 0.45} />
          </span>
        )}
      </div>

      {/* Open chat window */}
      <div className={cn("flex", side === "left" ? "justify-start" : "justify-end")}>
        <div className="w-full max-w-[320px] overflow-hidden rounded-[18px] bg-white shadow-[0_12px_48px_rgba(15,23,42,0.18)]">
          <div className="p-4 text-white" style={{ background: w.color }}>
            <div className="text-base font-bold">{w.title}</div>
            <div className="mt-1 text-[12.5px] opacity-90">{w.subtitle}</div>
            <div className="mt-2 flex items-center gap-1.5 text-[11px]">
              <span className="size-2 rounded-full bg-green-400" /> We&apos;re online
            </div>
          </div>
          <div className="space-y-2 bg-slate-50 p-3.5">
            <div className="max-w-[80%] rounded-2xl rounded-tl-md border bg-white px-3 py-2 text-[13px] text-slate-900">{w.greeting}</div>
            {whatsapp && (
              <div className="flex items-center gap-2.5 rounded-xl border bg-white px-3 py-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#25D366] text-white">
                  <Phone className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px] font-semibold text-slate-900">Chat on WhatsApp</span>
                  <span className="block text-[11px] text-slate-500">Prefer WhatsApp? Message us there.</span>
                </span>
                <ChevronRight className="size-4 text-slate-400" />
              </div>
            )}
            <div className="ml-auto max-w-[80%] rounded-2xl rounded-tr-md px-3 py-2 text-[13px] text-white" style={{ background: w.color }}>
              Do you ship to Canada?
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
