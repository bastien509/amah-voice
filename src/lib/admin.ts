import "server-only";
import { cookies } from "next/headers";
import type { User as DbUser } from "@prisma/client";
type User = Omit<DbUser, "avatar">;
import { db } from "./db";
import { SESSION_COOKIE, sessionFromRequest, verifySession } from "./auth";
import { fail } from "./api";

/** The signed-in platform admin, or null. Super-admin rights belong to the user, not a workspace. */
export async function adminFromRequest(req: Request): Promise<User | null> {
  const s = await sessionFromRequest(req);
  if (!s) return null;
  const u = await db.user.findUnique({ where: { id: s.userId } });
  return u?.isSuperAdmin ? u : null;
}

/** For server components (the /adminpanel pages). */
export async function currentAdmin(): Promise<User | null> {
  const s = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!s) return null;
  const u = await db.user.findUnique({ where: { id: s.userId } });
  return u?.isSuperAdmin ? u : null;
}

export async function audit(admin: User, action: string, target?: string, detail?: Record<string, unknown>) {
  await db.adminAudit.create({ data: { userId: admin.id, userEmail: admin.email, action, target, detail: detail as object | undefined } });
}

/** Route wrapper: platform admins only. Others get a plain 404 so the panel's existence isn't advertised. */
export function adminOnly<P = unknown>(fn: (req: Request, admin: User, params: P) => Promise<Response>) {
  return async (req: Request, route: { params: Promise<P> }) => {
    const admin = await adminFromRequest(req);
    if (!admin) return fail("Not found", 404);
    try {
      return await fn(req, admin, (await route?.params) as P);
    } catch (e) {
      console.error("[admin api]", e);
      return fail("Something went wrong on our side.", 500);
    }
  };
}
