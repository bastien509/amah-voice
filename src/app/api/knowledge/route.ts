import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, json } from "@/lib/api";

const Schema = z.object({
  title: z.string().trim().min(2, "Add a short title").max(160),
  content: z.string().trim().min(5, "Add the answer or information").max(20000),
});

export const POST = authed(async (req, { workspace }) => {
  const r = await body(req, Schema);
  if ("error" in r) return r.error;
  const item = await db.knowledgeItem.create({ data: { ...r.data, workspaceId: workspace.id } });
  return json({ item });
});
