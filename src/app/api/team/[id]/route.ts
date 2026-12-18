import { db } from "@/lib/db";
import { authed, fail, json } from "@/lib/api";

export const DELETE = authed<{ id: string }>(
  async (_req, { workspace, user }, { id }) => {
    const m = await db.membership.findFirst({ where: { id, workspaceId: workspace.id } });
    if (!m) return fail("Member not found", 404);
    if (m.userId === user.id) return fail("You can't remove yourself.", 409);
    await db.membership.delete({ where: { id } });
    return json({ ok: true });
  },
  { ownerOnly: true },
);
