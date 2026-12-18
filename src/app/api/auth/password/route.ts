import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";
import { checkPassword, hashPassword } from "@/lib/auth";

const Schema = z.object({
  current: z.string().min(1, "Enter your current password"),
  next: z.string().min(10, "Use at least 10 characters").max(200),
});

export const POST = authed(async (req, { user }) => {
  const r = await body(req, Schema);
  if ("error" in r) return r.error;
  if (!(await checkPassword(r.data.current, user.passwordHash))) return fail("Your current password is incorrect.", 403);
  if (r.data.current === r.data.next) return fail("Choose a password different from the current one.", 422);
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(r.data.next) } });
  return json({ ok: true });
});
