import { db } from "@/lib/db";
import { voiceSettings } from "@/lib/voice-settings";
import { relayTwiml, twiml } from "@/server/voice/twiml";
import { fallbackTwiml, forbidden, twilioRequest, voiceBlocked } from "@/server/voice/webhook";

/**
 * Twilio calls this when a call starts:
 * - inbound: someone dialed a business's Amah Voice number (matched by "To");
 * - outbound: the "Call me" call we placed (?w=workspace&v=visitor&conv=conversation).
 */
export async function POST(req: Request) {
  const req0 = await twilioRequest(req);
  if (!req0) return forbidden();
  const p = req0.p;
  const q = new URL(req.url).searchParams;

  const ws = req0.ws;
  if (!ws) return twiml(`<Say>Sorry, this number is not in service.</Say><Hangup/>`);
  const settings = voiceSettings(ws.voice);
  // Outbound ("Call me") calls come from the business number; inbound calls are to it.
  const outbound = p.Direction?.startsWith("outbound");
  const businessNumber = outbound ? p.From : p.To;

  if (voiceBlocked(ws, settings)) return fallbackTwiml(ws, settings, businessNumber);

  const knowledgeTitles = await db.knowledgeItem.findMany({ where: { workspaceId: ws.id }, select: { title: true }, take: 25 });
  return twiml(
    relayTwiml({
      settings,
      business: ws.name,
      workspaceId: ws.id,
      callSid: p.CallSid,
      conversationId: q.get("conv") ?? undefined,
      visitorId: q.get("v") ?? undefined,
      // Brand and product words help speech recognition get names right.
      hints: [
        ws.name,
        ws.websiteUrl ? new URL(ws.websiteUrl.startsWith("http") ? ws.websiteUrl : `https://${ws.websiteUrl}`).hostname.replace(/^www\./, "") : "",
        settings.agentName,
        ...knowledgeTitles.map((k) => k.title),
      ],
      greeting: q.get("greet") ?? undefined,
    }),
  );
}
