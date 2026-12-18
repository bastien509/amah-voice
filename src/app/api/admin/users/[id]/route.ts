import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { body, fail, json } from "@/lib/api";
import { adminOnly, audit } from "@/lib/admin";

const Patch = z.object({
  password: z.string().min(10, "Use at least 10 characters").max(200).optional(),
  isSuperAdmin: z.boolean().optional(),
});

/** Set a new password for a user (e.g. a locked-out customer) or grant/remove platform admin rights. */
export const PATCH = adminOnly<{ id: string }>(async (req, admin, { id }) => {
  const r = await body(req, Patch);
  if ("error" in r) return r.error;
  const u = await db.user.findUnique({ where: { id } });
  if (!u) return fail("User not found", 404);
  if (r.data.isSuperAdmin === false && u.id === admin.id) return fail("You can't remove your own admin rights.", 409);
  await db.user.update({
    where: { id },
    data: {
      ...(r.data.password ? { passwordHash: await hashPassword(r.data.password) } : {}),
      ...(r.data.isSuperAdmin !== undefined ? { isSuperAdmin: r.data.isSuperAdmin } : {}),
    },
  });
  await audit(admin, r.data.password ? "user.password_reset" : "user.update", u.email, r.data.isSuperAdmin !== undefined ? { isSuperAdmin: r.data.isSuperAdmin } : undefined);
  return json({ ok: true });
});
