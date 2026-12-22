/**
 * Twilio's Conversations suite for one business, in the business's own Twilio account:
 * a Conversation Memory store (one profile per customer, found by phone number) and a
 * Conversation Orchestrator configuration that every Agent Connect call is recorded in.
 * Made once when the owner turns it on; a retry reuses whatever an earlier try already made.
 */
import { TwilioError, type TwilioCreds } from "@/server/twilio";

const MEMORY = "https://memory.twilio.com/v1/ControlPlane";
const CONVERSATIONS = "https://conversations.twilio.com/v2/ControlPlane";
const API = (c: TwilioCreds) => `https://api.twilio.com/2010-04-01/Accounts/${c.sid}`;

/** Twilio's "Predictive and Generative AI/ML Features Addendum" isn't accepted on the account. */
export const TERMS_NOT_ACCEPTED = 20003;

export interface AgentConnectSetup {
  storeId: string;
  configurationId: string;
}

async function call<T>(c: TwilioCreds, method: "GET" | "POST" | "PATCH" | "DELETE", url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, {
    method,
    headers: {
      authorization: `Basic ${Buffer.from(`${c.sid}:${c.token}`).toString("base64")}`,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  if (r.status === 204) return undefined as T;
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new TwilioError(String(j.message ?? `Twilio answered ${r.status}`), Number(j.code ?? 0) || undefined);
  return j as T;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(get: () => Promise<T | undefined>, ms: number, step: number): Promise<T> {
  for (const end = Date.now() + ms; Date.now() < end; await wait(step)) {
    const v = await get();
    if (v) return v;
  }
  throw new Error("Twilio took too long to set this up. Please try again.");
}

/** Twilio allows only letters, digits, "-" and "_" in these names, and 32 characters for a configuration. */
export const setupName = (workspaceId: string) => `amah-${workspaceId}`.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32);

/**
 * How Twilio fills Memory, as in Twilio's own Agent Connect memory sample: one conversation per customer
 * across calls and texts, and Twilio extracts observations and summaries from it when it closes.
 */
const MEMORY_SETTINGS = { conversationGroupingType: "GROUP_BY_PROFILE", memoryExtractionEnabled: true } as const;

/** Lists give ids only (or objects, depending on the API): each one is opened to compare its name. */
async function findByName(c: TwilioCreds, list: string, key: string, one: (id: string) => string, name: string) {
  const items = (await call<Record<string, (string | { id: string; displayName?: string })[]>>(c, "GET", list))[key] ?? [];
  for (const x of items) {
    const found = typeof x === "string" || !x.displayName ? await call<{ id: string; displayName: string; status?: string }>(c, "GET", one(typeof x === "string" ? x : x.id)) : x;
    if (found.displayName === name && (!("status" in found) || !found.status || found.status === "ACTIVE")) return found.id;
  }
}

/** Creates (or finds) the memory store and the conversation configuration for one business. */
export async function setupAgentConnect(c: TwilioCreds, o: { workspaceId: string; business: string; number: string; webhookUrl: string }): Promise<AgentConnectSetup> {
  const name = setupName(o.workspaceId);
  const description = `Amah Voice for ${o.business}`.slice(0, 128);

  const findStore = () => findByName(c, `${MEMORY}/Stores?pageSize=50`, "stores", (id) => `${MEMORY}/Stores/${id}`, name);
  let storeId = await findStore();
  if (!storeId) {
    await call(c, "POST", `${MEMORY}/Stores`, { displayName: name, description });
    storeId = await until(findStore, 90_000, 3000);
  }

  const findConfiguration = () => findByName(c, `${CONVERSATIONS}/Configurations?pageSize=50`, "configurations", (id) => `${CONVERSATIONS}/Configurations/${id}`, name);
  let configurationId = await findConfiguration();
  if (!configurationId) {
    const made = await call<{ related?: { configurationId?: string } }>(c, "POST", `${CONVERSATIONS}/Configurations`, {
      displayName: name,
      description,
      ...MEMORY_SETTINGS,
      memoryStoreId: storeId,
      channelSettings: {
        // Text messages to and from the business number are captured too, so the agent remembers them on the phone.
        SMS: { statusTimeouts: { inactive: 2, closed: 3 }, captureRules: [{ from: "*", to: o.number }, { from: o.number, to: "*" }] },
        VOICE: { statusTimeouts: { inactive: 5, closed: 30 } },
      },
      statusCallbacks: [{ url: o.webhookUrl, method: "POST" }],
    });
    configurationId = made?.related?.configurationId ?? (await until(findConfiguration, 60_000, 3000));
  } else {
    // One made before memory extraction was on is brought up to date; other settings are left as they are.
    await call(c, "PATCH", `${CONVERSATIONS}/Configurations/${configurationId}`, MEMORY_SETTINGS);
  }
  // It is ready once Twilio can open it.
  await until(() => call<{ id?: string }>(c, "GET", `${CONVERSATIONS}/Configurations/${configurationId}`).then((x) => x?.id, () => undefined), 60_000, 3000);
  return { storeId, configurationId };
}

/**
 * Closes a call's conversation when the call ends, so Twilio extracts what to remember right away
 * and the customer's next call already knows it.
 */
export const closeConversation = (c: TwilioCreds, conversationId: string) =>
  call(c, "PATCH", `https://conversations.twilio.com/v2/Conversations/${conversationId}`, { status: "CLOSED" });

/** An API key for Agent Connect in the business's own account (Agent Connect needs one besides the Auth Token). */
export async function createApiKey(c: TwilioCreds): Promise<{ sid: string; secret: string }> {
  const r = await fetch(`${API(c)}/Keys.json`, {
    method: "POST",
    headers: { authorization: `Basic ${Buffer.from(`${c.sid}:${c.token}`).toString("base64")}`, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ FriendlyName: "Amah Voice (Agent Connect)" }),
    signal: AbortSignal.timeout(15_000),
  });
  const j = (await r.json().catch(() => ({}))) as { sid?: string; secret?: string; message?: string; code?: number };
  if (!r.ok || !j.sid || !j.secret) throw new TwilioError(j.message ?? `Twilio answered ${r.status}`, j.code);
  return { sid: j.sid, secret: j.secret };
}

/** Removes what setupAgentConnect made. Missing parts are fine. */
export async function removeAgentConnect(c: TwilioCreds, s: AgentConnectSetup, apiKeySid?: string) {
  const quiet = (p: Promise<unknown>) => p.catch((e) => (e instanceof TwilioError || e instanceof Error ? null : Promise.reject(e)));
  await quiet(call(c, "DELETE", `${CONVERSATIONS}/Configurations/${s.configurationId}`));
  await quiet(call(c, "DELETE", `${MEMORY}/Stores/${s.storeId}`));
  if (apiKeySid)
    await quiet(fetch(`${API(c)}/Keys/${apiKeySid}.json`, { method: "DELETE", headers: { authorization: `Basic ${Buffer.from(`${c.sid}:${c.token}`).toString("base64")}` } }));
}
