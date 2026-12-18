"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { AdminHeader } from "@/components/admin/shell";
import { api } from "@/lib/client";

interface Entry {
  id: string;
  userEmail: string;
  action: string;
  target: string | null;
  detail: Record<string, unknown> | null;
  createdAt: string;
}

const LABEL: Record<string, string> = {
  "workspace.update": "Changed workspace",
  "workspace.delete": "Deleted workspace",
  "user.password_reset": "Set a user's password",
  "user.update": "Changed admin access",
  "subscription.cancel": "Cancelled subscription",
  "setting.update": "Saved setting",
  "setting.clear": "Removed setting",
  "paypal.plans_created": "Created PayPal plans",
  "voice.number_bought": "Bought a phone number",
  "voice.number_assigned": "Assigned a phone number",
  "voice.number_released": "Released a phone number",
  "paypal.webhook_created": "Created PayPal webhook",
  "paypal.webhook_updated": "Updated PayPal webhook",
};

export default function AdminAuditLog() {
  const [list, setList] = useState<Entry[] | null>(null);
  useEffect(() => {
    api<{ entries: Entry[] }>("/api/admin/audit")
      .then((r) => setList(r.entries))
      .catch((e) => toast.error(e.message));
  }, []);
  return (
    <div>
      <AdminHeader title="Audit log" description="Every change made in this admin panel: who, what and when. Secret values are never recorded." />
      <div className="p-4 lg:p-8">
        {!list ? (
          <div className="flex justify-center py-16 text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
          </div>
        ) : list.length === 0 ? (
          <p className="rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground">No admin actions yet.</p>
        ) : (
          <ul className="divide-y rounded-2xl border bg-card">
            {list.map((e) => (
              <li key={e.id} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[170px_1fr]">
                <span className="text-xs text-muted-foreground">{new Date(e.createdAt).toLocaleString()}</span>
                <span>
                  <span className="font-medium text-ink">{LABEL[e.action] ?? e.action}</span>
                  {e.target && <span className="text-ink"> · {e.target}</span>}
                  {e.detail && Object.keys(e.detail).length > 0 && <span className="ml-1 font-mono text-xs text-muted-foreground">{JSON.stringify(e.detail)}</span>}
                  <span className="block text-xs text-muted-foreground">by {e.userEmail}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
