import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";
import { aiConfigured, aiReply } from "@/server/ai";

// Playground: runs the AI agent against a throw-away conversation so the owner
// can check answers before turning it on for visitors.
const Schema = z.object({ message: z.string().trim().min(1).max(1000) });

export const POST = authed(async (req, { workspace }) => {
  const r = await body(req, Schema);
  if ("error" in r) return r.error;
  if (!aiConfigured()) return fail("The AI service isn't configured on the server yet.", 503);

  const visitor = await db.visitor.upsert({
    where: { workspaceId_clientId: { workspaceId: workspace.id, clientId: "playground-preview" } },
    create: { workspaceId: workspace.id, clientId: "playground-preview", name: "Playground" },
    update: {},
  });
  const conv = await db.conversation.create({
    data: { workspaceId: workspace.id, visitorId: visitor.id, status: "SOLVED", messages: { create: { senderType: "VISITOR", body: r.data.message } } },
  });
  try {
    const out = await aiReply(conv.id);
    if (!out) return fail("The AI didn't return an answer. Please try again.", 502);
    return json(out);
  } finally {
    await db.conversation.delete({ where: { id: conv.id } }).catch(() => {});
  }
});
