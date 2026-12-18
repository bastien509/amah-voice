import { db } from "@/lib/db";
import { isTwilioWa, type ChannelSettings } from "@/server/channels";
import { channelVisitor, emitAgents, ingestVisitorMessage } from "@/server/hub";
import { fetchTwilioMedia, saveMedia, type Attachment } from "@/server/media";
import { normalizePhone, platformTwilio, twilioErrorText, verifyTwilioSignature } from "@/server/twilio";

const EMPTY_TWIML = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';
const twiml = () => new Response(EMPTY_TWIML, { headers: { "content-type": "text/xml" } });

/** Finds the workspace that owns this WhatsApp sender number. */
async function workspaceFor(number: string | null) {
  if (!number) return null;
  const ws = await db.workspace.findFirst({ where: { channels: { path: ["whatsapp", "from"], equals: number } } });
  return ws && isTwilioWa((ws.channels as ChannelSettings).whatsapp) && !ws.suspended ? ws : null;
}

/**
 * Twilio WhatsApp webhook: incoming messages (To = the business's number) and delivery
 * status updates for messages we sent (From = the business's number).
 */
export async function POST(req: Request) {
  const params = Object.fromEntries(new URLSearchParams(await req.text())) as Record<string, string>;
  if (!verifyTwilioSignature(params, req.headers.get("x-twilio-signature"))) return new Response("Invalid signature", { status: 403 });

  try {
    // Delivery status for a message an agent or the AI sent.
    if (params.MessageStatus && !params.Body && params.SmsStatus !== "received") {
      if (params.MessageStatus === "failed" || params.MessageStatus === "undelivered") {
        const ws = await workspaceFor(normalizePhone(params.From ?? ""));
        if (ws) {
          const text = twilioErrorText(params.ErrorCode, "WhatsApp couldn't deliver this message.");
          emitAgents(ws.id, "toast", { kind: "error", text: `Not delivered on WhatsApp: ${text}` });
        }
        console.warn("[twilio] delivery failed", params.ErrorCode, params.MessageSid);
      }
      return twiml();
    }

    const ws = await workspaceFor(normalizePhone(params.To ?? ""));
    const from = normalizePhone(params.From ?? "");
    if (!ws || !from || !params.MessageSid) return twiml();

    // Photos, PDFs, voice notes: download them now (Twilio's links need our credentials).
    const files: Attachment[] = [];
    let failed = 0;
    const creds = platformTwilio();
    for (let i = 0; i < Math.min(Number(params.NumMedia ?? 0), 5); i++) {
      const url = params[`MediaUrl${i}`];
      if (!url || !creds) {
        failed++;
        continue;
      }
      try {
        const f = await fetchTwilioMedia(url, creds);
        files.push(await saveMedia(ws.id, f.data, params[`MediaContentType${i}`] || f.mime));
      } catch (e) {
        failed++;
        console.error("[webhook:twilio] media", e instanceof Error ? e.message : e);
      }
    }
    const location = params.Latitude ? `[Location shared: https://maps.google.com/?q=${params.Latitude},${params.Longitude}]` : "";
    const missing = failed ? `[${failed} file${failed > 1 ? "s" : ""} couldn't be downloaded — open WhatsApp to view]` : "";
    const body = [params.Body?.trim(), location, missing].filter(Boolean).join("\n") || (files.length ? "" : "[Message received on WhatsApp]");

    const visitor = await channelVisitor(ws, "WHATSAPP", from.slice(1), { name: params.ProfileName || undefined, phone: from });
    await ingestVisitorMessage({ workspace: ws, visitor, channel: "WHATSAPP", body, externalId: `tw:${params.MessageSid}`, attachments: files });
  } catch (e) {
    console.error("[webhook:twilio]", e);
  }
  return twiml();
}
