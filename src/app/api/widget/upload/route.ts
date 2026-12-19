import { db } from "@/lib/db";
import { ingestVisitorMessage } from "@/server/hub";
import { saveUploads } from "@/server/media";

// The chat widget runs on customers' own websites, so this answers any origin (no cookies are used).
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type" };
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: CORS });

/** At most 10 files per visitor every 10 minutes. */
const recent = new Map<string, number[]>();
function allow(id: string, n: number) {
  const now = Date.now();
  const list = (recent.get(id) ?? []).filter((t) => now - t < 10 * 60_000);
  if (list.length + n > 10) return false;
  recent.set(id, [...list, ...Array(n).fill(now)]);
  if (recent.size > 5000) for (const [k, v] of recent) if (!v.some((t) => now - t < 10 * 60_000)) recent.delete(k);
  return true;
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

/** A website visitor sends a screenshot, photo, video or document in the chat. */
export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return reply({ error: "The upload didn't arrive in full. Please try again." }, 400);
  }
  const key = String(form.get("key") ?? "").slice(0, 100);
  const clientId = String(form.get("clientId") ?? "").slice(0, 100);
  const files = form.getAll("files").filter((f): f is File => typeof f === "object" && "arrayBuffer" in f);
  if (!key || !clientId || !files.length) return reply({ error: "Nothing to send." }, 400);

  const ws = await db.workspace.findUnique({ where: { publicKey: key } });
  if (!ws || ws.suspended) return reply({ error: "Chat is unavailable." }, 404);
  // Only people already seen by the chat (a real mouse, touch or key event) can send files.
  const visitor = await db.visitor.findUnique({ where: { workspaceId_clientId: { workspaceId: ws.id, clientId } } });
  if (!visitor?.verifiedAt) return reply({ error: "Please reload the page and try again." }, 403);
  if (!allow(visitor.id, files.length)) return reply({ error: "You've sent a lot of files. Please wait a few minutes." }, 429);

  try {
    const saved = await saveUploads(ws.id, files, 5);
    const caption = String(form.get("body") ?? "").trim().slice(0, 4000);
    const r = await ingestVisitorMessage({ workspace: ws, visitor, channel: "WEB", body: caption, attachments: saved });
    return reply({ ok: true, id: r?.message.id });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    return reply({ error: /16 MB|48 MB|can't be sent|empty|at a time/.test(msg) ? msg : "Couldn't send the file. Please try again." }, 422);
  }
}
