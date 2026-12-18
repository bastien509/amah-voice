import { db } from "@/lib/db";
import { normalizeQuestion } from "@/lib/normalize-question";
import { emitAgents } from "./hub";

/** Records a question the AI agent couldn't answer from the knowledge base. */
export async function recordUnanswered(workspaceId: string, question: string, conversationId?: string) {
  const text = question.trim().slice(0, 1000);
  const normalized = normalizeQuestion(text);
  if (normalized.length < 6) return; // "hi", "ok"…
  const existing = await db.unansweredQuestion.findUnique({ where: { workspaceId_normalized: { workspaceId, normalized } } });
  if (existing) {
    await db.unansweredQuestion.update({
      where: { id: existing.id },
      data: {
        count: { increment: 1 },
        lastAskedAt: new Date(),
        conversationId: conversationId ?? existing.conversationId,
        // Answered before but the AI still can't use it: bring it back. Dismissed stays dismissed.
        ...(existing.status === "RESOLVED" ? { status: "OPEN" } : {}),
      },
    });
  } else {
    await db.unansweredQuestion.create({ data: { workspaceId, question: text, normalized, conversationId } });
  }
  const open = await db.unansweredQuestion.count({ where: { workspaceId, status: "OPEN" } });
  emitAgents(workspaceId, "unanswered:count", { open });
}
