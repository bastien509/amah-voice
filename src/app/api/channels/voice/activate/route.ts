import { authed, fail, json } from "@/lib/api";
import { planOf } from "@/lib/plans";
import { voiceSettings } from "@/lib/voice-settings";
import { aiConfigured } from "@/server/ai";
import { platformTwilio } from "@/server/twilio";
import { saveVoice } from "@/server/voice/creds";
import { numberPool, routeNumber } from "@/server/voice/numbers";
import { db } from "@/lib/db";

/** Pro: get a phone number from Amah Live's pool (no Twilio account needed) and turn the agent on. */
export const POST = authed(
  async (_req, { workspace }) => {
    if (!planOf(workspace.plan).voiceManagedNumber) return fail("A number from Amah Live is part of the Pro plan. You can connect your own Twilio number on any plan.", 402);
    const c = platformTwilio();
    if (!c || !aiConfigured()) return fail("Managed numbers aren't available yet. Connect your own Twilio number instead.", 503);
    const s = voiceSettings(workspace.voice);
    if (s.number && s.provider === "amah") return json({ settings: s });

    let pool;
    try {
      pool = await numberPool();
    } catch {
      return fail("We couldn't reach our phone provider. Please try again in a minute.", 502);
    }
    const free = pool.find((n) => !n.workspace);
    if (!free) return fail("All our numbers are in use right now. Connect your own Twilio number, or try again later.", 409);
    try {
      await routeNumber(c, free.number, workspace.id);
    } catch {
      return fail("We couldn't set up the number. Please try again.", 502);
    }
    await saveVoice(workspace.id, { provider: "amah", accountSid: null, authToken: null, engine: "relay", agentConnect: null, apiSecret: null, verifyServiceSid: null, number: free.number, enabled: true });
    const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspace.id } });
    return json({ settings: voiceSettings(ws.voice) });
  },
  { ownerOnly: true },
);
