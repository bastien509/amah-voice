// npx tsx tests/twilio.test.mts — Twilio webhook signature check and phone parsing.
import { createHmac } from "node:crypto";
process.env.JWT_SECRET ||= "unit";
process.env.TWILIO_ACCOUNT_SID = "AC_test";
process.env.TWILIO_AUTH_TOKEN = "test-auth-token-1234";
const { verifyTwilioSignature, normalizePhone, twilioErrorText } = await import("../src/server/twilio.ts");

let fail = 0;
const ok = (name: string, cond: boolean) => (cond ? console.log("✓", name) : (fail++, console.log("✗", name)));

// Reference implementation straight from Twilio's docs: URL + each sorted key immediately followed by its value.
const url = "https://live.amah.ai/api/webhooks/twilio";
const params = { MessageSid: "SM123", From: "whatsapp:+50937123456", To: "whatsapp:+14155238886", Body: "Bonjou, èske nou louvri jodi a?", ProfileName: "Jean" };
const ref = (p: Record<string, string>, token = "test-auth-token-1234") =>
  createHmac("sha1", token).update(url + Object.keys(p).sort().map((k) => k + p[k]).join("")).digest("base64");

ok("valid signature accepted", verifyTwilioSignature(params, ref(params), url));
ok("tampered body rejected", !verifyTwilioSignature({ ...params, Body: "changed" }, ref(params), url));
ok("signature from another account rejected", !verifyTwilioSignature(params, ref(params, "someone-else"), url));
ok("missing signature rejected", !verifyTwilioSignature(params, null, url));
ok("wrong URL rejected", !verifyTwilioSignature(params, ref(params), "https://evil.example/api/webhooks/twilio"));

ok("phone: whatsapp: prefix", normalizePhone("whatsapp:+14155238886") === "+14155238886");
ok("phone: spaces and dashes", normalizePhone("+509 3712-3456") === "+50937123456");
ok("phone: missing plus", normalizePhone("50937123456") === "+50937123456");
ok("phone: garbage rejected", normalizePhone("hello") === null && normalizePhone("+12") === null);
ok("24-hour window error is explained", twilioErrorText(63016, "x").includes("24 hours"));
const { whatsappDigits } = await import("../src/server/channels.ts");
ok("WhatsApp link number from a Twilio connection", whatsappDigits({ whatsapp: { provider: "twilio", from: "+17655178538", connected: true } }) === "17655178538");
ok("WhatsApp link number from a Meta connection label", whatsappDigits({ whatsapp: { phoneNumberId: "1", accessToken: "x", displayPhone: "Amah · +1 849-376-2882", connected: true } }) === "18493762882");
ok("no WhatsApp link when not connected", whatsappDigits({}) === null);
console.log(fail ? `${fail} failed` : "all passed");
process.exit(fail ? 1 : 0);
