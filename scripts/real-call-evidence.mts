// Admin: write what happened on real Agent Connect calls, from Amah's records and Twilio's own, as JSON.
//   npx tsx scripts/real-call-evidence.mts <workspace id> <CallSid>[=<conv_conversation_…>] … > results/real-calls.json
// A conversation id can be given for calls made before calls stored it. Caller numbers are masked.
import { db } from "../src/lib/db";
import { voiceSettings } from "../src/lib/voice-settings";
import { loadSettings } from "../src/server/config";
import { operatorResults } from "../src/server/voice/conversations";
import { voiceCreds } from "../src/server/voice/creds";

const [workspaceId, ...calls] = process.argv.slice(2);
await loadSettings().catch(() => null);
const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
const c = voiceCreds(ws)!;
const s = voiceSettings(ws.voice);
const auth = { authorization: `Basic ${Buffer.from(`${c.sid}:${c.token}`).toString("base64")}` };
const get = async (url: string) => (await fetch(url, { headers: auth })).json() as Promise<Record<string, unknown>>;
const mask = (t: string) => t.replace(/\+\d{8,15}/g, (m) => (m === s.number ? m : "+1 ··· ··· ····"));
const operatorName: Record<string, string> = {
  intelligence_operator_01kcv35pnkeysaf6z6cqtbpegn: "Twilio Summary",
  intelligence_operator_01kcrvw16kfa88qvgrfmr7y151: "Twilio Sentiment",
  intelligence_operator_04aesmz370ev5vz77jed2vec1k: "Twilio Task Completion",
  intelligence_operator_01m4wvhe37ebarkr9wbhy2w3n4: "Twilio Hallucination Detection",
  [s.agentConnect?.outcomeOperatorId ?? "-"]: "Amah call outcome",
  [s.agentConnect?.watchOperatorId ?? "-"]: "Amah wants-a-person (live)",
};

const out = [];
for (const arg of calls) {
  const [callSid, given] = arg.split("=");
  const call = await db.call.findUniqueOrThrow({ where: { callSid } });
  const conversationId = call.twilioConversationId ?? given ?? null;
  // The call's lines and its summary, up to the next call in the same inbox conversation.
  const next = await db.call.findFirst({ where: { conversationId: call.conversationId, startedAt: { gt: call.startedAt } }, orderBy: { startedAt: "asc" } });
  const until = Math.min((call.endedAt ?? call.startedAt).getTime() + 120_000, next ? next.startedAt.getTime() - 1 : Infinity);
  const lines = await db.message.findMany({
    where: { conversationId: call.conversationId!, createdAt: { gte: new Date(call.startedAt.getTime() - 5000), lte: new Date(until) } },
    orderBy: { createdAt: "asc" },
    select: { senderType: true, body: true, createdAt: true },
  });
  const twilio = conversationId
    ? {
        conversation: await get(`https://conversations.twilio.com/v2/Conversations/${conversationId}`).then((x) => ({ id: x.id, status: x.status, createdAt: x.createdAt, configurationId: x.configurationId })),
        communications: ((await get(`https://conversations.twilio.com/v2/Conversations/${conversationId}/Communications?pageSize=100`)).communications as unknown[] | undefined)?.length ?? 0,
        intelligence: (await operatorResults(c, conversationId))
          .sort((a, b) => String(a.dateCreated).localeCompare(String(b.dateCreated)))
          .map((r) => ({ operator: operatorName[r.operator.id] ?? r.operator.id, at: r.dateCreated, result: r.result })),
      }
    : null;
  out.push({
    callSid,
    startedAt: call.startedAt,
    durationSec: call.durationSec,
    outcome: call.outcome,
    insights: call.insights,
    inbox: lines.map((l) => ({ at: l.createdAt, from: l.senderType, text: mask(l.body) })),
    twilio,
  });
}

// What Twilio Conversation Memory holds now for the test caller of the first call.
const first = await db.call.findUniqueOrThrow({ where: { callSid: calls[0].split("=")[0] } });
const lookup = await fetch(`https://memory.twilio.com/v1/Stores/${s.agentConnect!.storeId}/Profiles/Lookup`, {
  method: "POST",
  headers: { ...auth, "content-type": "application/json" },
  body: JSON.stringify({ idType: "phone", value: first.fromNumber }),
}).then((r) => r.json() as Promise<{ profiles?: string[] }>);
const profile = lookup.profiles?.[0];
const memory = profile
  ? await fetch(`https://memory.twilio.com/v1/Stores/${s.agentConnect!.storeId}/Profiles/${profile}/Recall`, {
      method: "POST",
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({ observationsLimit: 20, summariesLimit: 10 }),
    }).then((r) => r.json() as Promise<{ observations?: { content: string; occurredAt?: string }[]; summaries?: { content: string; occurredAt?: string }[] }>)
  : null;

console.log(
  JSON.stringify(
    {
      madeAt: new Date().toISOString(),
      business: ws.name,
      businessNumber: s.number,
      twilio: { memoryStore: s.agentConnect?.storeId, conversationConfiguration: s.agentConnect?.configurationId, intelligenceConfiguration: s.agentConnect?.intelligenceId },
      calls: out,
      memory: memory && {
        profile,
        observations: (memory.observations ?? []).map((o) => ({ content: o.content, occurredAt: o.occurredAt })),
        summaries: (memory.summaries ?? []).map((o) => ({ content: mask(o.content), occurredAt: o.occurredAt })),
      },
    },
    null,
    1,
  ),
);
await db.$disconnect();
