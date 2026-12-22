"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { KeyRound, Loader2, MoreHorizontal, Search, ShieldCheck, ShieldOff, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AdminHeader, PlanBadge } from "@/components/admin/shell";
import { api, timeAgo } from "@/lib/client";

interface U {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  isSuperAdmin: boolean;
  devices: number;
  workspaces: { id: string; name: string; plan: string; suspended: boolean; role: string }[];
}

export default function AdminUsers() {
  const [list, setList] = useState<U[] | null>(null);
  const [q, setQ] = useState("");
  const [pwFor, setPwFor] = useState<U | null>(null);

  const load = useCallback(() => {
    api<{ users: U[] }>(`/api/admin/users${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`)
      .then((r) => setList(r.users))
      .catch((e) => toast.error(e.message));
  }, [q]);
  useEffect(() => {
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  async function setAdmin(u: U, v: boolean) {
    if (v && !confirm(`Give ${u.email} full access to this admin panel (all customers, keys and payments)?`)) return;
    try {
      await api(`/api/admin/users/${u.id}`, { method: "PATCH", body: { isSuperAdmin: v } });
      toast.success(v ? `${u.email} is now a platform admin` : `${u.email} is no longer an admin`);
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't update");
    }
  }

  return (
    <div>
      <AdminHeader title="Users" description="Everyone who can sign in: business owners and their team members." />
      <div className="space-y-4 p-4 lg:p-8">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email" className="pl-8" aria-label="Search users" />
        </div>
        {!list ? (
          <div className="flex justify-center py-16 text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border bg-card">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">User</th>
                  <th className="px-4 py-2.5 font-medium">Workspaces</th>
                  <th className="px-4 py-2.5 font-medium">Phone app</th>
                  <th className="px-4 py-2.5 font-medium">Joined</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {list.map((u) => (
                  <tr key={u.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 font-medium text-ink">
                        {u.name}
                        {u.isSuperAdmin && (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900">
                            <ShieldCheck className="size-3" /> Admin
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {u.workspaces.map((w) => (
                          <span key={w.id} className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs">
                            {w.name} <PlanBadge plan={w.plan} />
                            <span className="text-muted-foreground">{w.role === "OWNER" ? "owner" : "agent"}</span>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {u.devices > 0 ? (
                        <span className="inline-flex items-center gap-1 text-ink">
                          <Smartphone className="size-3.5" /> {u.devices}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{timeAgo(u.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger className="rounded-lg p-2 hover:bg-muted" aria-label={`Actions for ${u.email}`}>
                          <MoreHorizontal className="size-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                          <DropdownMenuItem onClick={() => setPwFor(u)}>
                            <KeyRound className="size-4" /> Set a new password
                          </DropdownMenuItem>
                          {u.isSuperAdmin ? (
                            <DropdownMenuItem onClick={() => setAdmin(u, false)}>
                              <ShieldOff className="size-4" /> Remove admin access
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem onClick={() => setAdmin(u, true)}>
                              <ShieldCheck className="size-4" /> Make platform admin
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <SetPassword u={pwFor} onClose={() => setPwFor(null)} />
    </div>
  );
}

function SetPassword({ u, onClose }: { u: U | null; onClose: () => void }) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setPw("");
  }, [u]);
  async function save() {
    if (!u) return;
    setBusy(true);
    try {
      await api(`/api/admin/users/${u.id}`, { method: "PATCH", body: { password: pw } });
      toast.success(`New password set for ${u.email}. Share it with them privately.`);
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={Boolean(u)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New password for {u?.email}</DialogTitle>
          <DialogDescription>For customers who are locked out. They can change it afterwards in Settings → My account.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="np">New password</Label>
          <Input id="np" type="text" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} minLength={10} />
          <p className="text-xs text-muted-foreground">At least 10 characters.</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={busy || pw.length < 10}>
            {busy && <Loader2 className="size-4 animate-spin" />} Set password
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
