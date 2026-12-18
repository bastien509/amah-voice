import { db } from "@/lib/db";

/** Public profile photo (shown to teammates and, later, to visitors in the chat). Cached forever: the URL changes with each upload. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await db.user.findUnique({ where: { id }, select: { avatar: true, avatarType: true } });
  if (!u?.avatar || !u.avatarType) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(u.avatar), {
    headers: {
      "content-type": u.avatarType,
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'",
    },
  });
}
