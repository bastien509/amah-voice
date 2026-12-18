import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";
import { avatarUrl } from "@/lib/me";

const MAX_BYTES = 400 * 1024;
const Schema = z.object({ image: z.string().max(700_000) });

/** Detects the real image type from its first bytes (never trusts the declared type). */
function sniff(b: Buffer): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return null;
}

/** Saves the signed-in user's profile photo. The browser crops and shrinks it to 256×256 before upload. */
export const PUT = authed(async (req, ctx) => {
  const r = await body(req, Schema);
  if ("error" in r) return r.error;
  const m = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(r.data.image);
  if (!m) return fail("Please choose a JPG, PNG or WebP image.", 422);
  const bytes = Buffer.from(m[1], "base64");
  const type = sniff(bytes);
  if (!type) return fail("That file isn't a valid image.", 422);
  if (bytes.length > MAX_BYTES) return fail("That image is too large.", 413);
  const u = await db.user.update({ where: { id: ctx.user.id }, data: { avatar: bytes, avatarType: type, avatarAt: new Date() } });
  return json({ avatarUrl: avatarUrl(u) });
});

export const DELETE = authed(async (_req, ctx) => {
  await db.user.update({ where: { id: ctx.user.id }, data: { avatar: null, avatarType: null, avatarAt: null } });
  return json({ avatarUrl: null });
});
