import { z } from "zod";
import { db } from "@/lib/db";
import { body, fail, json } from "@/lib/api";
import { adminOnly, audit } from "@/lib/admin";

const Patch = z.object({
  plan: z.enum(["FREE", "STARTER", "GROWTH", "PRO"]).optional(),
  suspended: z.boolean().optional(),
  resetUsage: z.literal(true).optional(),
});

/** Change plan (given for free, no PayPal charge), suspend / restore, or reset this month's usage. */
export const PATCH = adminOnly<{ id: string }>(async (req, admin, { id }) => {
  const r = await body(req, Patch);
  if ("error" in r) return r.error;
  const ws = await db.workspace.findUnique({ where: { id } });
  if (!ws) return fail("Workspace not found", 404);
  const data: Record<string, unknown> = {};
  if (r.data.plan) {
    data.plan = r.data.plan;
    // An admin-set plan isn't billed: keep a PayPal subscription only if the plan is unchanged.
    if (r.data.plan !== ws.plan) data.subStatus = r.data.plan === "FREE" ? "NONE" : "ACTIVE";
  }
  if (r.data.suspended !== undefined) data.suspended = r.data.suspended;
  if (r.data.resetUsage) Object.assign(data, { convUsed: 0, aiUsed: 0, periodStart: new Date() });
  const updated = await db.workspace.update({ where: { id }, data });
  await audit(admin, "workspace.update", `${ws.name} (${ws.id})`, { ...r.data, previousPlan: ws.plan });
  return json({ ok: true, workspace: { id: updated.id, plan: updated.plan, suspended: updated.suspended, subStatus: updated.subStatus } });
});

const Delete = z.object({ confirmName: z.string() });

/** Permanently deletes a workspace and all its chats, visitors and settings. Requires the exact name. */
export const DELETE = adminOnly<{ id: string }>(async (req, admin, { id }) => {
  const r = await body(req, Delete);
  if ("error" in r) return r.error;
  const ws = await db.workspace.findUnique({ where: { id } });
  if (!ws) return fail("Workspace not found", 404);
  if (r.data.confirmName !== ws.name) return fail("Type the workspace name exactly to confirm.", 422);
  if (ws.paypalSubId && ws.subStatus === "ACTIVE") return fail("Cancel its PayPal subscription first, so the customer stops being charged.", 409);
  await db.workspace.delete({ where: { id } });
  await audit(admin, "workspace.delete", `${ws.name} (${ws.id})`);
  return json({ ok: true });
});
