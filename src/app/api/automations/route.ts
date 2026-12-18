import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";
import { AutomationSchema } from "@/lib/automation";
import { planOf } from "@/lib/plans";

export const GET = authed(async (_req, { workspace }) => {
  const list = await db.automation.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "asc" } });
  return json({ automations: list, limit: planOf(workspace.plan).automations });
});

export const POST = authed(async (req, { workspace }) => {
  const r = await body(req, AutomationSchema);
  if ("error" in r) return r.error;
  const limit = planOf(workspace.plan).automations;
  const count = await db.automation.count({ where: { workspaceId: workspace.id } });
  if (count >= limit) return fail(`Your plan includes ${limit} automation${limit > 1 ? "s" : ""}. Upgrade to add more.`, 402);
  const a = await db.automation.create({ data: { ...r.data, workspaceId: workspace.id } });
  return json({ automation: a });
});
