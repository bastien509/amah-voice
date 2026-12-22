import { z } from "zod";
import { db } from "@/lib/db";
import { authed, body, fail, json } from "@/lib/api";
import { planOf } from "@/lib/plans";
import { voiceSettings } from "@/lib/voice-settings";
import { aiConfigured } from "@/server/ai";
import { TwilioError, type TwilioCreds } from "@/server/twilio";
import { saveVoice, voiceCreds } from "@/server/voice/creds";
import { inspectAccount, routeNumber } from "@/server/voice/numbers";

const Sid = z.string().trim().regex(/^AC[0-9a-f]{32}$/i, "The Account SID starts with AC and has 34 characters (Twilio console home page).");
const Token = z.string().trim().regex(/^[0-9a-f]{32}$/i, "The Auth Token has 32 characters (Twilio console → Account info).");

function explain(e: unknown) {
  if (e instanceof TwilioError && (e.code === 20003 || /authenticate/i.test(e.message))) return "Twilio didn't accept these keys. Check the Account SID and Auth Token.";
  return e instanceof Error ? e.message : "Twilio error";
}

/** Step 1: check the seller's Twilio keys and list their numbers that can take calls. Nothing is saved. */
export const POST = authed(
  async (req, { workspace }) => {
    if (!planOf(workspace.plan).voiceMinutes) return fail("Your plan doesn't include the phone agent.", 402);
    const r = await body(req, z.object({ accountSid: Sid, authToken: Token.optional() }));
    if ("error" in r) return r.error;
    const c = credsFor(workspace, r.data.accountSid, r.data.authToken);
    if (!c) return fail("Enter your Auth Token.", 422);
    try {
      const info = await inspectAccount(c);
      const used = await db.workspace.findMany({ where: { id: { not: workspace.id } }, select: { voice: true } });
      const taken = new Set(used.map((w) => voiceSettings(w.voice).number).filter(Boolean));
      return json({ ...info, numbers: info.numbers.map((n) => ({ ...n, taken: taken.has(n.number) })) });
    } catch (e) {
      return fail(explain(e), 422);
    }
  },
  { ownerOnly: true },
);

/** Step 2: connect one of those numbers to this workspace's AI phone agent. */
export const PUT = authed(
  async (req, { workspace }) => {
    if (!planOf(workspace.plan).voiceMinutes) return fail("Your plan doesn't include the phone agent.", 402);
    if (!aiConfigured()) return fail("The phone agent isn't available yet. Please contact support.", 503);
    const r = await body(req, z.object({ accountSid: Sid, authToken: Token.optional(), number: z.string().regex(/^\+\d{8,15}$/) }));
    if ("error" in r) return r.error;
    const c = credsFor(workspace, r.data.accountSid, r.data.authToken);
    if (!c) return fail("Enter your Auth Token.", 422);

    const clash = await db.workspace.findFirst({ where: { id: { not: workspace.id }, voice: { path: ["number"], equals: r.data.number } } });
    if (clash) return fail("This number is already connected to another workspace.", 409);
    try {
      await routeNumber(c, r.data.number, workspace.id);
    } catch (e) {
      return fail(explain(e), 422);
    }
    // Agent Connect's parts live in one account, for one number: a different account or number starts over.
    const before = voiceSettings(workspace.voice);
    const sameLine = before.accountSid === c.sid && before.number === r.data.number;
    await saveVoice(workspace.id, {
      provider: "own",
      accountSid: c.sid,
      authToken: r.data.authToken ?? undefined,
      number: r.data.number,
      enabled: true,
      ...(sameLine ? {} : { engine: "relay" as const, agentConnect: null, apiSecret: null, verifyServiceSid: null }),
    });
    const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspace.id } });
    return json({ settings: voiceSettings(ws.voice) });
  },
  { ownerOnly: true },
);

/** Uses the token just typed, or the stored one when the same account is already connected. */
function credsFor(ws: { voice: unknown }, sid: string, token?: string): TwilioCreds | null {
  if (token) return { sid, token };
  const stored = voiceCreds(ws as never);
  return stored && stored.sid === sid && voiceSettings(ws.voice).provider === "own" ? stored : null;
}
