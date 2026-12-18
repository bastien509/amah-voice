import { db } from "@/lib/db";
import { isTwilioWa, verifyMetaSignature, type ChannelSettings } from "@/server/channels";

const metaWa = (w: ChannelSettings["whatsapp"]) => (w && !isTwilioWa(w) ? w : undefined);
import { channelVisitor, ingestVisitorMessage } from "@/server/hub";
import { fetchMetaMedia, saveMedia, type Attachment } from "@/server/media";

type WaMedia = { id: string; mime_type?: string; caption?: string; filename?: string };

// One Meta app webhook handles both WhatsApp Cloud API and Messenger.
// Configure in Meta for Developers: Callback URL = {APP_URL}/api/webhooks/meta,
// Verify token = META_VERIFY_TOKEN.

export async function GET(req: Request) {
  const u = new URL(req.url);
  if (u.searchParams.get("hub.mode") === "subscribe" && u.searchParams.get("hub.verify_token") === process.env.META_VERIFY_TOKEN) {
    return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

interface WaPayload {
  object: string;
  entry?: {
    id: string;
    changes?: {
      value: {
        metadata?: { phone_number_id: string };
        contacts?: { wa_id: string; profile?: { name?: string } }[];
        messages?: {
          from: string; id: string; type: string; text?: { body: string }; button?: { text: string }; interactive?: { button_reply?: { title: string }; list_reply?: { title: string } };
          image?: WaMedia; document?: WaMedia; audio?: WaMedia; video?: WaMedia; sticker?: WaMedia;
        }[];
      };
    }[];
    messaging?: { sender: { id: string }; recipient: { id: string }; message?: { mid: string; text?: string; is_echo?: boolean; attachments?: { type: string }[] } }[];
  }[];
}

export async function POST(req: Request) {
  const raw = await req.text();
  const sig = req.headers.get("x-hub-signature-256");
  let p: WaPayload;
  try {
    p = JSON.parse(raw);
  } catch {
    return new Response("ok");
  }

  try {
    if (p.object === "whatsapp_business_account") {
      for (const entry of p.entry ?? []) {
        for (const ch of entry.changes ?? []) {
          const v = ch.value;
          const phoneNumberId = v.metadata?.phone_number_id;
          if (!phoneNumberId || !v.messages?.length) continue;
          const ws = await db.workspace.findFirst({ where: { channels: { path: ["whatsapp", "phoneNumberId"], equals: phoneNumberId } } });
          if (!ws || !verifyMetaSignature(raw, sig, metaWa((ws.channels as ChannelSettings).whatsapp)?.appSecret)) continue;
          for (const m of v.messages) {
            const media = m.image ?? m.document ?? m.audio ?? m.video ?? m.sticker;
            const files: Attachment[] = [];
            let mediaFailed = false;
            if (media?.id) {
              try {
                const token = metaWa((ws.channels as ChannelSettings).whatsapp)?.accessToken ?? "";
                const f = await fetchMetaMedia(media.id, token);
                files.push(await saveMedia(ws.id, f.data, media.mime_type || f.mime, media.filename));
              } catch (e) {
                mediaFailed = true;
                console.error("[webhook:meta] media", e instanceof Error ? e.message : e);
              }
            }
            const text =
              m.text?.body ??
              m.button?.text ??
              m.interactive?.button_reply?.title ??
              m.interactive?.list_reply?.title ??
              (media ? [media.caption, mediaFailed ? `[${m.type} couldn't be downloaded — open WhatsApp to view]` : ""].filter(Boolean).join("\n") : `[${m.type} message — open WhatsApp to view]`);
            const name = v.contacts?.find((c) => c.wa_id === m.from)?.profile?.name;
            const visitor = await channelVisitor(ws, "WHATSAPP", m.from, { name, phone: `+${m.from}` });
            await ingestVisitorMessage({ workspace: ws, visitor, channel: "WHATSAPP", body: text, externalId: `wa:${m.id}`, attachments: files });
          }
        }
      }
    }

    if (p.object === "page") {
      for (const entry of p.entry ?? []) {
        const ws = await db.workspace.findFirst({ where: { channels: { path: ["messenger", "pageId"], equals: entry.id } } });
        if (!ws || !verifyMetaSignature(raw, sig, (ws.channels as ChannelSettings).messenger?.appSecret)) continue;
        for (const ev of entry.messaging ?? []) {
          if (!ev.message || ev.message.is_echo) continue;
          const text = ev.message.text ?? `[${ev.message.attachments?.[0]?.type ?? "attachment"} — open Messenger to view]`;
          const visitor = await channelVisitor(ws, "MESSENGER", ev.sender.id, {});
          await ingestVisitorMessage({ workspace: ws, visitor, channel: "MESSENGER", body: text, externalId: `fb:${ev.message.mid}` });
        }
      }
    }
  } catch (e) {
    console.error("[webhook:meta]", e);
  }
  // Always 200 so Meta doesn't disable the webhook; errors are logged.
  return new Response("ok");
}
