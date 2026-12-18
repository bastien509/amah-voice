import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, json } from "@/lib/api";

// Mobile app registers its FCM token here to receive push notifications.
const Schema = z.object({ token: z.string().min(20).max(4096), platform: z.enum(["android", "ios", "web"]) });

export const POST = authed(async (req, { user }) => {
  const r = await body(req, Schema);
  if ("error" in r) return r.error;
  await db.device.upsert({
    where: { token: r.data.token },
    create: { token: r.data.token, platform: r.data.platform, userId: user.id },
    update: { userId: user.id, platform: r.data.platform },
  });
  return json({ ok: true });
});

export const DELETE = authed(async (req, { user }) => {
  const r = await body(req, z.object({ token: z.string() }));
  if ("error" in r) return r.error;
  await db.device.deleteMany({ where: { token: r.data.token, userId: user.id } });
  return json({ ok: true });
});
