import { twiml } from "@/server/voice/twiml";
import { forbidden, twilioRequest } from "@/server/voice/webhook";

export async function POST(req: Request) {
  if (!(await twilioRequest(req))) return forbidden();
  return twiml("<Say>Thank you. We'll get back to you soon. Goodbye!</Say><Hangup/>");
}
