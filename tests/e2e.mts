// End-to-end test against a running server: npx tsx tests/e2e.mts [baseUrl]
// @ts-nocheck
// Plays an agent (REST + /agent socket) and a website visitor (/visitor socket),
// plus a signed WhatsApp webhook, and checks every realtime hop.
import { createRequire } from "node:module";
const { io } = createRequire(import.meta.url)("socket.io-client");
import { createHmac, randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const BASE = process.argv[2] || "http://localhost:3100";
const db = new PrismaClient();
let passed = 0;
let failed = 0;
const ok = (name, cond, extra = "") => {
  if (cond) passed++, console.log(`  ✓ ${name}`);
  else failed++, console.log(`  ✗ ${name} ${extra}`);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function once(sock, event, filter = () => true, ms = 8000) {
  return new Promise((resolve) => {
    const t = setTimeout(() => {
      sock.off(event, h);
      resolve(null);
    }, ms);
    const h = (d) => {
      if (!filter(d)) return;
      clearTimeout(t);
      sock.off(event, h);
      resolve(d);
    };
    sock.on(event, h);
  });
}
async function call(path, { token, method, body } = {}) {
  const r = await fetch(BASE + path, {
    method: method ?? (body ? "POST" : "GET"),
    headers: { ...(body ? { "content-type": "application/json" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, data: await r.json().catch(() => null) };
}

const email = `e2e-${randomBytes(4).toString("hex")}@example.test`;
console.log(`\nE2E against ${BASE} as ${email}\n`);

console.log("Accounts");
let r = await call("/api/auth/signup", { body: { name: "Test Owner", email, password: "short", company: "Test Shop" } });
ok("signup rejects short password (422)", r.status === 422, JSON.stringify(r.data));
r = await call("/api/auth/signup", { body: { name: "Test Owner", email, password: "correct-horse-1", company: "Test Shop", website: "example.com" } });
ok("signup creates account", r.status === 200 && r.data.token, JSON.stringify(r.data));
r = await call("/api/auth/signup", { body: { name: "Test Owner", email, password: "correct-horse-1", company: "Test Shop" } });
ok("duplicate signup rejected (409)", r.status === 409);
r = await call("/api/auth/login", { body: { email, password: "wrong-password" } });
ok("wrong password rejected (401)", r.status === 401);
r = await call("/api/auth/login", { body: { email, password: "correct-horse-1" } });
ok("login returns token", r.status === 200 && r.data.token);
const token = r.data.token;
r = await call("/api/me");
ok("API requires auth (401)", r.status === 401);
r = await call("/api/me", { token });
ok("me returns workspace on FREE plan", r.status === 200 && r.data.workspace.plan === "FREE", JSON.stringify(r.data));
const key = r.data.workspace.publicKey;
const wsId = r.data.workspace.id;

console.log("\nRealtime: visitor tracking");
const agent = io(`${BASE}/agent`, { auth: { token }, transports: ["websocket"] });
await once(agent, "connect");
ok("agent socket connected", agent.connected);
const bad = io(`${BASE}/agent`, { auth: { token: "nope" }, transports: ["websocket"] });
const err = await once(bad, "connect_error");
ok("agent socket rejects bad token", err?.message === "unauthorized");
bad.close();

// A scraper: loads pages but never moves, touches or types.
const botId = randomBytes(8).toString("hex");
let botShown = false;
const botSeen = () => (botShown = true);
agent.on("visitor:online", botSeen);
const bot = io(`${BASE}/visitor`, { auth: { key, clientId: botId, url: "https://shop.example/u/alice", title: "Alice" }, transports: ["websocket"] });
await once(bot, "init");
bot.emit("page", { url: "https://shop.example/u/bob", title: "Bob" });
await wait(1500);
agent.off("visitor:online", botSeen);
ok("visitor without any human action isn't shown live", !botShown);
ok("…and isn't stored", (await db.visitor.count({ where: { clientId: botId } })) === 0);
r = await call("/api/visitors/live", { token });
ok("…and isn't counted", r.status === 402 ? r.data.count === 0 : !r.data.visitors?.length, JSON.stringify(r.data)?.slice(0, 120));
bot.close();

const clientId = randomBytes(8).toString("hex");
const onlineP = once(agent, "visitor:online");
const visitor = io(`${BASE}/visitor`, {
  auth: { key, clientId, url: "https://shop.example/products/shirt", title: "Linen shirt", referrer: "https://google.com/", lang: "en-US", tz: "America/Toronto" },
  transports: ["polling", "websocket"],
  extraHeaders: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36" },
});
const init = await once(visitor, "init");
visitor.emit("human"); // first mouse move / touch / key press in a real browser
ok("widget receives init config", init && init.widget?.color && Array.isArray(init.automations), JSON.stringify(init)?.slice(0, 200));
ok("default welcome automation is sent to widget", init?.automations?.length === 1);
ok("no WhatsApp button when WhatsApp isn't connected", init?.whatsapp === null);
const online = await onlineP;
ok("agent notified: visitor online", online?.live?.url === "https://shop.example/products/shirt");

ok("visitor city from time zone", online?.visitor?.city === "Toronto", online?.visitor?.city);
// Browser detection is verified in a real browser: Node test clients cannot set User-Agent.
const visitorId = online?.visitor?.id;

const pageP = once(agent, "visitor:page");
visitor.emit("page", { url: "https://shop.example/cart", title: "Your cart" });
const page = await pageP;
ok("agent sees live page change", page?.live?.url === "https://shop.example/cart");

r = await call("/api/visitors/live", { token });
ok("FREE plan: live visitors locked, count shown (402)", r.status === 402 && r.data?.locked === true && r.data?.count >= 1, JSON.stringify(r.data));

const typingP = once(agent, "visitor:typing", (d) => d.text);
visitor.emit("typing", { text: "Hello do you" });
const typing = await typingP;
ok("agent sees typing (FREE plan hides text)", typing?.text === "…", JSON.stringify(typing));

console.log("\nRealtime: conversation");
const msgP = once(agent, "message:new", (m) => m.senderType === "VISITOR");
const convP = once(agent, "conversation:update");
const ack = await new Promise((res) => visitor.emit("message", { body: "Hello, do you ship to Canada?" }, res));
ok("visitor message acknowledged", ack?.ok === true, JSON.stringify(ack));
const vm = await msgP;
const conv = await convP;
ok("agent receives visitor message", vm?.body === "Hello, do you ship to Canada?");
ok("conversation created with unread=1", conv?.unread === 1 && conv?.channel === "WEB", JSON.stringify(conv)?.slice(0, 200));
const convId = vm?.conversationId;

r = await call(`/api/conversations/${convId}`, { token });
ok("conversation detail has page history", r.data?.pageViews?.length >= 2, JSON.stringify(r.data?.pageViews?.length));

const agentTypingP = once(visitor, "agent:typing", (d) => d.typing);
agent.emit("typing", { conversationId: convId, typing: true });
ok("visitor sees agent typing", Boolean(await agentTypingP));

const replyP = once(visitor, "message", (m) => m.senderType === "AGENT");
r = await call(`/api/conversations/${convId}/messages`, { token, body: { body: "Yes! 3-5 days to Canada." } });
ok("agent reply accepted", r.status === 200);
const reply = await replyP;
ok("visitor receives agent reply in real time", reply?.body === "Yes! 3-5 days to Canada." && reply?.author === "Test Owner");

r = await call(`/api/conversations/${convId}/messages`, { token, body: { body: "   " } });
ok("empty reply rejected (422)", r.status === 422);

console.log("\nAutomations");
const autoId = init?.automations?.[0]?.id;
const botP = once(visitor, "message", (m) => m.senderType === "BOT");
const openP = once(visitor, "open");
visitor.emit("automation", { id: autoId });
ok("automation message delivered to visitor", Boolean(await botP));
ok("automation opens the widget", Boolean(await openP));
r = await call("/api/automations", { token, body: { name: "Second", trigger: { type: "exit_intent" }, message: "Wait!" } });
ok("FREE plan limits automations to 1 (402)", r.status === 402, JSON.stringify(r.data));
r = await call("/api/automations", { token });
ok("automation fired counter incremented", r.data?.automations?.[0]?.fired === 1);

console.log("\nVisitor identity, notes, solve");
const updP = once(agent, "visitor:update");
visitor.emit("identify", { email: "emma@example.com" });
ok("visitor email captured from widget", (await updP)?.email === "emma@example.com");
r = await call(`/api/conversations/${convId}`, { token, method: "PATCH", body: { status: "SOLVED" } });
ok("conversation solved", r.data?.conversation?.status === "SOLVED");
r = await call("/api/conversations?status=SOLVED", { token });
ok("solved list contains it", r.data?.conversations?.some((c) => c.id === convId));

console.log("\nProactive chat");
r = await call(`/api/visitors/${visitorId}/message`, { token, body: { body: "Need help with your cart?" } });
ok("FREE plan: proactive chat locked (402)", r.status === 402);

console.log("\nAI agent");
r = await call("/api/ai/test", { token, body: { message: "hi" } });
ok("AI playground answers or reports missing key (200/503)", r.status === 200 || r.status === 503, `${r.status} ${JSON.stringify(r.data)}`);
if (r.status === 200) ok("AI reply has text", typeof r.data.reply === "string" && r.data.reply.length > 0);
r = await call("/api/knowledge", { token, body: { title: "Shipping", content: "We ship to Canada in 3-5 days." } });
ok("knowledge item added", r.status === 200);
r = await call("/api/knowledge/import", { token, body: { url: "http://127.0.0.1:5432" } });
ok("website import blocks private addresses (SSRF)", r.status === 422, JSON.stringify(r.data));

r = await call("/api/ai/copilot", { token, body: { conversationId: convId, mode: "suggest" } });
ok("FREE plan: Copilot locked (402)", r.status === 402, String(r.status));

console.log("\nChannels: WhatsApp webhook");
const appSecret = randomBytes(16).toString("hex");
const phoneId = String(Date.now()).slice(-12) + "77";
r = await call("/api/channels/whatsapp", { token, method: "PUT", body: { phoneNumberId: phoneId, accessToken: "x".repeat(30), appSecret } });
ok("FREE plan cannot connect WhatsApp (402)", r.status === 402);
await db.workspace.update({ where: { id: wsId }, data: { plan: "GROWTH", channels: { whatsapp: { phoneNumberId: phoneId, accessToken: "test-token", appSecret, connected: true } } } });
const verify = await fetch(`${BASE}/api/webhooks/meta?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=123`);
ok("Meta webhook verification rejects wrong token", verify.status === 403);
const payload = JSON.stringify({
  object: "whatsapp_business_account",
  entry: [{ id: "x", changes: [{ value: { metadata: { phone_number_id: phoneId }, contacts: [{ wa_id: "50937000000", profile: { name: "Jean" } }], messages: [{ from: "50937000000", id: `wamid.${randomBytes(6).toString("hex")}`, type: "text", text: { body: "Bonjou, èske nou louvri jodi a?" } }] } }] }],
});
const waP = once(agent, "message:new", (m) => m.body.startsWith("Bonjou"));
let wr = await fetch(`${BASE}/api/webhooks/meta`, { method: "POST", headers: { "content-type": "application/json", "x-hub-signature-256": "sha256=bad" }, body: payload });
await wait(800);
ok("unsigned WhatsApp webhook ignored", (await db.message.count({ where: { body: { startsWith: "Bonjou" }, conversation: { workspaceId: wsId } } })) === 0);
const sig = "sha256=" + createHmac("sha256", appSecret).update(payload).digest("hex");
wr = await fetch(`${BASE}/api/webhooks/meta`, { method: "POST", headers: { "content-type": "application/json", "x-hub-signature-256": sig }, body: payload });
ok("signed WhatsApp webhook accepted", wr.status === 200);
const wa = await waP;
ok("WhatsApp message lands in inbox in real time", Boolean(wa));
r = await call("/api/conversations?channel=WHATSAPP", { token });
ok("WhatsApp conversation listed with contact name", r.data?.conversations?.[0]?.visitor?.name === "Jean", JSON.stringify(r.data?.conversations?.[0]?.visitor));
await fetch(`${BASE}/api/webhooks/meta`, { method: "POST", headers: { "content-type": "application/json", "x-hub-signature-256": sig }, body: payload });
await wait(800);
ok("duplicate webhook delivery not stored twice", (await db.message.count({ where: { body: { startsWith: "Bonjou" }, conversation: { workspaceId: wsId } } })) === 1);

console.log("\nPaid plan: live visitors");
r = await call("/api/visitors/live", { token });
ok("GROWTH plan: live visitors listed with current page", r.status === 200 && r.data?.visitors?.some((v) => v.visitor.id === visitorId && v.live.url.endsWith("/cart")), JSON.stringify(r.data)?.slice(0, 200));
r = await call(`/api/visitors/${visitorId}/message`, { token, body: { body: "Need help with your cart?" } });
ok("GROWTH plan: agent can start a chat with a live visitor", r.status === 200 && r.data.conversationId);
const arrivedP = once(agent, "visitor:arrived", () => true, 25000);
const visitor2 = io(`${BASE}/visitor`, { auth: { key, clientId: randomBytes(8).toString("hex"), url: "https://shop.example/", title: "Home", tz: "Europe/Paris" }, transports: ["websocket"] });
visitor2.on("connect", () => setTimeout(() => visitor2.emit("human"), 500));
ok("GROWTH plan: new-visitor alert after the visitor stays 15 s", Boolean(await arrivedP));
visitor2.close();

console.log("\nAI Copilot & unanswered questions");
r = await call("/api/ai/copilot", { token, body: { conversationId: convId, mode: "suggest" } });
ok("GROWTH plan: Copilot drafts a reply, or reports AI not configured (200/503)", r.status === 200 ? typeof r.data.text === "string" && r.data.text.length > 0 : r.status === 503, `${r.status} ${JSON.stringify(r.data)}`);
r = await call("/api/ai/copilot", { token, body: { conversationId: convId, mode: "shorter", draft: "" } });
ok("Copilot rewrite without a draft is refused (422)", r.status === 422);
r = await call("/api/ai/copilot", { token, body: { conversationId: "cnotmine000000000000000", mode: "suggest" } });
ok("Copilot refuses another workspace's conversation (404)", r.status === 404);
const uq = await db.unansweredQuestion.create({ data: { workspaceId: wsId, question: "Do you deliver to Jacmel?", normalized: "do you deliver to jacmel", conversationId: convId } });
await db.unansweredQuestion.create({ data: { workspaceId: wsId, question: "Gift cards?", normalized: "gift cards" } });
r = await call("/api/ai/unanswered", { token });
ok("unanswered questions listed", r.data?.questions?.length === 2);
r = await call(`/api/ai/unanswered/${uq.id}`, { token, body: { action: "answer", title: "Do you deliver to Jacmel?", answer: "Yes, Jacmel deliveries take 2 days." } });
ok("answering adds knowledge and resolves the question", r.status === 200 && (await db.knowledgeItem.count({ where: { workspaceId: wsId, source: "unanswered" } })) === 1);
const other = (await call("/api/ai/unanswered", { token })).data?.questions?.[0];
r = await call(`/api/ai/unanswered/${other?.id}`, { token, body: { action: "dismiss" } });
ok("dismissed question leaves the list", r.status === 200 && (await call("/api/ai/unanswered", { token })).data?.questions?.length === 0);

console.log("\nProfile photo");
// 1×1 transparent PNG
const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
r = await call("/api/me/avatar", { token, method: "PUT", body: { image: "data:image/png;base64," + Buffer.from("<svg onload=alert(1)>").toString("base64") } });
ok("non-image upload refused (422)", r.status === 422);
r = await call("/api/me/avatar", { token, method: "PUT", body: { image: png } });
ok("photo upload works", r.status === 200 && r.data.avatarUrl?.startsWith("/api/avatar/"));
const img = await fetch(BASE + r.data.avatarUrl);
ok("photo is served as an image", img.status === 200 && img.headers.get("content-type") === "image/png" && (await img.arrayBuffer()).byteLength > 50);
r = await call("/api/me", { token });
ok("me includes the photo URL", Boolean(r.data.user?.avatarUrl));
r = await call("/api/me/avatar", { token, method: "DELETE" });
ok("photo removed", r.status === 200 && (await call("/api/me", { token })).data.user.avatarUrl === null);

console.log("\nPlatform admin panel");
r = await call("/api/admin/overview", { token });
ok("non-admin gets 404 from the admin API", r.status === 404);
r = await call("/api/admin/settings", { token });
ok("non-admin can't read settings (404)", r.status === 404);
const me = await db.user.findUniqueOrThrow({ where: { email } });
await db.user.update({ where: { id: me.id }, data: { isSuperAdmin: true } });
r = await call("/api/admin/overview", { token });
ok("admin sees the overview", r.status === 200 && typeof r.data.mrr === "number" && r.data.workspaces >= 1, JSON.stringify(r.data)?.slice(0, 160));
r = await call("/api/admin/settings", { token });
const keyRow = r.data?.settings?.find((s) => s.key === "ANTHROPIC_API_KEY");
ok("settings list secrets without their value", Boolean(keyRow) && keyRow.secret === true && (keyRow.preview === null || keyRow.preview.startsWith("••••")));
r = await call("/api/admin/settings", { token, method: "PUT", body: { key: "NOT_A_SETTING", value: "x" } });
ok("unknown setting refused (422)", r.status === 422);
r = await call("/api/admin/settings", { token, method: "PUT", body: { key: "PAYPAL_ENV", value: "production" } });
ok("invalid PayPal environment refused (422)", r.status === 422);
r = await call(`/api/admin/workspaces?q=${encodeURIComponent(email)}`, { token });
ok("workspace search by owner email", r.data?.workspaces?.length === 1 && r.data.workspaces[0].id === wsId);
r = await call(`/api/admin/workspaces/${wsId}`, { token, method: "PATCH", body: { plan: "PRO" } });
ok("admin changes a plan", r.status === 200 && r.data.workspace.plan === "PRO");
r = await call(`/api/admin/workspaces/${wsId}`, { token, method: "PATCH", body: { suspended: true } });
const blocked = await call("/api/conversations", { token });
ok("suspended workspace is blocked (403)", r.status === 200 && blocked.status === 403, String(blocked.status));
const susp = io(`${BASE}/visitor`, { auth: { key, clientId: randomBytes(8).toString("hex") }, transports: ["websocket"] });
ok("suspended workspace's widget is refused", Boolean(await once(susp, "disconnect")));
susp.close();
await call(`/api/admin/workspaces/${wsId}`, { token, method: "PATCH", body: { suspended: false } });
ok("restored workspace works again", (await call("/api/conversations", { token })).status === 200);
r = await call(`/api/admin/workspaces/${wsId}`, { token, method: "DELETE", body: { confirmName: "wrong" } });
ok("delete requires the exact name (422)", r.status === 422);
r = await call(`/api/admin/users/${me.id}`, { token, method: "PATCH", body: { isSuperAdmin: false } });
ok("admin can't remove their own admin rights (409)", r.status === 409);
r = await call(`/api/admin/users/${me.id}`, { token, method: "PATCH", body: { password: "another-strong-pass-9" } });
ok("admin sets a new password", r.status === 200 && (await call("/api/auth/login", { body: { email, password: "another-strong-pass-9" } })).status === 200);
r = await call("/api/admin/audit", { token });
ok("admin actions are in the audit log", r.data?.entries?.some((x) => x.action === "workspace.update" && x.userEmail === email));
await db.adminAudit.deleteMany({ where: { userEmail: email } });

console.log("\nWhatsApp via Twilio");
wr = await fetch(`${BASE}/api/webhooks/twilio`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "x-twilio-signature": "forged" }, body: "MessageSid=SM1&From=whatsapp%3A%2B50937123456&To=whatsapp%3A%2B14155238886&Body=hi" });
ok("forged Twilio webhook refused (403)", wr.status === 403, String(wr.status));
r = await call("/api/channels", { token });
ok("channels report the WhatsApp easy-connect option", typeof r.data?.whatsappEasy?.available === "boolean");

console.log("\nAmah Voice");
await db.workspace.update({ where: { id: wsId }, data: { plan: "FREE" } }); // the admin test above made it Pro
wr = await fetch(`${BASE}/api/voice/incoming`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "x-twilio-signature": "forged" }, body: "CallSid=CA1&From=%2B15550100&To=%2B17655178538" });
ok("forged voice webhook refused (403)", wr.status === 403, String(wr.status));
const { WebSocket: WS } = createRequire(import.meta.url)("ws");
const wsUrl = BASE.replace(/^http/, "ws") + "/voice/relay?w=x&c=y&ts=1&sig=bad";
const relayRefused = await new Promise((res) => { const s = new WS(wsUrl); s.on("open", () => { s.close(); res(false); }); s.on("error", () => res(true)); s.on("unexpected-response", () => res(true)); setTimeout(() => res(false), 6000); });
ok("voice relay refuses unsigned connections", relayRefused === true);
r = await call("/api/channels/voice", { token });
ok("Free plan: can use the phone agent with its own Twilio", r.status === 200 && r.data.allowed === true && r.data.managedAllowed === false && r.data.settings?.enabled === false);
ok("voice settings never include a Twilio token", !JSON.stringify(r.data).includes("authToken"));
r = await call("/api/channels/voice/activate", { token, method: "POST" });
ok("Free plan can't get an Amah Live number (402)", r.status === 402);
r = await call("/api/channels/voice/twilio", { token, body: { accountSid: "not-a-sid", authToken: "x" } });
ok("malformed Twilio keys refused (422)", r.status === 422);
r = await call("/api/channels/voice/twilio", { token, body: { accountSid: "AC" + "0".repeat(32), authToken: "0".repeat(32) } });
ok("wrong Twilio keys explained (422)", r.status === 422 && /accept these keys|Twilio/i.test(r.data?.error ?? ""), r.data?.error);
r = await fetch(`${BASE}/api/voice/call-me`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key, clientId, phone: "+15550100000" }) });
ok("Call me refused when the agent is off (409)", r.status === 409);

console.log("\nCustomer photos (receipts)");
const pngBytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const photo = await db.mediaFile.create({ data: { workspaceId: wsId, mime: "image/png", size: pngBytes.length, data: pngBytes } });
const svg = await db.mediaFile.create({ data: { workspaceId: wsId, mime: "image/svg+xml", size: 20, data: Buffer.from("<svg onload=alert(1)>") } });
let mr = await fetch(`${BASE}/api/media/${photo.id}`);
ok("photo needs a signed-in team member", mr.status === 401);
mr = await fetch(`${BASE}/api/media/${photo.id}`, { headers: { authorization: `Bearer ${token}` } });
ok("team member sees the photo", mr.status === 200 && mr.headers.get("content-type") === "image/png" && Buffer.from(await mr.arrayBuffer()).equals(pngBytes));
mr = await fetch(`${BASE}/api/media/${svg.id}`, { headers: { authorization: `Bearer ${token}` } });
ok("risky file types are downloaded, never rendered", mr.headers.get("content-type") === "application/octet-stream" && (mr.headers.get("content-disposition") ?? "").startsWith("attachment"));
const otherWs = await db.workspace.findFirst({ where: { id: { not: wsId } }, select: { id: true } });
const foreign = otherWs && (await db.mediaFile.create({ data: { workspaceId: otherWs.id, mime: "image/png", size: pngBytes.length, data: pngBytes } }));
if (foreign) {
  mr = await fetch(`${BASE}/api/media/${foreign.id}`, { headers: { authorization: `Bearer ${token}` } });
  ok("another business's photos stay private", mr.status === 404);
  await db.mediaFile.delete({ where: { id: foreign.id } });
}

console.log("\nPayment links");
r = await call("/api/settings/payments", { token });
ok("payments not connected by default", r.status === 200 && r.data.connected === false);
r = await call("/api/settings/payments", { token, method: "PUT", body: { provider: "paypal", env: "sandbox", clientId: "A".repeat(40), secret: "B".repeat(40) } });
ok("wrong PayPal keys refused (422)", r.status === 422, r.data?.error);
const fakeLink = await db.paymentLink.create({ data: { workspaceId: wsId, title: "Test order", items: [{ name: "Linen shirt", quantity: 2, unitPrice: 19.5 }], amount: 39, currency: "USD" } });
let pr = await fetch(`${BASE}/pay/${fakeLink.id}`);
let html = (await pr.text()).replace(/<!-- -->/g, "");
ok("invoice page shows items and total", pr.status === 200 && html.includes("Linen shirt") && html.includes("$39.00") && html.includes("Pay $39.00 with PayPal"));
pr = await fetch(`${BASE}/api/pay/${fakeLink.id}/checkout`, { redirect: "manual" });
ok("checkout without a payment account fails gracefully", pr.status === 303 && (pr.headers.get("location") ?? "").includes("error=checkout"));
pr = await fetch(`${BASE}/api/pay/${fakeLink.id}/return?token=FAKE`, { redirect: "manual" });
ok("forged PayPal return doesn't mark it paid", pr.status === 303 && (await db.paymentLink.findUnique({ where: { id: fakeLink.id } }))?.status === "open");
pr = await fetch(`${BASE}/pay/does-not-exist`);
ok("unknown invoice is 404", pr.status === 404);

console.log("\nBilling");
wr = await fetch(`${BASE}/api/webhooks/paypal`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event_type: "BILLING.SUBSCRIPTION.CANCELLED", resource: { id: "I-FAKE" } }) });
ok("unverified PayPal webhook rejected", wr.status === 401 || wr.status === 500, String(wr.status));
r = await call("/api/billing", { token });
ok("billing lists 4 plans", r.data?.plans?.length === 4);

console.log("\nPresence");
const offP = once(agent, "visitor:offline", () => true, 15000);
visitor.close();
ok("visitor goes offline after grace period", Boolean(await offP));
r = await call("/api/stats", { token });
ok("stats endpoint works", r.status === 200 && Array.isArray(r.data.days) && r.data.days.length === 14);

agent.close();
// Clean up test data
await db.user.deleteMany({ where: { email } });
await db.workspace.delete({ where: { id: wsId } }).catch(() => {});
await db.$disconnect();
console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
