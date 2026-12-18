import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, json } from "@/lib/api";

// Mobile app unregisters its push token on sign-out.
export const POST = authed(async (req, { user }) => {
  const r = await body(req, z.object({ token: z.string().min(20).max(4096) }));
  if ("error" in r) return r.error;
  await db.device.deleteMany({ where: { token: r.data.token, userId: user.id } });
  return json({ ok: true });
});
