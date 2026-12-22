"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, PhoneCall, Search, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminHeader } from "@/components/admin/shell";
import { api } from "@/lib/client";

interface PoolNumber {
  sid: string;
  number: string;
  name: string;
  routed: boolean;
  workspace: { id: string; name: string } | null;
}
interface Ws {
  id: string;
  name: string;
  plan: string;
}

export default function AdminPhone() {
  const [d, setD] = useState<{ numbers: PoolNumber[]; calls30: number; minutes30: number } | null>(null);
  const [workspaces, setWorkspaces] = useState<Ws[]>([]);
  const [country, setCountry] = useState("US");
  const [area, setArea] = useState("");
  const [found, setFound] = useState<{ phone_number: string; locality: string; region: string }[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    api<{ numbers: PoolNumber[]; calls30: number; minutes30: number }>("/api/admin/voice/numbers")
      .then(setD)
      .catch((e) => toast.error(e.message));
    api<{ workspaces: Ws[] }>("/api/admin/workspaces?plan=PRO")
      .then((r) => setWorkspaces(r.workspaces))
      .catch(() => {});
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function act(body: Record<string, string>, done: string) {
    setBusy(body.phone ?? body.action);
    try {
      await api("/api/admin/voice/numbers", { body });
      toast.success(done);
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(null);
    }
  }

  async function search() {
    setBusy("search");
    try {
      const r = await api<{ available: { phone_number: string; locality: string; region: string }[] }>("/api/admin/voice/numbers", {
        body: { action: "search", country, areaCode: area },
      });
      setFound(r.available);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Search failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <AdminHeader
        title="Phone numbers"
        description="Twilio numbers for Amah Voice. Pro workspaces get a free number from this pool when they activate their AI phone agent."
      />
      <div className="space-y-6 p-4 lg:p-8">
        {!d ? (
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <Card label="Numbers" value={d.numbers.length} hint={`${d.numbers.filter((n) => !n.workspace).length} free for new workspaces`} />
              <Card label="AI calls, 30 days" value={d.calls30} hint="Answered or placed by Amah Voice" />
              <Card label="Call minutes, 30 days" value={d.minutes30} hint="≈ $0.08/min Twilio + Conversation Relay" />
            </div>

            <section className="overflow-x-auto rounded-2xl border bg-card">
              <h2 className="border-b px-4 py-3 text-sm font-semibold text-ink">Pool</h2>
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                    <th className="px-4 py-2.5 font-medium">Number</th>
                    <th className="px-4 py-2.5 font-medium">Used by</th>
                    <th className="px-4 py-2.5 font-medium">Routed to Amah Voice</th>
                    <th className="px-4 py-2.5 font-medium">Assign</th>
                  </tr>
                </thead>
                <tbody>
                  {d.numbers.map((n) => (
                    <tr key={n.sid} className="border-b last:border-0">
                      <td className="px-4 py-3 font-medium text-ink tabular-nums">{n.number}</td>
                      <td className="px-4 py-3">{n.workspace?.name ?? <span className="text-emerald-700">Free</span>}</td>
                      <td className="px-4 py-3 text-xs">{n.routed ? "Yes" : <span className="text-muted-foreground">Not yet (set on assign)</span>}</td>
                      <td className="px-4 py-3">
                        {n.workspace ? (
                          <Button variant="ghost" size="sm" disabled={busy === n.number} onClick={() => confirm(`Take ${n.number} away from ${n.workspace!.name}? Their phone agent stops.`) && act({ action: "release", phone: n.number }, "Number released")}>
                            Release
                          </Button>
                        ) : (
                          <select
                            className="h-8 rounded-md border bg-background px-2 text-xs"
                            defaultValue=""
                            disabled={busy === n.number}
                            onChange={(e) => e.target.value && act({ action: "assign", phone: n.number, workspaceId: e.target.value }, `Assigned ${n.number}`)}
                            aria-label={`Assign ${n.number} to a Pro workspace`}
                          >
                            <option value="">Assign to…</option>
                            {workspaces.map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}

        <section className="space-y-3 rounded-2xl border bg-card p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <ShoppingCart className="size-4" /> Buy a number
          </h2>
          <p className="text-xs text-muted-foreground">Twilio bills each number monthly (about $1.15 for a US local number). Nothing is bought until you click Buy on a result.</p>
          <div className="flex flex-wrap gap-2">
            <Input value={country} onChange={(e) => setCountry(e.target.value.toUpperCase().slice(0, 2))} className="w-20" aria-label="Country code (2 letters)" />
            <Input value={area} onChange={(e) => setArea(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="Area code" className="w-32" aria-label="Area code" />
            <Button variant="outline" onClick={search} disabled={busy === "search"}>
              {busy === "search" ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />} Search
            </Button>
          </div>
          {found && (
            <ul className="divide-y rounded-xl border">
              {found.length === 0 && <li className="p-3 text-sm text-muted-foreground">No numbers found. Try another area code.</li>}
              {found.map((f) => (
                <li key={f.phone_number} className="flex items-center justify-between gap-3 p-3 text-sm">
                  <span>
                    <span className="font-medium tabular-nums text-ink">{f.phone_number}</span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {f.locality} {f.region}
                    </span>
                  </span>
                  <Button size="sm" disabled={busy === f.phone_number} onClick={() => confirm(`Buy ${f.phone_number}? Twilio will bill your account monthly for it.`) && act({ action: "buy", phone: f.phone_number }, `Bought ${f.phone_number}`)}>
                    {busy === f.phone_number && <Loader2 className="size-3.5 animate-spin" />} Buy
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function Card({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <div className="rounded-2xl border bg-card p-5">
      <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
        <PhoneCall className="size-4" /> {label}
      </div>
      <div className="mt-2 text-[28px] font-semibold text-ink tabular-nums">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{hint}</div>
    </div>
  );
}
