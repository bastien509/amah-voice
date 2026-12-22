"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Ban, Loader2, MoreHorizontal, RefreshCcw, RotateCcw, Search, Trash2, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AdminHeader, PlanBadge } from "@/components/admin/shell";
import { api, timeAgo } from "@/lib/client";
import { cn } from "@/lib/utils";

type Plan = "FREE" | "STARTER" | "GROWTH" | "PRO";
interface Ws {
  id: string;
  name: string;
  websiteUrl: string | null;
  plan: Plan;
  subStatus: string;
  paypalSubId: string | null;
  suspended: boolean;
  createdAt: string;
  installedAt: string | null;
  convUsed: number;
  aiUsed: number;
  owner: { email: string; name: string } | null;
  members: number;
  conversations: number;
  liveVisitors: number;
}

export default function AdminWorkspaces() {
  const [list, setList] = useState<Ws[] | null>(null);
  const [q, setQ] = useState("");
  const [plan, setPlan] = useState("ALL");
  const [planFor, setPlanFor] = useState<Ws | null>(null);
  const [deleting, setDeleting] = useState<Ws | null>(null);

  const load = useCallback(() => {
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (plan !== "ALL") p.set("plan", plan);
    api<{ workspaces: Ws[] }>(`/api/admin/workspaces?${p}`)
      .then((r) => setList(r.workspaces))
      .catch((e) => toast.error(e.message));
  }, [q, plan]);
  useEffect(() => {
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  async function patch(w: Ws, data: Record<string, unknown>, done: string) {
    try {
      await api(`/api/admin/workspaces/${w.id}`, { method: "PATCH", body: data });
      toast.success(done);
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't update");
    }
  }

  return (
    <div>
      <AdminHeader title="Workspaces" description="Every customer business on Amah Live. Change plans, suspend abuse, reset usage." />
      <div className="space-y-4 p-4 lg:p-8">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, website or owner email" className="pl-8" aria-label="Search workspaces" />
          </div>
          <Select value={plan} onValueChange={(v) => setPlan(String(v))}>
            <SelectTrigger className="w-full sm:w-44">
              <SelectValue>{plan === "ALL" ? "All plans" : plan.charAt(0) + plan.slice(1).toLowerCase()}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {["ALL", "FREE", "STARTER", "GROWTH", "PRO"].map((p) => (
                <SelectItem key={p} value={p}>
                  {p === "ALL" ? "All plans" : p.charAt(0) + p.slice(1).toLowerCase()}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {!list ? (
          <div className="flex justify-center py-16 text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
          </div>
        ) : list.length === 0 ? (
          <p className="rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground">No workspaces match.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border bg-card">
            <table className="w-full min-w-[920px] text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium">Workspace</th>
                  <th className="px-4 py-2.5 font-medium">Owner</th>
                  <th className="px-4 py-2.5 font-medium">Plan</th>
                  <th className="px-4 py-2.5 font-medium">Billing</th>
                  <th className="px-4 py-2.5 text-right font-medium">Usage (conv · AI)</th>
                  <th className="px-4 py-2.5 font-medium">Created</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {list.map((w) => (
                  <tr key={w.id} className={cn("border-b last:border-0", w.suspended && "bg-destructive/5")}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-ink">
                        {w.name} {w.suspended && <span className="ml-1 rounded bg-destructive/10 px-1.5 py-0.5 text-[11px] font-semibold text-destructive">Suspended</span>}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {w.websiteUrl ?? "No website"} · {w.installedAt ? "widget installed" : "not installed"}
                        {w.liveVisitors > 0 && <span className="ml-1 text-emerald-700">· {w.liveVisitors} online</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-ink">{w.owner?.email ?? "—"}</div>
                      <div className="text-xs text-muted-foreground">{w.members} member{w.members === 1 ? "" : "s"}</div>
                    </td>
                    <td className="px-4 py-3">
                      <PlanBadge plan={w.plan} />
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {w.paypalSubId ? <span className="text-ink">PayPal · {w.subStatus.toLowerCase()}</span> : w.plan === "FREE" ? <span className="text-muted-foreground">—</span> : <span className="text-amber-700">Free of charge</span>}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {w.convUsed} · {w.aiUsed}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{timeAgo(w.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger className="rounded-lg p-2 hover:bg-muted" aria-label={`Actions for ${w.name}`}>
                          <MoreHorizontal className="size-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                          <DropdownMenuItem onClick={() => setPlanFor(w)}>
                            <Wand2 className="size-4" /> Change plan
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => patch(w, { resetUsage: true }, `Usage reset for ${w.name}`)}>
                            <RefreshCcw className="size-4" /> Reset monthly usage
                          </DropdownMenuItem>
                          {w.suspended ? (
                            <DropdownMenuItem onClick={() => patch(w, { suspended: false }, `${w.name} restored`)}>
                              <RotateCcw className="size-4" /> Restore workspace
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem onClick={() => confirm(`Suspend ${w.name}? Its chat widget stops and its team can't use the dashboard until restored.`) && patch(w, { suspended: true }, `${w.name} suspended`)}>
                              <Ban className="size-4" /> Suspend workspace
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onClick={() => setDeleting(w)}>
                            <Trash2 className="size-4" /> Delete permanently
                          </DropdownMenuItem>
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

      <ChangePlan w={planFor} onClose={() => setPlanFor(null)} onSave={(w, p) => patch(w, { plan: p }, `${w.name} is now on ${p.charAt(0) + p.slice(1).toLowerCase()}`)} />
      <DeleteWs w={deleting} onClose={() => setDeleting(null)} onDone={load} />
    </div>
  );
}

function ChangePlan({ w, onClose, onSave }: { w: Ws | null; onClose: () => void; onSave: (w: Ws, p: Plan) => void }) {
  const [p, setP] = useState<Plan>("FREE");
  useEffect(() => {
    if (w) setP(w.plan);
  }, [w]);
  return (
    <Dialog open={Boolean(w)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change plan for {w?.name}</DialogTitle>
          <DialogDescription>
            The plan applies immediately and isn&apos;t charged through PayPal (a complimentary plan).
            {w?.paypalSubId && " This workspace has a PayPal subscription: cancel it in Sales & payments if the customer shouldn't keep paying."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          {(["FREE", "STARTER", "GROWTH", "PRO"] as Plan[]).map((x) => (
            <button key={x} type="button" onClick={() => setP(x)} className={cn("rounded-xl border p-3 text-left text-sm", p === x && "border-primary bg-accent")}>
              <PlanBadge plan={x} />
            </button>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (w) onSave(w, p);
              onClose();
            }}
            disabled={!w || p === w.plan}
          >
            Apply plan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteWs({ w, onClose, onDone }: { w: Ws | null; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setName("");
  }, [w]);
  async function del() {
    if (!w) return;
    setBusy(true);
    try {
      await api(`/api/admin/workspaces/${w.id}`, { method: "DELETE", body: { confirmName: name } });
      toast.success(`${w.name} deleted`);
      onDone();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't delete");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={Boolean(w)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete {w?.name} permanently?</DialogTitle>
          <DialogDescription>
            All its conversations, visitors, automations, AI knowledge and settings are deleted. This can&apos;t be undone. Team members keep their user accounts.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="del-name">
            Type <span className="font-semibold">{w?.name}</span> to confirm
          </Label>
          <Input id="del-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={del} disabled={busy || name !== w?.name}>
            {busy && <Loader2 className="size-4 animate-spin" />} Delete permanently
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
