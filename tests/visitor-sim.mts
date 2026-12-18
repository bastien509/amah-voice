// Simulates one website visitor for manual testing (e.g. the mobile app):
//   npx tsx tests/visitor-sim.mts <widgetKey> [baseUrl] [waitSeconds]
// Browses two pages, sends a message, then prints any agent reply it receives.
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
const { io } = createRequire(import.meta.url)("socket.io-client");

const [key, base = "https://live.amah.ai", waitS = "90"] = process.argv.slice(2);
if (!key) throw new Error("usage: visitor-sim.mts <widgetKey> [baseUrl] [waitSeconds]");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);

const s = io(`${base}/visitor`, {
  transports: ["websocket"],
  auth: {
    key,
    clientId: randomBytes(8).toString("hex"),
    url: "https://maison-lin.example/products/linen-shirt",
    title: "Linen shirt",
    referrer: "https://www.instagram.com/",
    lang: "fr-HT",
    tz: "America/Port-au-Prince",
  },
});
s.on("init", () => log("visitor connected"));
s.on("message", (m: { senderType: string; body: string; author?: string }) => {
  if (m.senderType !== "VISITOR") log(`REPLY from ${m.author ?? m.senderType}: ${m.body}`);
});
s.on("agent:typing", (d: { typing: boolean; name?: string }) => d.typing && log(`${d.name ?? "agent"} is typing…`));

await wait(6000);
s.emit("page", { url: "https://maison-lin.example/cart", title: "Your cart" });
log("moved to /cart");
await wait(6000);
s.emit("typing", { text: "Is the linen shirt" });
await wait(1500);
s.emit("message", { body: "Is the linen shirt available in size M?" }, (r: unknown) => log("message sent", JSON.stringify(r)));
await wait(Number(waitS) * 1000);
s.close();
log("visitor left");
