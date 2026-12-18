import { z } from "zod";
import { db } from "@/lib/db";
import { checkPassword, sessionCookie, signSession } from "@/lib/auth";
import { body, fail, json } from "@/lib/api";

const Schema = z.object({
  email: z.string().trim().toLowerCase().email("Please enter a valid email"),
  password: z.string().min(1, "Please enter your password"),
});

// Naive in-memory throttle: 8 failed attempts per email per 15 minutes.
const failures = new Map<string, number[]>();

export async function POST(req: Request) {
  const r = await body(req, Schema);
  if ("error" in r) return r.error;
  const { email, password } = r.data;

  const now = Date.now();
  const recent = (failures.get(email) ?? []).filter((t) => now - t < 15 * 60_000);
  if (recent.length >= 8) return fail("Too many attempts. Please wait a few minutes and try again.", 429);

  const user = await db.user.findUnique({ where: { email }, include: { memberships: { orderBy: { createdAt: "asc" } } } });
  if (!user || !(await checkPassword(password, user.passwordHash)) || !user.memberships.length) {
    failures.set(email, [...recent, now]);
    return fail("Email or password is incorrect.", 401);
  }
  failures.delete(email);
  const token = await signSession({ userId: user.id, workspaceId: user.memberships[0].workspaceId });
  return json(
    { ok: true, token, user: { id: user.id, name: user.name, email: user.email } },
    { headers: { "set-cookie": sessionCookie(token) } },
  );
}
