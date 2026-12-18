import { db } from "@/lib/db";
import { json } from "@/lib/api";
import { adminOnly } from "@/lib/admin";

export const GET = adminOnly(async (req) => {
  const q = new URL(req.url).searchParams.get("q")?.trim();
  const users = await db.user.findMany({
    where: q ? { OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] } : {},
    orderBy: { createdAt: "desc" },
    take: 300,
    include: { memberships: { include: { workspace: { select: { id: true, name: true, plan: true, suspended: true } } } }, _count: { select: { devices: true } } },
  });
  return json({
    users: users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      createdAt: u.createdAt,
      isSuperAdmin: u.isSuperAdmin,
      devices: u._count.devices,
      workspaces: u.memberships.map((m) => ({ ...m.workspace, role: m.role })),
    })),
  });
});
