// Admin: turn Twilio Agent Connect on or off for a workspace, the same way the owner's switch does.
//   npx tsx scripts/agent-connect.mts <workspace id> [--off]
import { db } from "../src/lib/db";
import { SITE_URL } from "../src/lib/site";
import { voiceSettings } from "../src/lib/voice-settings";
import { loadSettings } from "../src/server/config";
import { createApiKey, setupAgentConnect } from "../src/server/voice/conversations";
import { intelligenceUrl } from "../src/server/voice/twiml";
import { agentConnectKey, saveVoice, voiceCreds } from "../src/server/voice/creds";

const [id, flag] = process.argv.slice(2);
if (!id) {
  console.error("usage: npx tsx scripts/agent-connect.mts <workspace id> [--off]");
  process.exit(1);
}
await loadSettings().catch(() => null);
const ws = await db.workspace.findUniqueOrThrow({ where: { id } });
if (flag === "--off") {
  await saveVoice(ws.id, { engine: "relay" });
} else {
  const s = voiceSettings(ws.voice);
  const c = voiceCreds(ws);
  if (!c || !s.number) throw new Error("Connect a Twilio number first.");
  const key = agentConnectKey(ws) ?? (await createApiKey(c));
  const made = await setupAgentConnect(c, { workspaceId: ws.id, business: ws.name, number: s.number, webhookUrl: `${SITE_URL}/api/voice/tac/webhook?w=${ws.id}`, intelligenceUrl: intelligenceUrl(ws.id) });
  await saveVoice(ws.id, { engine: "tac", agentConnect: { apiKeySid: key.sid, ...made }, apiSecret: key.secret });
}
const after = voiceSettings((await db.workspace.findUniqueOrThrow({ where: { id } })).voice);
console.log(`${ws.name}: engine ${after.engine}`, after.agentConnect ?? "");
await db.$disconnect();
