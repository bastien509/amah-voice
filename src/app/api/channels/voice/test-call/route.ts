import { z } from "zod";
import { authed, body, fail, json } from "@/lib/api";
import { allow } from "@/lib/rate-limit";
import { voiceSettings } from "@/lib/voice-settings";
import { normalizePhone } from "@/server/twilio";
import { placeCall } from "@/server/voice/numbers";
import { voiceCreds } from "@/server/voice/creds";
import { voiceBlocked } from "@/server/voice/webhook";

const Schema = z.object({ phone: z.string().min(7).max(30) });

/** "Call me to test": the agent calls the owner's own phone. */
export const POST = authed(
  async (req, { workspace }) => {
    const r = await body(req, Schema);
    if ("error" in r) return r.error;
    const to = normalizePhone(r.data.phone);
    if (!to) return fail("Enter your number with its country code.", 422);
    const s = voiceSettings(workspace.voice);
    const blocked = voiceBlocked(workspace, s);
    if (blocked) return fail(blocked === "minutes" ? "You've used this month's call minutes." : "Turn the phone agent on first.", 409);
    if (!allow(`test-call:${workspace.id}`, 5, 10 * 60_000)) return fail("Too many test calls. Try again in a few minutes.", 429);
    try {
      const c = voiceCreds(workspace);
      if (!c) return fail("Connect your Twilio account first.", 409);
      await placeCall(c, { from: s.number!, to, query: { w: workspace.id } });
    } catch (e) {
      return fail(e instanceof Error ? `The call couldn't start: ${e.message}` : "The call couldn't start.", 502);
    }
    return json({ ok: true });
  },
  { ownerOnly: true },
);
