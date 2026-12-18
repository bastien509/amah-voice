import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";

const Schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("answer"),
    title: z.string().trim().min(2, "Add a short title").max(160),
    answer: z.string().trim().min(5, "Write the answer").max(20000),
  }),
  z.object({ action: z.literal("dismiss") }),
]);

/** Answer an unanswered question (adds it to the AI's knowledge) or dismiss it. */
export const POST = authed<{ id: string }>(async (req, { workspace }, { id }) => {
  const r = await body(req, Schema);
  if ("error" in r) return r.error;
  const q = await db.unansweredQuestion.findFirst({ where: { id, workspaceId: workspace.id } });
  if (!q) return fail("Question not found", 404);
  if (r.data.action === "answer") {
    const item = await db.knowledgeItem.create({
      data: { workspaceId: workspace.id, title: r.data.title, content: r.data.answer, source: "unanswered" },
    });
    await db.unansweredQuestion.update({ where: { id }, data: { status: "RESOLVED" } });
    return json({ ok: true, knowledgeId: item.id });
  }
  await db.unansweredQuestion.update({ where: { id }, data: { status: "DISMISSED" } });
  return json({ ok: true });
});
