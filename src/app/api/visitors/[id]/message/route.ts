import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";
import { emitVisitor, hub, postMessage } from "@/server/hub";
import { planOf } from "@/lib/plans";

// Lets an agent start a chat with a visitor who is browsing right now.
const Schema = z.object({ body: z.string().trim().min(1, "Message is empty").max(4000) });

export const POST = authed<{ id: string }>(async (req, { workspace, user }, { id }) => {
  const r = await body(req, Schema);
  if ("error" in r) return r.error;
  if (!planOf(workspace.plan).liveVisitors) return fail("Starting chats with live visitors is available on Starter and above.", 402);
  const v = await db.visitor.findFirst({ where: { id, workspaceId: workspace.id } });
  if (!v) return fail("Visitor not found", 404);
  if (!hub.live.get(workspace.id)?.has(v.id)) return fail("This visitor has left the website.", 409);
  let conv = await db.conversation.findFirst({ where: { visitorId: v.id, channel: "WEB", status: "OPEN" } });
  conv ??= await db.conversation.create({ data: { workspaceId: workspace.id, visitorId: v.id, channel: "WEB", unread: 0 } });
  await postMessage({ conversationId: conv.id, senderType: "AGENT", body: r.data.body, userId: user.id });
  emitVisitor(v.id, "open", { reason: "agent" });
  return json({ conversationId: conv.id });
});
