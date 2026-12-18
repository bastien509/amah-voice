import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { authed, body, fail, json } from "@/lib/api";
import { planOf } from "@/lib/plans";
import { hub } from "@/server/hub";

export const GET = authed(async (_req, { workspace }) => {
  const members = await db.membership.findMany({
    where: { workspaceId: workspace.id },
    include: { user: { select: { id: true, name: true, email: true, avatarColor: true } } },
    orderBy: { createdAt: "asc" },
  });
  const online = hub.agentsOnline.get(workspace.id);
  return json({
    seats: planOf(workspace.plan).seats,
    members: members.map((m) => ({ ...m.user, id: m.id, role: m.role, userId: m.user.id, online: online?.has(m.user.id) ?? false })),
  });
});

// The owner adds an agent with a starting password they share with them.
const Schema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8, "Starting password must be at least 8 characters").max(200),
});

export const POST = authed(
  async (req, { workspace }) => {
    const r = await body(req, Schema);
    if ("error" in r) return r.error;
    const seats = planOf(workspace.plan).seats;
    const count = await db.membership.count({ where: { workspaceId: workspace.id } });
    if (count >= seats) return fail(`Your plan includes ${seats} seat${seats > 1 ? "s" : ""}. Upgrade to add teammates.`, 402);
    let user = await db.user.findUnique({ where: { email: r.data.email } });
    if (user) {
      const exists = await db.membership.findUnique({ where: { userId_workspaceId: { userId: user.id, workspaceId: workspace.id } } });
      if (exists) return fail("This person is already on your team.", 409);
    } else {
      user = await db.user.create({ data: { name: r.data.name, email: r.data.email, passwordHash: await hashPassword(r.data.password), avatarColor: "#7C3AED" } });
    }
    await db.membership.create({ data: { userId: user.id, workspaceId: workspace.id, role: "AGENT" } });
    return json({ ok: true });
  },
  { ownerOnly: true },
);
