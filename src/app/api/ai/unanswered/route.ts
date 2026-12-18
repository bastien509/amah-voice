import { db } from "@/lib/db";
import { authed, json } from "@/lib/api";

export const GET = authed(async (_req, { workspace }) => {
  const questions = await db.unansweredQuestion.findMany({
    where: { workspaceId: workspace.id, status: "OPEN" },
    orderBy: [{ count: "desc" }, { lastAskedAt: "desc" }],
    take: 100,
    select: { id: true, question: true, count: true, conversationId: true, lastAskedAt: true, createdAt: true },
  });
  return json({ questions });
});
