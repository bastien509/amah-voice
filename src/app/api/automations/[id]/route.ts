import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";
import { AutomationSchema } from "@/lib/automation";

type P = { id: string };

export const PATCH = authed<P>(async (req, { workspace }, { id }) => {
  const r = await body(req, AutomationSchema.partial());
  if ("error" in r) return r.error;
  const found = await db.automation.findFirst({ where: { id, workspaceId: workspace.id } });
  if (!found) return fail("Automation not found", 404);
  const a = await db.automation.update({ where: { id }, data: r.data });
  return json({ automation: a });
});

export const DELETE = authed<P>(async (_req, { workspace }, { id }) => {
  const r = await db.automation.deleteMany({ where: { id, workspaceId: workspace.id } });
  if (!r.count) return fail("Automation not found", 404);
  return json({ ok: true });
});
