import { Globe, MessageCircle, Music2, Phone, PhoneCall } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ChannelKind } from "@/lib/client";

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 border-b bg-background px-4 py-6 sm:flex-row sm:items-end sm:justify-between lg:px-8">
      <div>
        <h1 className="text-[22px] font-semibold text-ink">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Empty({ icon: Icon, title, children, action }: { icon: React.ElementType; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-accent text-primary">
        <Icon className="size-6" />
      </div>
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {children && <div className="mt-1.5 max-w-sm text-sm text-muted-foreground">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

const CH: Record<ChannelKind, { label: string; icon: React.ElementType; cls: string }> = {
  WEB: { label: "Website", icon: Globe, cls: "bg-slate-100 text-slate-700" },
  WHATSAPP: { label: "WhatsApp", icon: Phone, cls: "bg-emerald-50 text-emerald-700" },
  MESSENGER: { label: "Messenger", icon: MessageCircle, cls: "bg-blue-50 text-blue-700" },
  TIKTOK: { label: "TikTok", icon: Music2, cls: "bg-zinc-900 text-white" },
  PHONE: { label: "Phone call", icon: PhoneCall, cls: "bg-violet-50 text-violet-700" },
};

export function ChannelBadge({ channel, compact }: { channel: ChannelKind; compact?: boolean }) {
  const c = CH[channel];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium", c.cls)} title={c.label}>
      <c.icon className="size-3" />
      {!compact && c.label}
    </span>
  );
}

const PALETTE = ["#0F766E", "#7C3AED", "#DB2777", "#EA580C", "#2563EB", "#0891B2", "#65A30D", "#B45309"];

export function VisitorAvatar({ id, name, online, size = 36 }: { id: string; name: string; online?: boolean; size?: number }) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const color = PALETTE[h % PALETTE.length];
  const letters = name.startsWith("Visitor #") ? name.slice(-2) : name.split(/[\s@]/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("");
  return (
    <span className="relative inline-flex shrink-0">
      <span
        className="flex items-center justify-center rounded-full font-semibold uppercase text-white"
        style={{ width: size, height: size, background: color, fontSize: size * 0.36 }}
        aria-hidden
      >
        {letters}
      </span>
      {online !== undefined && (
        <span
          className={cn("absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-card", online ? "bg-live" : "bg-slate-300")}
          aria-label={online ? "Online" : "Offline"}
        />
      )}
    </span>
  );
}

export function Stat({ label, value, hint, accent }: { label: string; value: React.ReactNode; hint?: string; accent?: boolean }) {
  return (
    <div className="rounded-2xl border bg-card p-5">
      <div className="text-[13px] text-muted-foreground">{label}</div>
      <div className={cn("mt-2 text-[28px] font-semibold tabular-nums text-ink", accent && "text-primary")}>{value}</div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}
