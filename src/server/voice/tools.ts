import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { db } from "@/lib/db";
import type { VoiceSettings } from "@/lib/voice-settings";
import { isTwilioWa, sendWhatsApp, type ChannelSettings } from "@/server/channels";
import { setting } from "@/server/config";
import { emitAgents, visitorDto } from "@/server/hub";
import { pushToWorkspace } from "@/server/push";
import { sendTwilioTemplate, sendTwilioWhatsApp, twilioErrorText, TwilioError } from "@/server/twilio";
import type { VoiceSession } from "./session";
import { createPaymentLink, money, showCard } from "@/server/payments";

export interface ToolContext {
  session: VoiceSession;
}

/** Tools the phone agent can use. Only offered when they can actually work for this business. */
export interface ToolOptions {
  /** The caller is on the business's website right now (a "Call me" call), so cards reach their screen. */
  onWebsite: boolean;
  /** A payment account is connected and the owner allows payment links. */
  payments: boolean;
}

export function VOICE_TOOLS(s: VoiceSettings, o: ToolOptions = { onWebsite: false, payments: false }): Anthropic.Tool[] {
  const tools: Anthropic.Tool[] = [
    {
      name: "create_request",
      description:
        "Record an order, booking, quote request or callback request for the team, after confirming the details with the caller. The team sees it immediately.",
      input_schema: {
        type: "object",
        properties: {
          kind: { type: "string", enum: ["order", "booking", "quote", "callback", "other"] },
          details: { type: "string", description: "Everything the team needs: items, quantities, date and time, address, budget…" },
          customer_name: { type: "string" },
          preferred_time: { type: "string", description: "When the customer wants it or wants to be called, in their words." },
        },
        required: ["kind", "details"],
      },
    },
    {
      name: "take_message",
      description: "Leave a message for the team when the caller needs a person who isn't available, or asks to leave a message.",
      input_schema: {
        type: "object",
        properties: {
          message: { type: "string" },
          customer_name: { type: "string" },
          callback_number: { type: "string", description: "Only if different from the number they're calling from." },
          urgent: { type: "boolean" },
        },
        required: ["message"],
      },
    },
    {
      name: "save_contact",
      description: "Save the caller's name and/or email once they've told you, so the team knows who called.",
      input_schema: {
        type: "object",
        properties: { name: { type: "string" }, email: { type: "string" } },
      },
    },
    {
      name: "end_call",
      description: "Hang up after you've said goodbye and the caller has nothing else.",
      input_schema: { type: "object", properties: { reason: { type: "string" } } },
    },
  ];
  if (s.transferTo) {
    tools.push({
      name: "transfer_to_human",
      description: "Connect the caller to a person on the team. Tell the caller you're connecting them before using this.",
      input_schema: {
        type: "object",
        properties: {
          reason: { type: "string" },
          summary: { type: "string", description: "One sentence the team member hears before taking the call: who it is and what they need." },
        },
        required: ["summary"],
      },
    });
  }
  if (o.onWebsite) {
    tools.push({
      name: "show_on_screen",
      description:
        "Show a card in the chat window on the caller's screen while you talk: a product, a plan, a price or a page, with an optional button to open a page of the business website. Use it whenever seeing something helps the caller decide. Tell them to look at their screen.",
      input_schema: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short title, e.g. the product or plan name." },
          subtitle: { type: "string", description: "One short line under the title." },
          details: { type: "array", items: { type: "string" }, description: "Up to 5 short points (features, what's included)." },
          price: { type: "string", description: "Price exactly as in the business knowledge, e.g. '$12.99 / month'." },
          button_label: { type: "string", description: "e.g. 'See plans', 'Open the video studio'." },
          url: { type: "string", description: "Full https URL on the business website for the button." },
        },
        required: ["title"],
      },
    });
  }
  if (o.payments) {
    tools.push({
      name: "create_payment_link",
      description:
        "Create an invoice with a secure PayPal 'Pay now' link for the items the caller wants to buy. Only after the caller confirmed the exact items, quantities and total. Use only prices from the business knowledge. The link appears on their screen if they're on the website, and can be sent on WhatsApp.",
      input_schema: {
        type: "object",
        properties: {
          title: { type: "string", description: "What they're paying for, e.g. 'Petiht Pro — Welcome to Petiht (1 month)'." },
          items: {
            type: "array",
            items: {
              type: "object",
              properties: { name: { type: "string" }, quantity: { type: "integer", minimum: 1 }, unit_price: { type: "number", description: "Price of one unit, e.g. 12.99" } },
              required: ["name", "quantity", "unit_price"],
            },
          },
          currency: { type: "string", description: "ISO code, default USD." },
          send_on_whatsapp: { type: "boolean", description: "Also text the link to the caller on WhatsApp." },
        },
        required: ["title", "items"],
      },
    });
  }
  if (s.whatsappFollowup) {
    tools.push({
      name: "send_whatsapp",
      description:
        "Text the caller on WhatsApp during the call: a recap, an address, a link, an order summary. Only after the caller agreed. Keep it short and useful.",
      input_schema: {
        type: "object",
        properties: {
          message: { type: "string", description: "The WhatsApp message. Plain text, links allowed." },
          include_payment_link: { type: "boolean", description: "Add the payment link created on this call to the message. Use it whenever the message is about paying." },
        },
        required: ["message"],
      },
    });
  }
  return tools;
}

const CreateRequest = z.object({
  kind: z.enum(["order", "booking", "quote", "callback", "other"]),
  details: z.string().min(1).max(2000),
  customer_name: z.string().max(120).optional(),
  preferred_time: z.string().max(200).optional(),
});
const TakeMessage = z.object({
  message: z.string().min(1).max(2000),
  customer_name: z.string().max(120).optional(),
  callback_number: z.string().max(40).optional(),
  urgent: z.boolean().optional(),
});
const SaveContact = z.object({ name: z.string().max(120).optional(), email: z.string().email().max(200).optional() });
const Transfer = z.object({ reason: z.string().max(300).optional(), summary: z.string().min(1).max(400) });
const SendWa = z.object({ message: z.string().min(1).max(1200), include_payment_link: z.boolean().optional() });
const EndCall = z.object({ reason: z.string().max(200).optional() });
const ShowCard = z.object({
  title: z.string().min(1).max(80),
  subtitle: z.string().max(140).optional(),
  details: z.array(z.string().max(120)).max(6).optional(),
  price: z.string().max(40).optional(),
  button_label: z.string().max(40).optional(),
  url: z.string().url().max(500).optional(),
});
const PayLink = z.object({
  title: z.string().min(2).max(120),
  items: z.array(z.object({ name: z.string().min(1).max(120), quantity: z.number().int().min(1).max(100), unit_price: z.number().positive().max(100000) })).min(1).max(20),
  currency: z.string().regex(/^[A-Za-z]{3}$/).optional(),
  send_on_whatsapp: z.boolean().optional(),
});

const KIND_LABEL = { order: "🛒 Order", booking: "📅 Booking request", quote: "💬 Quote request", callback: "📞 Callback request", other: "📝 Request" };

const ok = (id: string, content: string): Anthropic.ToolResultBlockParam => ({ type: "tool_result", tool_use_id: id, content });
const err = (id: string, content: string): Anthropic.ToolResultBlockParam => ({ type: "tool_result", tool_use_id: id, content, is_error: true });

export async function runTool({ session }: ToolContext, use: Anthropic.ToolUseBlock): Promise<Anthropic.ToolResultBlockParam> {
  const ws = session.workspace;
  try {
    switch (use.name) {
      case "create_request": {
        const p = CreateRequest.safeParse(use.input);
        if (!p.success) return err(use.id, "Missing details: confirm what the customer wants, then try again.");
        if (p.data.customer_name) await saveName(session, p.data.customer_name);
        const lines = [`${KIND_LABEL[p.data.kind]} by phone`, p.data.details, p.data.preferred_time ? `When: ${p.data.preferred_time}` : ""].filter(Boolean);
        await session.note(lines.join("\n"));
        session.outcome = p.data.kind;
        void pushToWorkspace(ws.id, {
          title: `${KIND_LABEL[p.data.kind]} from a call`,
          body: `${p.data.customer_name ?? callerNumber(session)}: ${p.data.details.slice(0, 120)}`,
          data: { type: "conversation", conversationId: session.conversation.id },
        });
        return ok(use.id, "Saved. The team has been notified. Tell the caller what happens next.");
      }
      case "take_message": {
        const p = TakeMessage.safeParse(use.input);
        if (!p.success) return err(use.id, "Ask the caller what message to leave.");
        if (p.data.customer_name) await saveName(session, p.data.customer_name);
        await session.note(
          [`${p.data.urgent ? "🔴 Urgent message" : "✉️ Message"} from the caller`, p.data.message, p.data.callback_number ? `Call back on: ${p.data.callback_number}` : ""]
            .filter(Boolean)
            .join("\n"),
        );
        session.outcome = "message";
        void pushToWorkspace(ws.id, {
          title: `${p.data.urgent ? "🔴 Urgent: " : ""}message from ${p.data.customer_name ?? callerNumber(session)}`,
          body: p.data.message.slice(0, 160),
          data: { type: "conversation", conversationId: session.conversation.id },
        });
        return ok(use.id, "Message saved and the team was notified. Reassure the caller someone will get back to them.");
      }
      case "save_contact": {
        const p = SaveContact.safeParse(use.input);
        if (!p.success) return err(use.id, "That email doesn't look valid; ask the caller to spell it.");
        const v = await db.visitor.update({
          where: { id: session.visitor.id },
          data: { ...(p.data.name ? { name: p.data.name } : {}), ...(p.data.email ? { email: p.data.email.toLowerCase() } : {}) },
        });
        session.visitor = v;
        emitAgents(ws.id, "visitor:update", visitorDto(v));
        return ok(use.id, "Saved.");
      }
      case "transfer_to_human": {
        const p = Transfer.safeParse(use.input);
        if (!p.success || !session.settings.transferTo) return err(use.id, "Transfer isn't available. Offer to take a message instead.");
        await session.note(`↪️ Transferring the caller to ${session.settings.transferTo}\n${p.data.summary}`);
        session.outcome = "transferred";
        session.endSoon({ action: "transfer", summary: p.data.summary, reason: p.data.reason ?? "" }, session.turn?.spoken ?? "");
        return ok(use.id, "Transfer started. Don't say anything else.");
      }
      case "send_whatsapp": {
        const p = SendWa.safeParse(use.input);
        if (!p.success) return err(use.id, "The message was empty.");
        const message = withPaymentLink(p.data.message, session.paymentLink, p.data.include_payment_link);
        const r = await sendWhatsAppToCaller(session, message);
        return r.ok
          ? ok(use.id, `Sent on WhatsApp${message !== p.data.message ? " with the payment link" : ""}. Tell the caller it's on its way.`)
          : err(use.id, r.reason);
      }
      case "show_on_screen": {
        const p = ShowCard.safeParse(use.input);
        if (!p.success) return err(use.id, "Give the card a short title.");
        let button: { label: string; url: string } | undefined;
        if (p.data.url) {
          if (!sameSite(p.data.url, s(session))) return err(use.id, "Buttons can only open pages of the business website. Show the card without a link.");
          button = { label: p.data.button_label || "Open", url: p.data.url };
        }
        await showCard({
          workspaceId: ws.id,
          conversationId: session.conversation.id,
          card: { kind: "info", title: p.data.title, subtitle: p.data.subtitle, lines: p.data.details?.map((d) => ({ label: d, value: "" })), price: p.data.price, button },
          summary: `📲 Shown on screen: ${p.data.title}${p.data.price ? ` — ${p.data.price}` : ""}${button ? `\n${button.url}` : ""}`,
        });
        return ok(use.id, "It's on their screen now, in the chat window. Mention it naturally.");
      }
      case "create_payment_link": {
        const p = PayLink.safeParse(use.input);
        if (!p.success) return err(use.id, "List each item with a quantity and a unit price from the business knowledge.");
        const total = p.data.items.reduce((sum, i) => sum + i.quantity * i.unit_price, 0);
        if (total > session.settings.maxPaymentAmount) {
          return err(use.id, `That total is above what you can bill by phone (${session.settings.maxPaymentAmount}). Offer to have the team follow up, and take a message.`);
        }
        const link = await createPaymentLink({
          workspace: ws,
          conversationId: session.conversation.id,
          title: p.data.title,
          items: p.data.items.map((i) => ({ name: i.name, quantity: i.quantity, unitPrice: i.unit_price })),
          currency: p.data.currency,
          createdBy: "voice",
        });
        session.outcome = "order";
        session.paymentLink = { number: link.number, url: link.url, title: p.data.title, total: money(link.amount, link.currency) };
        const onScreen = session.isOnWebsite();
        let wa = "";
        if (p.data.send_on_whatsapp && session.settings.whatsappFollowup) {
          const r = await sendWhatsAppToCaller(session, `${ws.name}: here's your secure payment link for ${p.data.title} (${money(link.amount, link.currency)}): ${link.url}`);
          wa = r.ok ? " It was also sent on WhatsApp." : ` WhatsApp didn't work (${r.reason}).`;
        }
        return ok(
          use.id,
          `Payment link created: invoice #${link.number}, total ${money(link.amount, link.currency)}.${onScreen ? " A 'Pay now' card is on their screen in the chat window." : ""}${wa} Link (for WhatsApp only, never read it out loud): ${link.url}. Tell the caller where to find it. If they want it on WhatsApp later, use send_whatsapp with include_payment_link. You'll be told when the payment arrives.`,
        );
      }
      case "end_call": {
        EndCall.parse(use.input ?? {});
        session.endSoon({ action: "hangup" }, session.turn?.spoken ?? "");
        return ok(use.id, "Hanging up.");
      }
    }
    return err(use.id, "Unknown tool.");
  } catch (e) {
    console.error("[voice tool]", use.name, e);
    return err(use.id, "That didn't work. Apologize briefly and offer to take a message instead.");
  }
}

const s = (session: VoiceSession) => session.workspace.websiteUrl ?? "";

const PAY_WORDS = /\b(pay|paid|payment|invoice|checkout|link|pa[yi]er|paiement|facture|lien|pago|pagar|factura|enlace|pagamento|fatura)\b/i;

/**
 * A WhatsApp message about paying must carry the real link: the model sometimes writes
 * "here is your payment link" without it. Adds it when asked, or when the message talks
 * about paying and doesn't already contain it.
 */
export function withPaymentLink(message: string, link: { number: number; url: string; total: string } | null, include?: boolean) {
  if (!link || message.includes(link.url)) return message;
  if (!include && !PAY_WORDS.test(message) && !message.includes(`#${link.number}`)) return message;
  return `${message.trimEnd()}\n\nPay securely (invoice #${link.number}, ${link.total}): ${link.url}`;
}

/** Card buttons may only open the business's own website (or its subdomains). */
export function sameSite(url: string, website: string) {
  try {
    const u = new URL(url);
    const site = new URL(website.startsWith("http") ? website : `https://${website}`).hostname.replace(/^www\./, "");
    const host = u.hostname.replace(/^www\./, "");
    return u.protocol === "https:" && (host === site || host.endsWith(`.${site}`));
  } catch {
    return false;
  }
}

function callerNumber(s: VoiceSession) {
  return s.direction === "outbound" ? s.to : s.from;
}

async function saveName(s: VoiceSession, name: string) {
  if (s.visitor.name) return;
  s.visitor = await db.visitor.update({ where: { id: s.visitor.id }, data: { name } });
  emitAgents(s.workspace.id, "visitor:update", visitorDto(s.visitor));
}

/**
 * WhatsApp to the caller's number. Inside WhatsApp's 24-hour window any text can be sent;
 * outside it, only an approved template (configured by the platform admin) is allowed.
 */
async function sendWhatsAppToCaller(s: VoiceSession, message: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  const ch = (s.workspace.channels ?? {}) as ChannelSettings;
  const wa = ch.whatsapp;
  if (!wa?.connected) return { ok: false, reason: "This business hasn't connected WhatsApp. Offer to take a message or give the details out loud." };
  const to = callerNumber(s).replace(/\D/g, "");
  if (to.length < 8) return { ok: false, reason: "The caller's number is hidden, so WhatsApp isn't possible. Give the details out loud." };

  const contact = await db.visitor.findUnique({ where: { workspaceId_clientId: { workspaceId: s.workspace.id, clientId: `whatsapp:${to}` } } });
  const lastIn = contact
    ? await db.message.findFirst({ where: { senderType: "VISITOR", conversation: { visitorId: contact.id } }, orderBy: { createdAt: "desc" }, select: { createdAt: true } })
    : null;
  const inWindow = Boolean(lastIn && Date.now() - lastIn.createdAt.getTime() < 23.5 * 3600_000);

  try {
    if (inWindow) {
      if (isTwilioWa(wa)) await sendTwilioWhatsApp(wa.from, to, message);
      else await sendWhatsApp(wa, to, message);
    } else {
      const template = setting("TWILIO_WA_FOLLOWUP_TEMPLATE");
      if (!template || !isTwilioWa(wa)) {
        return { ok: false, reason: "WhatsApp only allows this after the customer has messaged the business. Read the details out loud, or offer to take a message." };
      }
      await sendTwilioTemplate(wa.from, to, template, { "1": s.workspace.name, "2": message.slice(0, 900) });
    }
  } catch (e) {
    const why = e instanceof TwilioError ? twilioErrorText(e.code, e.message) : e instanceof Error ? e.message : "unknown error";
    return { ok: false, reason: `WhatsApp didn't accept it (${why}). Give the details out loud instead.` };
  }
  await s.note(`📲 Sent on WhatsApp during the call:\n${message}`);
  return { ok: true };
}
