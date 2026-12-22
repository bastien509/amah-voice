// npx tsx tests/intelligence.test.mts — Twilio Conversation Intelligence: setup, reading results, the inbox summary.
process.env.JWT_SECRET ||= "unit-test";
const { setupIntelligence, TWILIO_OPERATORS } = await import("../src/server/voice/conversations.ts");
const { afterCallComplete, alertText, readInsights, summaryNote } = await import("../src/server/voice/intelligence.ts");
const { intelligenceToken, intelligenceUrl } = await import("../src/server/voice/twiml.ts");

let fail = 0;
const ok = (name: string, cond: boolean) => (cond ? console.log("✓", name) : (fail++, console.log("✗", name)));

// --- Setup in the business's Twilio account, against a pretend Twilio --------------------------
type Body = Record<string, unknown> & { rules?: { operators: { id: string }[]; triggers: { on: string; parameters?: { count: number } }[]; actions: { type: string; method: string; url: string }[] }[] };
const sent: { method: string; url: string; body: Body }[] = [];
const twilio = { operators: [] as { id: string; displayName: string }[], configs: [] as { id: string; displayName: string }[] };
globalThis.fetch = (async (input: string, init: RequestInit = {}) => {
  const url = String(input);
  const method = init.method ?? "GET";
  const body = (typeof init.body === "string" ? JSON.parse(init.body) : {}) as Body;
  sent.push({ method, url, body });
  const p = new URL(url).pathname;
  if (p === "/v3/ControlPlane/Operators" && method === "POST") {
    const id = `intelligence_operator_${twilio.operators.length + 1}`;
    twilio.operators.push({ id, displayName: String(body.displayName) });
    return Response.json({ id }, { status: 201 });
  }
  if (p === "/v3/ControlPlane/Operators") return Response.json({ items: twilio.operators });
  if (p === "/v3/ControlPlane/Configurations" && method === "POST") {
    const id = `intelligence_configuration_${twilio.configs.length + 1}`;
    twilio.configs.push({ id, displayName: String(body.displayName) });
    return Response.json({ id, rules: [{ id: "r1" }, { id: "r2" }] }, { status: 201 });
  }
  if (p === "/v3/ControlPlane/Configurations") return Response.json({ items: twilio.configs });
  if (p.startsWith("/v2/ControlPlane/Configurations/") && method === "PATCH") return Response.json({ statusUrl: "x" }, { status: 202 });
  return Response.json({ message: "not found" }, { status: 404 });
}) as typeof fetch;

const creds = { sid: `AC${"1".repeat(32)}`, token: "t" };
const args = { name: "amah-ws1", intelligenceUrl: intelligenceUrl("ws1"), configurationId: "conv_configuration_1" };
const made = await setupIntelligence(creds, args);
const conf = sent.find((x) => x.method === "POST" && x.url.endsWith("/v3/ControlPlane/Configurations"))!.body;
const [live, after] = conf.rules!;
ok("two operators of our own: call outcome and wants-a-person", twilio.operators.map((o) => o.displayName).join("|") === "Call outcome amah-ws1|Wants a person amah-ws1");
ok("live rule: our wants-a-person operator, every second communication", live.triggers[0].on === "COMMUNICATION" && live.triggers[0].parameters?.count === 2 && live.operators[0].id === made.watchOperatorId);
ok("after the call: Twilio's Summary, Sentiment, Task Completion, Hallucination Detection, and our outcome", after.triggers[0].on === "CONVERSATION_END" && JSON.stringify(after.operators.map((o) => o.id)) === JSON.stringify([TWILIO_OPERATORS.summary, TWILIO_OPERATORS.sentiment, TWILIO_OPERATORS.taskCompletion, TWILIO_OPERATORS.hallucination, made.outcomeOperatorId]));
ok("at most five operators in a rule, as Twilio allows", conf.rules!.every((r) => r.operators.length <= 5));
ok("both rules announce results to the business's secret address", conf.rules!.every((r) => r.actions[0].type === "WEBHOOK" && r.actions[0].method === "POST" && r.actions[0].url === args.intelligenceUrl));
const link = sent.find((x) => x.method === "PATCH");
ok("linked to the business's conversation configuration", link?.url.endsWith("/v2/ControlPlane/Configurations/conv_configuration_1") === true && JSON.stringify(link.body.intelligenceConfigurationIds) === JSON.stringify([made.intelligenceId]));
const posts = sent.filter((x) => x.method === "POST").length;
const again = await setupIntelligence(creds, args);
ok("a second try reuses everything, and makes nothing new", JSON.stringify(again) === JSON.stringify(made) && sent.filter((x) => x.method === "POST").length === posts);

// --- The secret address ------------------------------------------------------------------------
ok("each business has its own secret address", intelligenceToken("ws1") !== intelligenceToken("ws2") && intelligenceUrl("ws1").includes(`k=${intelligenceToken("ws1")}`));

// --- Reading Twilio's results ------------------------------------------------------------------
const ids = { outcomeOperatorId: "op_outcome", watchOperatorId: "op_watch" };
const r = (operator: string, result: unknown, at = "2026-12-22T03:00:00Z") => ({ id: `r_${operator}_${at}`, operator: { id: operator }, result, dateCreated: at });
const results = [
  r(TWILIO_OPERATORS.summary, { text: "Sam, a teacher in Boston, asked about Kreyòl videos." }),
  r(TWILIO_OPERATORS.sentiment, { label: "POSITIVE" }),
  r(TWILIO_OPERATORS.taskCompletion, { label: "RESOLVED", reason: "Question answered." }),
  r(TWILIO_OPERATORS.hallucination, { hallucination_detected: true, hallucination_count: 0, hallucinations: [{ type: "external_context_conflict", evidence: "Said the Pro plan is free." }] }),
  r("op_outcome", { outcome: "answered", followUp: "Send Sam the video guide." }),
  r("op_watch", { wantsHuman: false, upset: false, reason: "" }, "2026-12-22T02:59:00Z"),
  r("op_watch", { wantsHuman: true, upset: false, reason: "Asked for the manager" }, "2026-12-22T02:59:30Z"),
];
const i = readInsights(results, ids);
ok("Twilio's summary text is the call summary", i.summary === "Sam, a teacher in Boston, asked about Kreyòl videos.");
ok("sentiment and task completion are read", i.sentiment === "positive" && i.task?.label === "RESOLVED");
ok("an invented fact counts even when Twilio's count says 0", i.invented?.count === 1 && i.invented.evidence[0] === "Said the Pro plan is free.");
ok("the newest live result wins", i.watch?.wantsHuman === true && i.watch.reason === "Asked for the manager");
ok("our outcome and next step are read", i.outcome?.outcome === "answered" && i.outcome.followUp === "Send Sam the video guide.");
ok("an outcome Twilio made up becomes 'other'", readInsights([r("op_outcome", { outcome: "refund", followUp: "" })], ids).outcome?.outcome === "other");
ok("unknown or broken results are ignored", JSON.stringify(readInsights([r("op_other", { x: 1 }), r(TWILIO_OPERATORS.summary, null)], ids)) === "{}");

ok("all five after-call results in: ready to write", afterCallComplete(i));
ok("the live alert says what Twilio noticed, then why", alertText({ wantsHuman: true, upset: true, reason: "card keeps failing" }) === "the caller wants a person and is upset — card keeps failing" && alertText({ wantsHuman: false, upset: true, reason: "" }) === "the caller is upset");
ok("only summary and sentiment in yet (as on the first real call): wait for the rest", !afterCallComplete(readInsights(results.slice(0, 2), ids)));
const note = summaryNote(i, "0m 45s");
ok("the inbox summary says it comes from Twilio", note.startsWith("📋 Call summary · 0m 45s · Twilio Conversation Intelligence"));
ok("…with the next step, the labels and the invented fact", note.includes("Next step: Send Sam the video guide.") && note.includes("Resolved · Positive caller · ⚠️ 1 possible invented fact") && note.includes("⚠️ Said the Pro plan is free."));
ok("a clean call says so", summaryNote({ summary: "Fine.", invented: { count: 0, evidence: [] } }, "1m 00s").includes("No invented facts"));

console.log(fail ? `${fail} failed` : "all passed");
process.exit(fail ? 1 : 0);
