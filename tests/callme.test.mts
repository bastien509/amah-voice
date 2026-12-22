// npx tsx tests/callme.test.mts — "Call me": Twilio Lookup and Verify, so nobody can make the AI ring someone else.
const { codeChannel, codeIsRight, lineRefusal, lookupLine, sendCode, trusted, verifyErrorText, verifyService, TRUST_DAYS } = await import("../src/server/voice/callme.ts");
const { TwilioError } = await import("../src/server/twilio.ts");

let fail = 0;
const ok = (name: string, cond: boolean) => (cond ? console.log("✓", name) : (fail++, console.log("✗", name)));

// --- Which lines may be called -----------------------------------------------------------------
// Types as Twilio Lookup returned them on real numbers: a crisis hotline is tollFree, a Twilio number nonFixedVoip.
for (const type of ["tollFree", "premium", "sharedCost", "uan", "pager", "voicemail"]) ok(`${type} numbers are refused`, lineRefusal({ valid: true, type }) !== null);
for (const type of ["mobile", "landline", "fixedVoip", "nonFixedVoip", "personal", null]) ok(`${type ?? "unknown"} numbers may get a code`, lineRefusal({ valid: true, type }) === null);
ok("an invalid number is refused", lineRefusal({ valid: false, type: "mobile" })?.includes("real phone number") === true);
ok("a landline gets its code by a call, everything else by text", codeChannel({ valid: true, type: "landline" }) === "call" && codeChannel({ valid: true, type: "mobile" }) === "sms" && codeChannel({ valid: true, type: null }) === "sms");

// --- Trust -------------------------------------------------------------------------------------
const now = Date.parse("2026-12-22T12:00:00Z");
const day = 86_400_000;
ok("a number confirmed 2 days ago is trusted", trusted({ phone: "+18095550100", phoneVerifiedAt: new Date(now - 2 * day) }, "+18095550100", now));
ok(`…but not after ${TRUST_DAYS} days`, !trusted({ phone: "+18095550100", phoneVerifiedAt: new Date(now - (TRUST_DAYS + 1) * day) }, "+18095550100", now));
ok("another number always needs a code", !trusted({ phone: "+18095550100", phoneVerifiedAt: new Date(now - day) }, "+18095550199", now));
ok("a number never confirmed needs a code", !trusted({ phone: "+18095550100", phoneVerifiedAt: null }, "+18095550100", now));

// --- Twilio, pretend -----------------------------------------------------------------------------
const sent: { url: string; body: string }[] = [];
let answer: (url: string, body: URLSearchParams) => Response = () => Response.json({});
globalThis.fetch = (async (input: string, init: RequestInit = {}) => {
  const body = init.body instanceof URLSearchParams ? init.body : new URLSearchParams();
  sent.push({ url: String(input), body: body.toString() });
  return answer(String(input), body);
}) as typeof fetch;
const c = { sid: `AC${"1".repeat(32)}`, token: "t" };

answer = () => Response.json({ valid: true, line_type_intelligence: { type: "tollFree" } });
const line = await lookupLine(c, "+18002738255");
ok("Lookup asks for Line Type Intelligence", sent.at(-1)!.url === "https://lookups.twilio.com/v2/PhoneNumbers/%2B18002738255?Fields=line_type_intelligence");
ok("…and reads the type", line.valid && line.type === "tollFree");
answer = () => Response.json({ message: "down" }, { status: 503 });
const down = await lookupLine(c, "+18095550100");
ok("if Lookup fails, the number isn't refused (the code still has to match)", down.valid && down.type === null);

answer = () => Response.json({ status: "pending" }, { status: 201 });
await sendCode(c, "VA1", "+18095550100", "sms");
ok("the code goes through the business's Verify service, by text", sent.at(-1)!.url === "https://verify.twilio.com/v2/Services/VA1/Verifications" && sent.at(-1)!.body === "To=%2B18095550100&Channel=sms");
answer = () => Response.json({ status: "approved" });
ok("the right code is accepted", await codeIsRight(c, "VA1", "+18095550100", "123456"));
answer = () => Response.json({ status: "pending" });
ok("a wrong code is not", !(await codeIsRight(c, "VA1", "+18095550100", "000000")));
answer = () => Response.json({ code: 20404, message: "not found" }, { status: 404 });
ok("an expired or used code is not", !(await codeIsRight(c, "VA1", "+18095550100", "123456")));
const before = sent.length;
ok("a business's existing Verify service is reused", (await verifyService(c, { id: "w", name: "Petiht", voice: { verifyServiceSid: "VA9" } })) === "VA9" && sent.length === before);

// --- Words for the visitor ---------------------------------------------------------------------
ok("too many codes", verifyErrorText(new TwilioError("x", 60203)).includes("Too many codes"));
ok("a blocked number (Twilio Fraud Guard)", verifyErrorText(new TwilioError("x", 60410)).includes("can't send a code"));
ok("anything else", verifyErrorText(new Error("boom")).includes("couldn't send you a code"));

console.log(fail ? `${fail} failed` : "all passed");
process.exit(fail ? 1 : 0);
