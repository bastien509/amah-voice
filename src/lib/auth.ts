import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { db } from "./db";

export const SESSION_COOKIE = "amah_session";
const secret = () => new TextEncoder().encode(process.env.JWT_SECRET || "dev-only-secret-change-me");

export interface Session {
  userId: string;
  workspaceId: string;
}

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 11);
}

export async function checkPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

export async function signSession(s: Session) {
  return new SignJWT({ ws: s.workspaceId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(s.userId)
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret());
}

export async function verifySession(token: string | undefined | null): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (!payload.sub || typeof payload.ws !== "string") return null;
    return { userId: payload.sub, workspaceId: payload.ws };
  } catch {
    return null;
  }
}

/** Reads the session from the cookie (web) or the Authorization header (mobile app). */
export async function sessionFromRequest(req: Request): Promise<Session | null> {
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) return verifySession(auth.slice(7));
  const cookie = req.headers.get("cookie") ?? "";
  const m = cookie.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`));
  return verifySession(m ? decodeURIComponent(m[1]) : null);
}

/** Confirms the user still belongs to the workspace in the token. */
export async function requireMember(req: Request) {
  const s = await sessionFromRequest(req);
  if (!s) return null;
  const m = await db.membership.findUnique({
    where: { userId_workspaceId: { userId: s.userId, workspaceId: s.workspaceId } },
    include: { user: true, workspace: true },
  });
  if (!m) return null;
  return { session: s, user: m.user, workspace: m.workspace, role: m.role };
}

export function sessionCookie(token: string) {
  const secure = (process.env.APP_URL ?? "").startsWith("https") ? "; Secure" : "";
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${secure}`;
}

export function clearCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}
