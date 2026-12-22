// npx tsx tests/tac.test.mts — Twilio Agent Connect: TwiML, settings, and setup in the business's Twilio account.
process.env.JWT_SECRET ||= "unit-test";
process.env.TAC_ANALYTICS_DISABLED = "true";
const { tacTwimlOptions, verifyRelay } = await import("../src/server/voice/twiml.ts");
const { voiceSettings } = await import("../src/lib/voice-settings.ts");
const { setupAgentConnect, setupName } = await import("../src/server/voice/conversations.ts");
const { TAC, TACConfig, VoiceChannel } = await import("twilio-agent-connect");

let fail = 0;
const ok = (name: string, cond: boolean) => (cond ? console.log("✓", name) : (fail++, console.log("✗", name)));

// --- The Conversation Relay setup Agent Connect puts in its TwiML ------------------------------
const one = voiceSettings({ number: "+17655178538", enabled: true, languages: ["en-US"], voice: "female" });
const o1 = tacTwimlOptions({ settings: one, business: "Rosa & Co", workspaceId: "ws1", callSid: "CA1", hints: ["Rosa", ""], wsPath: "/voice/tac" });
const link = new URL(o1.websocketUrl!);
ok("socket link is wss:// on /voice/tac", link.protocol === "wss:" && link.pathname === "/voice/tac");
ok("socket link is signed and names the workspace and call", verifyRelay(link.searchParams)?.w === "ws1" && verifyRelay(link.searchParams)?.c === "CA1");
ok("after the AI part, Amah decides: transfer or hang up", o1.actionUrl!.endsWith("/api/voice/action?w=ws1"));
ok("single language: fixed language and turn detection", o1.language === "en-US" && o1.extra?.turnDetection === "true" && !o1.transcriptionLanguage);
ok("barge-in, backchannel, echo filtering and keys are on", o1.interruptible === "any" && o1.ignoreBackchannel === true && o1.extra?.echoPromptFiltering === "true" && o1.dtmfDetection === true);
ok("empty hints are dropped", o1.hints === "Rosa");
const many = voiceSettings({ number: "+1", languages: ["en-US", "fr-FR", "es-US"], voice: "male" });
const o3 = tacTwimlOptions({ settings: many, business: "Shop", workspaceId: "ws1", callSid: "CA1", hints: [], wsPath: "/voice/tac" });
ok("several languages: automatic detection", o3.ttsLanguage === "multi" && o3.transcriptionLanguage === "multi" && !o3.extra?.turnDetection);
ok("one language entry per enabled language, same ElevenLabs voice", o3.languages?.length === 3 && o3.languages.every((l) => l.ttsProvider === "ElevenLabs" && l.voice === o3.voice));

// --- Twilio's own SDK turns it into TwiML ------------------------------------------------------
// Relay-only mode (no conversation configuration) makes no Twilio API call, so this runs offline.
const tac = await TAC.create({
  config: new TACConfig({ accountSid: `AC${"1".repeat(32)}`, authToken: "t", apiKey: `SK${"2".repeat(32)}`, apiSecret: "s", phoneNumbers: ["+17655178538"], voicePublicDomain: "live.amah.ai" }),
});
const voice = new VoiceChannel(tac);
tac.registerChannel(voice);
const xmlDoc = await voice.handleIncomingCall({ callSid: "CA1", from: "+18095550100", to: "+17655178538", extra: {} }, { hostTwimlOptions: o1 });
ok("Agent Connect emits <Connect><ConversationRelay>", /<Connect[^>]*action="[^"]*\/api\/voice\/action\?w=ws1"[^>]*><ConversationRelay /.test(xmlDoc));
ok("…on our signed socket link", xmlDoc.includes('url="wss://') && xmlDoc.includes("/voice/tac?") && xmlDoc.includes("sig="));
ok("…with our ElevenLabs voice and Deepgram", xmlDoc.includes('ttsProvider="ElevenLabs"') && xmlDoc.includes(one.voice === "female" ? "21m00Tcm4TlvDq8ikWAM-v4" : "") && xmlDoc.includes('transcriptionProvider="Deepgram"'));
ok("…with the attributes Agent Connect doesn't type yet", xmlDoc.includes('echoPromptFiltering="true"') && xmlDoc.includes('turnDetection="true"'));
ok("…and the greeting, escaped", xmlDoc.includes("Rosa &amp; Co"));
const other = await voice.handleIncomingCall({ callSid: "CA2", from: "+18095550100", to: "+15550000000", extra: {} }, { hostTwimlOptions: o1 });
ok("a call to a number that isn't this business's is rejected", other.includes("<Reject"));

// --- Settings ----------------------------------------------------------------------------------
const saved = { engine: "tac", agentConnect: { apiKeySid: "SK1", storeId: "mem_store_1", configurationId: "conv_configuration_1" }, apiSecretEnc: "secret!", authTokenEnc: "token!" };
const shown = voiceSettings(saved) as unknown as Record<string, unknown>;
ok("the key secret and token never reach the browser", !("apiSecretEnc" in shown) && !("authTokenEnc" in shown) && !JSON.stringify(shown).includes("secret!"));
ok("Agent Connect runs once it is set up", voiceSettings(saved).engine === "tac");
ok("…and not before", voiceSettings({ engine: "tac" }).engine === "relay");
ok("calls stay on Conversation Relay by default", voiceSettings({}).engine === "relay");

// --- Setup in the business's Twilio account, against a pretend Twilio --------------------------
const sent: { method: string; url: string; body: unknown }[] = [];
const twilio = { stores: [] as { id: string; displayName: string }[], configs: [] as { id: string; displayName: string }[] };
globalThis.fetch = (async (input: string, init: RequestInit = {}) => {
  const url = String(input);
  const method = init.method ?? "GET";
  const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
  sent.push({ method, url, body });
  const p = new URL(url).pathname;
  if (p === "/v1/ControlPlane/Stores" && method === "POST") {
    twilio.stores.push({ id: `mem_store_${twilio.stores.length + 1}`, displayName: body.displayName });
    return Response.json({ statusUrl: "x" }, { status: 202 });
  }
  if (p === "/v1/ControlPlane/Stores") return Response.json({ stores: twilio.stores.map((s) => s.id) });
  const store = twilio.stores.find((s) => p === `/v1/ControlPlane/Stores/${s.id}`);
  if (store) return Response.json({ ...store, status: "ACTIVE" });
  if (p === "/v2/ControlPlane/Configurations" && method === "POST") {
    const id = `conv_configuration_${twilio.configs.length + 1}`;
    twilio.configs.push({ id, displayName: body.displayName });
    return Response.json({ related: { configurationId: id } }, { status: 202 });
  }
  if (p === "/v2/ControlPlane/Configurations") return Response.json({ configurations: twilio.configs.map((c) => c.id) });
  const conf = twilio.configs.find((c) => p === `/v2/ControlPlane/Configurations/${c.id}`);
  if (conf && method === "PATCH") return Response.json({ statusUrl: "x" }, { status: 202 });
  if (conf) return Response.json({ ...conf });
  return Response.json({ message: "not found", code: 20404 }, { status: 404 });
}) as typeof fetch;

const creds = { sid: `AC${"1".repeat(32)}`, token: "t" };
const args = { workspaceId: "cmxs6mtlm0002", business: "Petiht", number: "+17655178538", webhookUrl: "https://live.amah.ai/api/voice/tac/webhook?w=cmxs6mtlm0002" };
const first = await setupAgentConnect(creds, args);
ok("makes a memory store and a conversation configuration", first.storeId === "mem_store_1" && first.configurationId === "conv_configuration_1");
const conf0 = sent.find((x) => x.method === "POST" && x.url.endsWith("/v2/ControlPlane/Configurations"))!.body as { memoryStoreId: string; memoryExtractionEnabled: boolean; conversationGroupingType: string; displayName: string; channelSettings: { SMS: { captureRules: unknown[] } }; statusCallbacks: { url: string; method: string }[] };
ok("the configuration is linked to the memory store", conf0.memoryStoreId === "mem_store_1");
ok("Twilio extracts what to remember, one conversation per customer", conf0.memoryExtractionEnabled === true && conf0.conversationGroupingType === "GROUP_BY_PROFILE");
ok("texts to and from the business number are captured", JSON.stringify(conf0.channelSettings.SMS.captureRules) === JSON.stringify([{ from: "*", to: "+17655178538" }, { from: "+17655178538", to: "*" }]));
ok("Twilio reports conversation status to our signed webhook", conf0.statusCallbacks[0].url === args.webhookUrl && conf0.statusCallbacks[0].method === "POST");
ok("names use only what Twilio allows", /^[A-Za-z0-9_-]+$/.test(conf0.displayName) && conf0.displayName === setupName(args.workspaceId) && setupName("x".repeat(60)).length <= 32);
const posts = sent.filter((x) => x.method === "POST").length;
const again = await setupAgentConnect(creds, args);
ok("a second try reuses both, and makes nothing new", again.storeId === first.storeId && again.configurationId === first.configurationId && sent.filter((x) => x.method === "POST").length === posts);
const patch = sent.find((x) => x.method === "PATCH");
ok("…and turns memory extraction on for one made before", patch?.url.endsWith(`/v2/ControlPlane/Configurations/${first.configurationId}`) === true && (patch.body as Record<string, unknown>).memoryExtractionEnabled === true);

console.log(fail ? `${fail} failed` : "all passed");
process.exit(fail ? 1 : 0);
