import { db } from "@/lib/db";
import { authed, fail } from "@/lib/api";
import { voiceCreds } from "@/server/voice/creds";

/** Streams a voicemail recording to a team member (Twilio media needs our credentials). */
export const GET = authed<{ sid: string }>(async (_req, { workspace }, { sid }) => {
  if (!/^RE[0-9a-f]{32}$/.test(sid)) return fail("Not found", 404);
  const call = await db.call.findFirst({ where: { workspaceId: workspace.id, recordingUrl: `/api/voice/recordings/${sid}` } });
  if (!call) return fail("Not found", 404);
  const c = voiceCreds(workspace);
  if (!c) return fail("Twilio isn't connected", 409);
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${c.sid}/Recordings/${sid}.mp3`, {
    headers: { authorization: `Basic ${Buffer.from(`${c.sid}:${c.token}`).toString("base64")}` },
  });
  if (!r.ok || !r.body) return fail("Recording unavailable", 502);
  return new Response(r.body, { headers: { "content-type": "audio/mpeg", "cache-control": "private, max-age=3600" } });
});
