import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";

/**
 * Platform settings editable from /adminpanel. A value saved there overrides the
 * server's environment variable of the same name and takes effect without a restart.
 * Secret values are encrypted at rest (AES-256-GCM) and never sent back to the browser.
 */
export const SETTINGS = {
  ANTHROPIC_API_KEY: { group: "AI", label: "Claude API key", secret: true, hint: "From console.anthropic.com → API keys" },
  ANTHROPIC_WORKSPACE_ID: { group: "AI", label: "Claude workspace ID", secret: false, hint: "Only for keys not tied to a workspace: Console → Settings → Workspaces (wrkspc_…)" },
  AI_MODEL: { group: "AI", label: "Default AI model", secret: false, hint: "claude-haiku-5-5 (recommended, lowest cost)" },
  AI_MODEL_PRO: { group: "AI", label: "Smart AI model (Pro plan)", secret: false, hint: "claude-sonnet-5-5" },
  PAYPAL_ENV: { group: "PayPal", label: "Environment", secret: false, hint: "sandbox or live" },
  PAYPAL_CLIENT_ID: { group: "PayPal", label: "Client ID", secret: false, hint: "PayPal Developer → Apps & Credentials" },
  PAYPAL_CLIENT_SECRET: { group: "PayPal", label: "Client secret", secret: true, hint: "" },
  PAYPAL_WEBHOOK_ID: { group: "PayPal", label: "Webhook ID", secret: false, hint: "Webhook URL: https://live.amah.ai/api/webhooks/paypal" },
  PAYPAL_PLAN_STARTER: { group: "PayPal", label: "Starter plan ID", secret: false, hint: "P-…" },
  PAYPAL_PLAN_GROWTH: { group: "PayPal", label: "Growth plan ID", secret: false, hint: "P-…" },
  PAYPAL_PLAN_PRO: { group: "PayPal", label: "Pro plan ID", secret: false, hint: "P-…" },
  TWILIO_ACCOUNT_SID: { group: "WhatsApp", label: "Twilio Account SID", secret: false, hint: "Twilio console home page (starts with AC)" },
  TWILIO_AUTH_TOKEN: { group: "WhatsApp", label: "Twilio Auth Token", secret: true, hint: "Twilio console → Account info → Auth Token" },
  TWILIO_WA_FOLLOWUP_TEMPLATE: { group: "WhatsApp", label: "Call follow-up template (Content SID)", secret: false, hint: "Approved WhatsApp template (HX…) the phone agent uses outside WhatsApp's 24-hour window" },
  TWILIO_WHATSAPP_SANDBOX: { group: "WhatsApp", label: "Sandbox number (testing)", secret: false, hint: "Optional. Twilio's WhatsApp sandbox number, e.g. +14155238886" },
  META_APP_SECRET: { group: "Channels", label: "Meta app secret (platform app)", secret: true, hint: "Optional: customers can use their own" },
  TIKTOK_CLIENT_SECRET: { group: "Channels", label: "TikTok client secret (platform app)", secret: true, hint: "Optional" },
  FCM_SERVICE_ACCOUNT_B64: { group: "Push", label: "Firebase service account (base64)", secret: true, hint: "Already set on the server" },
} as const;

export type SettingKey = keyof typeof SETTINGS;
export const isSettingKey = (k: string): k is SettingKey => Object.hasOwn(SETTINGS, k);

const g = globalThis as unknown as { __settings?: Map<string, string>; __settingsVersion?: number };
const cache = (g.__settings ??= new Map());

/** Current value: admin panel value if set, otherwise the environment variable. */
export function setting(key: SettingKey): string | undefined {
  const v = cache.get(key);
  if (v !== undefined && v !== "") return v;
  const env = process.env[key];
  return env ? env : undefined;
}

/** Changes whenever settings change, so clients built from them can be recreated. */
export const settingsVersion = () => g.__settingsVersion ?? 0;

function encKey() {
  const base = process.env.SETTINGS_SECRET || process.env.JWT_SECRET;
  if (!base) throw new Error("SETTINGS_SECRET or JWT_SECRET must be set to store secrets");
  return createHash("sha256").update(`amah-live-settings:${base}`).digest();
}

function encrypt(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", encKey(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1:${iv.toString("base64")}:${c.getAuthTag().toString("base64")}:${data.toString("base64")}`;
}

function decrypt(stored: string) {
  const [v, iv, tag, data] = stored.split(":");
  if (v !== "v1") throw new Error("Unknown secret format");
  const d = createDecipheriv("aes-256-gcm", encKey(), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
}

/** Loads saved settings into memory. Called at server start and after every change. */
export async function loadSettings() {
  const rows = await db.platformSetting.findMany();
  cache.clear();
  for (const r of rows) {
    try {
      cache.set(r.key, r.secret ? decrypt(r.value) : r.value);
    } catch (e) {
      console.error(`[config] could not read setting ${r.key}:`, e instanceof Error ? e.message : e);
    }
  }
  g.__settingsVersion = (g.__settingsVersion ?? 0) + 1;
}

export async function saveSetting(key: SettingKey, value: string) {
  const def = SETTINGS[key];
  const trimmed = value.trim();
  if (!trimmed) {
    await db.platformSetting.deleteMany({ where: { key } });
  } else {
    const stored = def.secret ? encrypt(trimmed) : trimmed;
    await db.platformSetting.upsert({
      where: { key },
      create: { key, value: stored, secret: def.secret },
      update: { value: stored, secret: def.secret },
    });
  }
  await loadSettings();
}

/** What the admin panel may see: never the secret itself. */
export async function describeSettings() {
  const saved = new Set((await db.platformSetting.findMany({ select: { key: true } })).map((r) => r.key));
  return (Object.keys(SETTINGS) as SettingKey[]).map((key) => {
    const def = SETTINGS[key];
    const value = setting(key);
    return {
      key,
      ...def,
      source: saved.has(key) ? "admin" : process.env[key] ? "server" : "missing",
      isSet: Boolean(value),
      preview: !value ? null : def.secret ? `••••${value.slice(-4)}` : value,
    };
  });
}

/** Exposed for unit tests only. */
export const __crypto = { encrypt, decrypt };

/** Encrypts a per-workspace secret (e.g. a seller's own Twilio Auth Token) the same way as platform settings. */
export const encryptSecret = encrypt;
export const decryptSecret = decrypt;
