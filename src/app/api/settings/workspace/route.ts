import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, json } from "@/lib/api";

const Schema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  websiteUrl: z.string().trim().url("Enter a full URL, like https://example.com").max(200).optional().or(z.literal("")),
});

export const PATCH = authed(
  async (req, { workspace }) => {
    const r = await body(req, Schema);
    if ("error" in r) return r.error;
    const ws = await db.workspace.update({
      where: { id: workspace.id },
      data: { name: r.data.name, websiteUrl: r.data.websiteUrl === "" ? null : r.data.websiteUrl },
    });
    return json({ workspace: { name: ws.name, websiteUrl: ws.websiteUrl } });
  },
  { ownerOnly: true },
);
