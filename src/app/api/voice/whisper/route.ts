import { twiml, xml } from "@/server/voice/twiml";
import { forbidden, twilioRequest } from "@/server/voice/webhook";

/** Played only to the team member answering a transfer, before the caller is connected. */
export async function POST(req: Request) {
  if (!(await twilioRequest(req))) return forbidden();
  const q = new URL(req.url).searchParams;
  const summary = q.get("s") || "A caller asked to speak with someone.";
  return twiml(`<Say>Amah Voice call for ${xml(q.get("b") ?? "your business")}. ${xml(summary)} Connecting you now.</Say>`);
}
