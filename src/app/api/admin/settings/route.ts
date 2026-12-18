import { z } from "zod";
import { body, fail, json } from "@/lib/api";
import { adminOnly, audit } from "@/lib/admin";
import { describeSettings, isSettingKey, SETTINGS, saveSetting } from "@/server/config";

export const GET = adminOnly(async () => json({ settings: await describeSettings() }));

const Schema = z.object({ key: z.string(), value: z.string().max(20000) });

/** Saves one setting. An empty value removes the panel's value (the server .env value applies again). */
export const PUT = adminOnly(async (req, admin) => {
  const r = await body(req, Schema);
  if ("error" in r) return r.error;
  if (!isSettingKey(r.data.key)) return fail("Unknown setting", 422);
  if (r.data.key === "PAYPAL_ENV" && r.data.value && !["sandbox", "live"].includes(r.data.value.trim())) return fail("Use sandbox or live", 422);
  await saveSetting(r.data.key, r.data.value);
  await audit(admin, r.data.value.trim() ? "setting.update" : "setting.clear", r.data.key, SETTINGS[r.data.key].secret ? undefined : { value: r.data.value.trim() });
  return json({ settings: await describeSettings() });
});
