import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";
import { msgDto, postMessage } from "@/server/hub";
import { saveUploads, type Attachment } from "@/server/media";

const Schema = z.object({ body: z.string().trim().min(1, "Message is empty").max(4000) });

/** An agent replies: JSON { body }, or multipart with "body" and up to 5 "files" (photos, videos, documents). */
export const POST = authed<{ id: string }>(async (req, { workspace, user }, { id }) => {
  let text: string;
  let files: Attachment[] = [];
  if ((req.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return fail("The upload didn't arrive in full. Please try again.");
    }
    text = String(form.get("body") ?? "").trim().slice(0, 4000);
    const picked = form.getAll("files").filter((f): f is File => typeof f === "object" && "arrayBuffer" in f);
    if (!text && !picked.length) return fail("Message is empty", 422);
    try {
      files = await saveUploads(workspace.id, picked);
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Couldn't save the file", 422);
    }
  } else {
    const r = await body(req, Schema);
    if ("error" in r) return r.error;
    text = r.data.body;
  }
  const c = await db.conversation.findFirst({ where: { id, workspaceId: workspace.id } });
  if (!c) return fail("Conversation not found", 404);
  if (c.status === "SOLVED") await db.conversation.update({ where: { id }, data: { status: "OPEN" } });
  const m = await postMessage({ conversationId: id, senderType: "AGENT", body: text, userId: user.id, attachments: files });
  return json({ message: msgDto({ ...m, user: { name: user.name } }) });
});
