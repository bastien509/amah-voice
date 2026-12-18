import { db } from "@/lib/db";
import type { TwilioCreds } from "@/server/twilio";

/** A photo or file attached to a message. The bytes live in MediaFile. */
export interface Attachment {
  id: string;
  kind: "image" | "audio" | "video" | "file";
  mime: string;
  name: string | null;
  size: number;
}

export const MAX_MEDIA_BYTES = 16 * 1024 * 1024;
const GRAPH = "https://graph.facebook.com/v23.0";

export function mediaKind(mime: string): Attachment["kind"] {
  const k = mime.split("/")[0];
  return k === "image" || k === "audio" || k === "video" ? k : "file";
}

/** Short text for previews and push notifications: "📷 Photo", "📄 receipt.pdf"… */
export function attachmentLabel(a: Pick<Attachment, "kind" | "name">) {
  if (a.kind === "image") return "📷 Photo";
  if (a.kind === "audio") return "🎤 Voice message";
  if (a.kind === "video") return "🎬 Video";
  return `📄 ${a.name || "File"}`;
}

export async function saveMedia(workspaceId: string, data: Buffer, mime: string, name?: string | null): Promise<Attachment> {
  const clean = (mime || "application/octet-stream").split(";")[0].trim().toLowerCase();
  const f = await db.mediaFile.create({
    data: { workspaceId, mime: clean, name: name?.slice(0, 200) || null, size: data.length, data: new Uint8Array(data) },
    select: { id: true, mime: true, name: true, size: true },
  });
  return { id: f.id, kind: mediaKind(f.mime), mime: f.mime, name: f.name, size: f.size };
}

async function readCapped(res: Response): Promise<Buffer> {
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > MAX_MEDIA_BYTES) throw new Error("file too large");
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_MEDIA_BYTES) throw new Error("file too large");
  return buf;
}

/** Downloads a Twilio media URL (WhatsApp photo, PDF…). Twilio redirects to its CDN. */
export async function fetchTwilioMedia(url: string, c: TwilioCreds) {
  const u = new URL(url);
  if (u.protocol !== "https:" || !u.hostname.endsWith(".twilio.com")) throw new Error("not a Twilio media URL");
  const res = await fetch(u, { headers: { authorization: `Basic ${Buffer.from(`${c.sid}:${c.token}`).toString("base64")}` } });
  if (!res.ok) throw new Error(`Twilio media ${res.status}`);
  return { data: await readCapped(res), mime: res.headers.get("content-type") ?? "application/octet-stream" };
}

/** Downloads a WhatsApp Cloud API media id (two steps: get a short-lived URL, then the bytes). */
export async function fetchMetaMedia(mediaId: string, token: string) {
  const meta = await fetch(`${GRAPH}/${encodeURIComponent(mediaId)}`, { headers: { authorization: `Bearer ${token}` } });
  if (!meta.ok) throw new Error(`Meta media ${meta.status}`);
  const info = (await meta.json()) as { url?: string; mime_type?: string };
  if (!info.url) throw new Error("Meta media has no URL");
  const res = await fetch(info.url, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Meta media download ${res.status}`);
  return { data: await readCapped(res), mime: info.mime_type ?? res.headers.get("content-type") ?? "application/octet-stream" };
}

/** Types the AI can read: photos (receipts, screenshots) and PDFs. */
const AI_IMAGE = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);
export const aiReadable = (mime: string) => AI_IMAGE.has(mime) || mime === "application/pdf";

/** Loads attachments as Claude content blocks (at most 3, 5 MB each). */
export async function aiBlocks(attachments: Attachment[]) {
  const out: (
    | { type: "image"; source: { type: "base64"; media_type: "image/jpeg" | "image/png" | "image/gif" | "image/webp"; data: string } }
    | { type: "document"; source: { type: "base64"; media_type: "application/pdf"; data: string } }
  )[] = [];
  for (const a of attachments.filter((x) => aiReadable(x.mime) && x.size <= 5 * 1024 * 1024).slice(0, 3)) {
    const f = await db.mediaFile.findUnique({ where: { id: a.id }, select: { data: true, mime: true } });
    if (!f) continue;
    const data = Buffer.from(f.data).toString("base64");
    if (f.mime === "application/pdf") out.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data } });
    else out.push({ type: "image", source: { type: "base64", media_type: f.mime as "image/jpeg", data } });
  }
  return out;
}
