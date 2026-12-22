import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";
import { planOf } from "@/lib/plans";
import { SITE_URL } from "@/lib/site";
import { voiceSettings } from "@/lib/voice-settings";
import { TwilioError } from "@/server/twilio";
import { createApiKey, setupAgentConnect, TERMS_NOT_ACCEPTED } from "@/server/voice/conversations";
import { intelligenceUrl } from "@/server/voice/twiml";
import { agentConnectKey, saveVoice, voiceCreds } from "@/server/voice/creds";

/**
 * Turns Twilio Agent Connect on or off for this business's phone agent.
 * On: an API key, a Conversation Memory store and a Conversation Orchestrator configuration are made in
 * the business's own Twilio account (reused if they already exist), then calls run through Agent Connect.
 * Off: calls go back to Amah's own Conversation Relay session. What Twilio remembers is kept.
 */
export const POST = authed(
  async (req, { workspace }) => {
    if (!planOf(workspace.plan).voiceMinutes) return fail("Your plan doesn't include the phone agent.", 402);
    const r = await body(req, z.object({ on: z.boolean() }));
    if ("error" in r) return r.error;
    const s = voiceSettings(workspace.voice);

    if (!r.data.on) {
      await saveVoice(workspace.id, { engine: "relay" });
    } else {
      const c = voiceCreds(workspace);
      if (!c || !s.number) return fail("Connect your Twilio number first.", 409);
      try {
        const key = agentConnectKey(workspace) ?? (await createApiKey(c));
        const made = await setupAgentConnect(c, { workspaceId: workspace.id, business: workspace.name, number: s.number, webhookUrl: `${SITE_URL}/api/voice/tac/webhook?w=${workspace.id}`, intelligenceUrl: intelligenceUrl(workspace.id) });
        await saveVoice(workspace.id, { engine: "tac", agentConnect: { apiKeySid: key.sid, ...made }, apiSecret: key.secret });
      } catch (e) {
        if (e instanceof TwilioError && e.code === TERMS_NOT_ACCEPTED)
          return fail("Twilio needs you to accept its AI/ML features addendum first: Twilio Console → search “AI/ML Features”, tick the box and save. Then try again.", 409);
        console.error("[tac] setup", e instanceof Error ? e.message : e);
        return fail(e instanceof Error ? e.message : "Twilio couldn't set this up. Please try again.", 502);
      }
    }
    const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspace.id } });
    return json({ settings: voiceSettings(ws.voice) });
  },
  { ownerOnly: true },
);
