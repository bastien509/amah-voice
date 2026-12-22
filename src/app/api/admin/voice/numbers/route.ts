import { z } from "zod";
import { db } from "@/lib/db";
import { body, fail, json } from "@/lib/api";
import { adminOnly, audit } from "@/lib/admin";
import { saveVoice } from "@/server/voice/creds";
import { buyNumber, numberPool, routeNumber, searchAvailable } from "@/server/voice/numbers";
import { platformTwilio } from "@/server/twilio";

export const GET = adminOnly(async () => {
  try {
    const [pool, minutes] = await Promise.all([
      numberPool(),
      db.call.aggregate({ _sum: { durationSec: true }, _count: true, where: { startedAt: { gte: new Date(Date.now() - 30 * 86400_000) } } }),
    ]);
    return json({ numbers: pool, calls30: minutes._count, minutes30: Math.round((minutes._sum.durationSec ?? 0) / 60) });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Twilio error", 502);
  }
});

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("search"), country: z.string().regex(/^[A-Z]{2}$/), areaCode: z.string().regex(/^\d{0,4}$/).optional() }),
  z.object({ action: z.literal("buy"), phone: z.string().regex(/^\+\d{8,15}$/) }),
  z.object({ action: z.literal("assign"), phone: z.string().regex(/^\+\d{8,15}$/), workspaceId: z.string().min(1) }),
  z.object({ action: z.literal("release"), phone: z.string().regex(/^\+\d{8,15}$/) }),
]);

export const POST = adminOnly(async (req, admin) => {
  const r = await body(req, Action);
  if ("error" in r) return r.error;
  const a = r.data;
  try {
    if (a.action === "search") return json({ available: await searchAvailable(a.country, a.areaCode || undefined) });
    if (a.action === "buy") {
      const n = await buyNumber(a.phone);
      await audit(admin, "voice.number_bought", a.phone, { sid: n.sid });
      return json({ ok: true });
    }
    if (a.action === "assign") {
      const ws = await db.workspace.findUnique({ where: { id: a.workspaceId } });
      if (!ws) return fail("Workspace not found", 404);
      const taken = await db.workspace.findFirst({ where: { id: { not: ws.id }, voice: { path: ["number"], equals: a.phone } } });
      if (taken) return fail(`${a.phone} is already used by ${taken.name}.`, 409);
      await routeNumber(platformTwilio()!, a.phone, ws.id);
      await saveVoice(ws.id, { provider: "amah", accountSid: null, authToken: null, engine: "relay", agentConnect: null, apiSecret: null, verifyServiceSid: null, number: a.phone });
      await audit(admin, "voice.number_assigned", `${a.phone} → ${ws.name}`);
      return json({ ok: true });
    }
    const ws = await db.workspace.findFirst({ where: { voice: { path: ["number"], equals: a.phone } } });
    if (ws) await saveVoice(ws.id, { number: null, enabled: false });
    await audit(admin, "voice.number_released", a.phone);
    return json({ ok: true });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Twilio error", 502);
  }
});
