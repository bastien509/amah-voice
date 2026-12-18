import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, json } from "@/lib/api";
import { aiConfigured, type AiSettings } from "@/server/ai";

const Schema = z.object({
  enabled: z.boolean().optional(),
  mode: z.enum(["always", "offline"]).optional(),
  name: z.string().trim().min(1).max(60).optional(),
  tone: z.string().trim().max(120).optional(),
  instructions: z.string().max(4000).optional(),
});

export const GET = authed(async (_req, { workspace }) => {
  const knowledge = await db.knowledgeItem.findMany({
    where: { workspaceId: workspace.id },
    orderBy: { createdAt: "desc" },
    select: { id: true, title: true, content: true, source: true, createdAt: true },
  });
  return json({ ai: (workspace.ai ?? {}) as AiSettings, knowledge, configured: aiConfigured() });
});

export const PATCH = authed(async (req, { workspace }) => {
  const r = await body(req, Schema);
  if ("error" in r) return r.error;
  const ai = { ...((workspace.ai ?? {}) as AiSettings), ...r.data };
  await db.workspace.update({ where: { id: workspace.id }, data: { ai } });
  return json({ ai });
});
