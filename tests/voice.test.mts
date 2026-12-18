// npx tsx tests/voice.test.mts — Amah Voice: signed relay links, TwiML, settings, tool gating.
process.env.JWT_SECRET ||= "unit-test";
const { signRelay, verifyRelay, relayTwiml } = await import("../src/server/voice/twiml.ts");
const { voiceSettings, DEFAULT_VOICE } = await import("../src/lib/voice-settings.ts");
const { VOICE_TOOLS } = await import("../src/server/voice/tools.ts");

let fail = 0;
const ok = (name: string, cond: boolean) => (cond ? console.log("✓", name) : (fail++, console.log("✗", name)));

const q = signRelay({ w: "ws1", c: "CA123", ts: String(Date.now()), greet: "Hi & welcome" });
ok("signed relay link verifies", verifyRelay(new URLSearchParams(q))?.w === "ws1");
const tampered = new URLSearchParams(q);
tampered.set("w", "someone-else");
ok("tampered workspace is refused", verifyRelay(tampered) === null);
ok("unsigned link is refused", verifyRelay(new URLSearchParams({ w: "ws1", c: "CA1", ts: String(Date.now()) })) === null);
ok("expired link is refused", verifyRelay(new URLSearchParams(signRelay({ w: "ws1", c: "CA1", ts: String(Date.now() - 11 * 60_000) }))) === null);

const s1 = voiceSettings({ number: "+17655178538", enabled: true, languages: ["en-US"] });
const one = relayTwiml({ settings: s1, business: "Rosa & Co <Shop>", workspaceId: "ws1", callSid: "CA1", hints: ["Rosa"] });
ok("single language: fixed language + turn detection", one.includes('language="en-US"') && one.includes('turnDetection="true"') && !one.includes("multi"));
ok("business name is XML-escaped in the greeting", one.includes("Rosa &amp; Co &lt;Shop&gt;") && !one.includes("<Shop>"));
ok("relay URL is a signed wss:// link", /url="wss:\/\/[^"]+\/voice\/relay\?[^"]*sig=/.test(one));
ok("barge-in, backchannel and echo filtering are on", one.includes('interruptible="any"') && one.includes('ignoreBackchannel="true"') && one.includes('echoPromptFiltering="true"'));

const s2 = voiceSettings({ number: "+1", enabled: true, languages: ["en-US", "fr-FR", "es-US"], voice: "male" });
const multi = relayTwiml({ settings: s2, business: "Shop", workspaceId: "ws1", callSid: "CA1", hints: [] });
ok("several languages: automatic detection (multi)", multi.includes('transcriptionLanguage="multi"') && multi.includes('ttsLanguage="multi"'));
ok("one <Language> per enabled language", (multi.match(/<Language /g) ?? []).length === 3 && multi.includes('code="fr-FR"'));
ok("ElevenLabs v4 voice and Deepgram STT", multi.includes("-v4") && multi.includes('transcriptionProvider="Deepgram"'));

ok("unknown languages are dropped, never empty", voiceSettings({ languages: ["xx-XX"] }).languages.join() === "en-US");
ok("defaults are off with no number", DEFAULT_VOICE.enabled === false && DEFAULT_VOICE.number === null);

const names = (s: object) => VOICE_TOOLS(voiceSettings(s)).map((t) => t.name);
ok("no transfer tool without a transfer number", !names({ transferTo: "" }).includes("transfer_to_human"));
ok("transfer tool when a number is set", names({ transferTo: "+18095550100" }).includes("transfer_to_human"));
ok("WhatsApp tool follows the setting", names({ whatsappFollowup: false }).includes("send_whatsapp") === false && names({ whatsappFollowup: true }).includes("send_whatsapp"));
const legacy = voiceSettings({ number: "+17655178538", enabled: true });
ok("older setups without provider stay on Amah Live numbers", legacy.provider === "amah");
ok("new setups default to the seller's own Twilio", voiceSettings({}).provider === "own");
ok("stored token is stripped from settings", !("authTokenEnc" in voiceSettings({ provider: "own", accountSid: "AC1", authTokenEnc: "v1:secret" })));
console.log(fail ? `${fail} failed` : "all passed");
process.exit(fail ? 1 : 0);
