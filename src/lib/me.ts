import "server-only";
import { cookies } from "next/headers";
import type { Role, User as DbUser, Workspace } from "@prisma/client";
type User = Omit<DbUser, "avatar">;
import { db } from "./db";
import { SESSION_COOKIE, verifySession } from "./auth";
import { planOf } from "./plans";
import { agentsOnlineCount, ensurePeriod } from "@/server/hub";
import { aiConfigured } from "@/server/ai";

/** Versioned URL so browsers cache the photo until it changes. */
export const avatarUrl = (u: { id: string; avatarAt: Date | null }) => (u.avatarAt ? `/api/avatar/${u.id}?v=${u.avatarAt.getTime()}` : null);

export async function buildMe(user: User, workspace: Workspace, role: Role) {
  const ws = await ensurePeriod(workspace);
  const plan = planOf(ws.plan);
  return {
    user: { id: user.id, name: user.name, email: user.email, avatarColor: user.avatarColor, avatarUrl: avatarUrl(user) },
    role,
    workspace: {
      id: ws.id,
      name: ws.name,
      websiteUrl: ws.websiteUrl,
      publicKey: ws.publicKey,
      installedAt: ws.installedAt?.toISOString() ?? null,
      plan: ws.plan,
      subStatus: ws.subStatus,
      periodStart: ws.periodStart.toISOString(),
      usage: {
        conversations: ws.convUsed,
        conversationsLimit: Number.isFinite(plan.conversations) ? plan.conversations : null,
        ai: ws.aiUsed,
        aiLimit: plan.aiConversations,
      },
    },
    suspended: ws.suspended,
    isSuperAdmin: user.isSuperAdmin,
    agentsOnline: agentsOnlineCount(ws.id),
    aiConfigured: aiConfigured(),
    features: { liveVisitors: plan.liveVisitors, pageHistory: plan.pageHistory, typingPreview: plan.typingPreview, copilot: plan.copilot },
    aiEnabled: Boolean((ws.ai as { enabled?: boolean } | null)?.enabled) && aiConfigured(),
    appUrl: process.env.APP_URL ?? "",
  };
}

/** For server components: the signed-in member, or null. */
export async function currentMe() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const s = await verifySession(token);
  if (!s) return null;
  const m = await db.membership.findUnique({
    where: { userId_workspaceId: { userId: s.userId, workspaceId: s.workspaceId } },
    include: { user: true, workspace: true },
  });
  if (!m) return null;
  return buildMe(m.user, m.workspace, m.role);
}
