import { z } from "zod";
import { body, json } from "@/lib/api";
import { adminOnly } from "@/lib/admin";
import { testAnthropic } from "@/server/ai";
import { testPaypal } from "@/server/paypal";
import { testTwilio } from "@/server/twilio";

const Schema = z.object({ service: z.enum(["ai", "paypal", "twilio"]) });

/** Checks that saved credentials work. Free calls only (model list, PayPal token). */
export const POST = adminOnly(async (req) => {
  const r = await body(req, Schema);
  if ("error" in r) return r.error;
  try {
    const message = r.data.service === "ai" ? await testAnthropic() : r.data.service === "twilio" ? await testTwilio() : await testPaypal();
    return json({ ok: true, message });
  } catch (e) {
    return json({ ok: false, message: e instanceof Error ? e.message : "Connection failed" });
  }
});
