import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { verifyMedia } from "@/server/media";

/** Types safe to show in the browser; anything else (SVG, HTML…) is downloaded. */
const INLINE = /^(image\/(jpeg|png|gif|webp|heic|heif)|application\/pdf|audio\/[\w.+-]+|video\/[\w.+-]+)$/;

/**
 * A photo or file sent in a conversation. Members of the workspace open it with their login;
 * the chat widget and WhatsApp open it with the signed link (?t=…) that comes with the message.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const signed = verifyMedia(id, new URL(req.url).searchParams.get("t"));
  const m = signed ? null : await requireMember(req);
  if (!signed && !m) return new Response("Unauthorized", { status: 401 });
  const f = await db.mediaFile.findUnique({ where: { id } });
  if (!f || (m && f.workspaceId !== m.workspace.id)) return new Response("Not found", { status: 404 });

  const inline = INLINE.test(f.mime);
  const ext = f.mime.split("/")[1]?.replace(/[^a-z0-9]/gi, "").slice(0, 5) || "bin";
  const name = (f.name || `file-${f.id.slice(-6)}.${ext}`).replace(/["\r\n\\]/g, "");
  const data = new Uint8Array(f.data);

  // Video players ask for byte ranges (Safari needs them to play at all).
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  let body = data;
  let status = 200;
  const extra: Record<string, string> = {};
  if (range && (range[1] || range[2])) {
    const size = data.length;
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(size - 1, end);
    if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    body = data.subarray(start, end + 1);
    status = 206;
    extra["content-range"] = `bytes ${start}-${end}/${size}`;
  }

  return new Response(body, {
    status,
    headers: {
      "content-type": inline ? f.mime : "application/octet-stream",
      "content-length": String(body.length),
      "accept-ranges": "bytes",
      "content-disposition": `${inline ? "inline" : "attachment"}; filename="${name}"`,
      "cache-control": "private, max-age=86400",
      "x-content-type-options": "nosniff",
      // The widget shows these files on customers' own websites.
      "cross-origin-resource-policy": "cross-origin",
      // Chrome's PDF viewer refuses sandboxed documents; images, audio and video get the sandbox.
      ...(f.mime === "application/pdf" ? {} : { "content-security-policy": "default-src 'none'; img-src 'self'; media-src 'self'; sandbox" }),
      ...extra,
    },
  });
}
