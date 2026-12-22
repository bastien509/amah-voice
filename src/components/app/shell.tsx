"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Bell,
  BellOff,
  Bot,
  CreditCard,
  Inbox,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Plug,
  Camera,
  Settings,
  ShieldCheck,
  UserRound,
  Smartphone,
  Users,
  Zap,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ProfilePhotoDialog, UserAvatar } from "@/components/app/profile-photo";
import { Logo } from "@/components/logo";
import { cn } from "@/lib/utils";
import { api } from "@/lib/client";
import { useApp } from "./provider";
import { useEffect } from "react";

const NAV = [
  { href: "/app", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/app/inbox", label: "Inbox", icon: Inbox },
  { href: "/app/visitors", label: "Live visitors", icon: Users, live: true },
  { href: "/app/automations", label: "Automations", icon: Zap },
  { href: "/app/ai", label: "AI agent", icon: Bot },
  { href: "/app/channels", label: "Channels & install", icon: Plug },
  { href: "/app/settings", label: "Settings", icon: Settings },
  { href: "/app/billing", label: "Plan & billing", icon: CreditCard },
];

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  const { liveCount, me } = useApp();
  return (
    <nav className="flex flex-col gap-0.5" aria-label="Main">
      {NAV.map((n) => {
        const active = n.exact ? path === n.href : path.startsWith(n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex h-9 items-center gap-3 rounded-lg px-3 text-[14px] text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground",
              active && "bg-card text-ink font-medium shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-border",
            )}
          >
            <n.icon className={cn("size-[18px] text-muted-foreground group-hover:text-ink", active && "text-primary")} />
            <span className="flex-1">{n.label}</span>
            {n.live && !me.features.liveVisitors && <Lock className="size-3.5 text-muted-foreground" aria-label="Upgrade to unlock" />}
            {n.live && me.features.liveVisitors && liveCount > 0 && (
              <span className="flex items-center gap-1.5 text-xs font-medium text-ink tabular-nums">
                <span className="live-dot" />
                {liveCount}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

function UsageMeter() {
  const { me } = useApp();
  const u = me.workspace.usage;
  const pct = u.conversationsLimit ? Math.min(100, (u.conversations / u.conversationsLimit) * 100) : 0;
  return (
    <Link href="/app/billing" className="block rounded-xl border bg-card p-3 text-xs transition-colors hover:border-primary/40">
      <div className="flex items-center justify-between">
        <span className="font-medium text-ink">{me.workspace.plan.charAt(0) + me.workspace.plan.slice(1).toLowerCase()} plan</span>
        {me.workspace.plan !== "PRO" && <span className="font-medium text-primary">Upgrade</span>}
      </div>
      <div className="mt-2 text-muted-foreground">
        {u.conversations.toLocaleString()} / {u.conversationsLimit ? u.conversationsLimit.toLocaleString() : "∞"} conversations
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full bg-primary", pct > 85 && "bg-amber-500")} style={{ width: `${pct}%` }} />
      </div>
    </Link>
  );
}

function NotificationToggle() {
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("default");
  useEffect(() => {
    setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  }, []);
  if (perm === "unsupported" || perm === "granted") return null;
  return (
    <button
      onClick={async () => setPerm(await Notification.requestPermission())}
      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-muted-foreground hover:bg-sidebar-accent"
    >
      {perm === "denied" ? <BellOff className="size-4" /> : <Bell className="size-4 text-primary" />}
      {perm === "denied" ? "Notifications blocked in browser" : "Turn on desktop notifications"}
    </button>
  );
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <Logo href="/app" className="px-2 pt-1" />
      <NavLinks onNavigate={onNavigate} />
      <div className="mt-auto flex flex-col gap-2">
        <NotificationToggle />
        <Link href="/app/settings#mobile" onClick={onNavigate} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-muted-foreground hover:bg-sidebar-accent">
          <Smartphone className="size-4" /> Get the mobile app
        </Link>
        <UsageMeter />
      </div>
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { me, connected } = useApp();
  const [open, setOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const router = useRouter();

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.push("/login");
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-sidebar">
      <aside className="hidden w-64 shrink-0 border-r border-sidebar-border lg:block">
        <SidebarBody />
      </aside>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-72 bg-sidebar p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SidebarBody onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur lg:px-6">
          <button className="-ml-1 rounded-lg p-2 hover:bg-muted lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation">
            <Menu className="size-5" />
          </button>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-ink">{me.workspace.name}</div>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <span
              className={cn(
                "hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs sm:flex",
                connected ? "text-muted-foreground" : "border-amber-300 bg-amber-50 text-amber-800",
              )}
              title={connected ? "Real-time connection active" : "Reconnecting…"}
            >
              <span className={cn("size-1.5 rounded-full", connected ? "bg-live" : "bg-amber-500")} />
              {connected ? "Online" : "Reconnecting…"}
            </span>
            <DropdownMenu>
              <DropdownMenuTrigger
                className="rounded-full outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Account menu"
              >
                <UserAvatar user={me.user} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="flex items-center gap-3 py-2">
                    <UserAvatar user={me.user} className="size-10 text-sm" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-ink">{me.user.name}</span>
                      <span className="block truncate text-xs font-normal text-muted-foreground">{me.user.email}</span>
                    </span>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setPhotoOpen(true)}>
                  <Camera className="size-4" /> {me.user.avatarUrl ? "Change profile photo" : "Add a profile photo"}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push("/app/settings#account")}>
                  <UserRound className="size-4" /> My account
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push("/app/settings")}>
                  <Settings className="size-4" /> Settings
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push("/app/billing")}>
                  <CreditCard className="size-4" /> Plan & billing
                </DropdownMenuItem>
                {me.isSuperAdmin && (
                  <DropdownMenuItem onClick={() => router.push("/adminpanel")}>
                    <ShieldCheck className="size-4" /> Admin panel
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={logout}>
                  <LogOut className="size-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <ProfilePhotoDialog open={photoOpen} onOpenChange={setPhotoOpen} />
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto bg-background">{children}</main>
      </div>
    </div>
  );
}
