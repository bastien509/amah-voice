"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BarChart3, Building2, ExternalLink, KeyRound, Menu, ScrollText, ShieldCheck, Users, Wallet, PhoneCall } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { LogoMark } from "@/components/logo";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/adminpanel", label: "Overview", icon: BarChart3, exact: true },
  { href: "/adminpanel/workspaces", label: "Workspaces", icon: Building2 },
  { href: "/adminpanel/users", label: "Users", icon: Users },
  { href: "/adminpanel/sales", label: "Sales & payments", icon: Wallet },
  { href: "/adminpanel/phone", label: "Phone numbers", icon: PhoneCall },
  { href: "/adminpanel/settings", label: "Keys & settings", icon: KeyRound },
  { href: "/adminpanel/audit", label: "Audit log", icon: ScrollText },
];

function Side({ admin, onNavigate }: { admin: { name: string; email: string }; onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <div className="flex h-full flex-col gap-6 bg-ink p-4 text-white">
      <div className="flex items-center gap-2 px-2 pt-1">
        <LogoMark className="[&_rect]:fill-white/10" />
        <span className="font-semibold">Amah Live</span>
        <span className="ml-1 rounded bg-amber-400/90 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-ink uppercase">Admin</span>
      </div>
      <nav className="flex flex-col gap-0.5" aria-label="Admin">
        {NAV.map((n) => {
          const active = n.exact ? path === n.href : path.startsWith(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn("flex h-9 items-center gap-3 rounded-lg px-3 text-sm text-white/70 hover:bg-white/10 hover:text-white", active && "bg-white/15 font-medium text-white")}
            >
              <n.icon className="size-[18px]" /> {n.label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto space-y-2 text-xs">
        <Link href="/app" className="flex items-center gap-2 rounded-lg px-3 py-2 text-white/70 hover:bg-white/10 hover:text-white">
          <ExternalLink className="size-4" /> Back to my workspace
        </Link>
        <div className="flex items-center gap-2 rounded-lg bg-white/5 px-3 py-2.5">
          <ShieldCheck className="size-4 text-amber-300" />
          <div className="min-w-0">
            <div className="truncate font-medium">{admin.name}</div>
            <div className="truncate text-white/60">{admin.email}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminShell({ admin, children }: { admin: { name: string; email: string }; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex h-dvh overflow-hidden">
      <aside className="hidden w-60 shrink-0 lg:block">
        <Side admin={admin} />
      </aside>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-64 border-0 p-0">
          <SheetTitle className="sr-only">Admin navigation</SheetTitle>
          <Side admin={admin} onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
      <main className="min-w-0 flex-1 overflow-y-auto bg-background">
        <div className="flex h-12 items-center border-b px-4 lg:hidden">
          <button onClick={() => setOpen(true)} className="rounded-lg p-2 hover:bg-muted" aria-label="Open admin navigation">
            <Menu className="size-5" />
          </button>
          <span className="ml-2 text-sm font-semibold">Amah Live admin</span>
        </div>
        {children}
      </main>
    </div>
  );
}

export function AdminHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-b px-4 py-6 sm:flex-row sm:items-end sm:justify-between lg:px-8">
      <div>
        <h1 className="text-[22px] font-semibold text-ink">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions}
    </div>
  );
}

export function PlanBadge({ plan }: { plan: string }) {
  const cls: Record<string, string> = {
    FREE: "bg-muted text-muted-foreground",
    STARTER: "bg-sky-50 text-sky-800",
    GROWTH: "bg-accent text-accent-foreground",
    PRO: "bg-ink text-white",
  };
  return <span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", cls[plan] ?? cls.FREE)}>{plan.charAt(0) + plan.slice(1).toLowerCase()}</span>;
}

export const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n % 1 ? 2 : 0 });
