import { db } from "@/lib/db";
import { authed, fail, json } from "@/lib/api";

export const DELETE = authed<{ id: string }>(async (_req, { workspace }, { id }) => {
  const r = await db.knowledgeItem.deleteMany({ where: { id, workspaceId: workspace.id } });
  if (!r.count) return fail("Not found", 404);
  return json({ ok: true });
});
