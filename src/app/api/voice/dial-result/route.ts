import { db } from "@/lib/db";
import { twiml } from "@/server/voice/twiml";
import { forbidden, twilioRequest, voicemailTwiml } from "@/server/voice/webhook";

/** After a transfer attempt: if nobody picked up, the caller can leave a voicemail. */
export async function POST(req: Request) {
  const req0 = await twilioRequest(req);
  if (!req0) return forbidden();
  const p = req0.p;
  if (p.DialCallStatus === "completed" || p.DialCallStatus === "answered") return twiml("<Hangup/>");
  const ws = await db.workspace.findUnique({ where: { id: new URL(req.url).searchParams.get("w") ?? "" } });
  return voicemailTwiml(ws, "Sorry, nobody could pick up right now.");
}
