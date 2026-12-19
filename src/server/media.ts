import { createHmac, timingSafeEqual } from "node:crypto";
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

// ---------------------------------------------------------------------------
// Signed links: let the chat widget (visitor) and WhatsApp open a file without a team login.
// ---------------------------------------------------------------------------

const mediaSecret = () => `amah-media:${process.env.JWT_SECRET || "dev-only-secret-change-me"}`;
export const signMedia = (id: string) => createHmac("sha256", mediaSecret()).update(id).digest("base64url").slice(0, 32);
export function verifyMedia(id: string, t: string | null) {
  if (!t) return false;
  const a = Buffer.from(signMedia(id));
  const b = Buffer.from(t);
  return a.length === b.length && timingSafeEqual(a, b);
}
export const publicMediaUrl = (base: string, id: string) => `${base.replace(/\/$/, "")}/api/media/${id}?t=${signMedia(id)}`;

/** What customers and agents may send in the website chat: photos, videos and everyday documents. */
const UPLOAD_OK =
  /^(image\/(jpeg|png|gif|webp|heic|heif)|video\/(mp4|webm|quicktime|3gpp)|audio\/(mpeg|mp4|ogg|webm|wav|x-m4a|aac)|application\/(pdf|zip|x-zip-compressed|msword|vnd\.openxmlformats-officedocument\.[\w.]+|vnd\.ms-excel|vnd\.ms-powerpoint)|text\/(plain|csv))$/;
export const uploadAllowed = (mime: string) => UPLOAD_OK.test((mime || "").split(";")[0].trim().toLowerCase());

/** Some browsers send no type for .heic, .docx and similar files: guess it from the name. */
const BY_EXT: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", heic: "image/heic", heif: "image/heif",
  mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", m4a: "audio/mp4", mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav",
  pdf: "application/pdf", zip: "application/zip", txt: "text/plain", csv: "text/csv", doc: "application/msword", xls: "application/vnd.ms-excel", ppt: "application/vnd.ms-powerpoint",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
export const fileType = (f: { type: string; name: string }) => (f.type && f.type !== "application/octet-stream" ? f.type : BY_EXT[f.name.split(".").pop()?.toLowerCase() ?? ""] ?? f.type);

/** Reads files from a multipart form and saves them. Throws a readable message on bad input. */
export async function saveUploads(workspaceId: string, files: File[], max = 5): Promise<Attachment[]> {
  if (files.length > max) throw new Error(`Up to ${max} files at a time.`);
  if (files.reduce((n, f) => n + f.size, 0) > 48 * 1024 * 1024) throw new Error("These files are too large together (48 MB at most). Send them one at a time.");
  for (const f of files) {
    if (f.size > MAX_MEDIA_BYTES) throw new Error(`${f.name || "This file"} is larger than 16 MB.`);
    if (!f.size) throw new Error(`${f.name || "This file"} is empty.`);
    if (!uploadAllowed(fileType(f))) throw new Error(`${f.name || "This file"}: this type of file can't be sent. Photos, videos, PDF and Office documents work.`);
  }
  const out: Attachment[] = [];
  for (const f of files) out.push(await saveMedia(workspaceId, Buffer.from(await f.arrayBuffer()), fileType(f), f.name));
  return out;
}
