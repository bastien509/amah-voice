import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, json } from "@/lib/api";
import { widgetSettings } from "@/lib/widget-settings";

const Placement = z.object({
  display: z.boolean(),
  position: z.enum(["right", "left"]),
  size: z.enum(["small", "medium", "large"]),
  offsetX: z.number().int().min(0).max(400),
  offsetY: z.number().int().min(0).max(400),
  buttonType: z.enum(["corner", "sidebar"]),
});

const Schema = z.object({
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a valid color").optional(),
  title: z.string().trim().min(1).max(60).optional(),
  subtitle: z.string().trim().max(140).optional(),
  greeting: z.string().trim().max(300).optional(),
  launcherText: z.string().trim().max(40).optional(),
  askEmail: z.enum(["never", "after_first_message"]).optional(),
  offlineMessage: z.string().trim().max(300).optional(),
  notifyNewVisitors: z.boolean().optional(),
  whatsapp: z.object({ show: z.boolean(), message: z.string().trim().max(300) }).optional(),
  desktop: Placement.optional(),
  mobile: Placement.optional(),
  pages: z
    .object({
      mode: z.enum(["all", "hide", "only"]),
      patterns: z
        .array(z.string().trim().min(1).max(300).regex(/^[^\s<>"']+$/, "Page addresses can't contain spaces or quotes"))
        .max(50, "Up to 50 page rules"),
    })
    .optional(),
});

export const GET = authed(async (_req, { workspace }) => json({ widget: widgetSettings(workspace.widget) }));

export const PATCH = authed(async (req, { workspace }) => {
  const r = await body(req, Schema);
  if ("error" in r) return r.error;
  const merged = { ...widgetSettings(workspace.widget), ...r.data };
  delete merged.position; // replaced by desktop/mobile placement
  const widget = widgetSettings(merged);
  await db.workspace.update({ where: { id: workspace.id }, data: { widget: widget as object } });
  return json({ widget });
});
