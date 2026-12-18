import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";
import { msgDto, postMessage } from "@/server/hub";

const Schema = z.object({ body: z.string().trim().min(1, "Message is empty").max(4000) });

export const POST = authed<{ id: string }>(async (req, { workspace, user }, { id }) => {
  const r = await body(req, Schema);
  if ("error" in r) return r.error;
  const c = await db.conversation.findFirst({ where: { id, workspaceId: workspace.id } });
  if (!c) return fail("Conversation not found", 404);
  if (c.status === "SOLVED") await db.conversation.update({ where: { id }, data: { status: "OPEN" } });
  const m = await postMessage({ conversationId: id, senderType: "AGENT", body: r.data.body, userId: user.id });
  return json({ message: msgDto({ ...m, user: { name: user.name } }) });
});
