import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";

/** Types safe to show in the browser; anything else (SVG, HTML…) is downloaded. */
const INLINE = /^(image\/(jpeg|png|gif|webp|heic|heif)|application\/pdf|audio\/[\w.+-]+|video\/[\w.+-]+)$/;

/** A photo or file a customer sent. Only members of the workspace can open it. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const m = await requireMember(req);
  if (!m) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const f = await db.mediaFile.findUnique({ where: { id } });
  if (!f || f.workspaceId !== m.workspace.id) return new Response("Not found", { status: 404 });

  const inline = INLINE.test(f.mime);
  const ext = f.mime.split("/")[1]?.replace(/[^a-z0-9]/gi, "").slice(0, 5) || "bin";
  const name = (f.name || `file-${f.id.slice(-6)}.${ext}`).replace(/["\r\n\\]/g, "");
  return new Response(new Uint8Array(f.data), {
    headers: {
      "content-type": inline ? f.mime : "application/octet-stream",
      "content-length": String(f.size),
      "content-disposition": `${inline ? "inline" : "attachment"}; filename="${name}"`,
      "cache-control": "private, max-age=86400",
      "x-content-type-options": "nosniff",
      // Chrome's PDF viewer refuses sandboxed documents; images, audio and video get the sandbox.
      ...(f.mime === "application/pdf" ? {} : { "content-security-policy": "default-src 'none'; img-src 'self'; media-src 'self'; sandbox" }),
    },
  });
}
