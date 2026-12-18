import { createServer } from "node:http";
import next from "next";
import { attachRealtime } from "./src/server/realtime";
import { loadSettings } from "./src/server/config";
import { attachVoiceRelay } from "./src/server/voice/relay";

const port = parseInt(process.env.PORT || "3100", 10);
const dev = process.env.NODE_ENV !== "production";
const app = next({ dev, port, hostname: "0.0.0.0" });
const handle = app.getRequestHandler();

app.prepare().then(async () => {
  await loadSettings().catch((e) => console.error("[config] settings not loaded:", e));
  const server = createServer((req, res) => {
    void handle(req, res);
  });
  attachRealtime(server);
  attachVoiceRelay(server);
  server.listen(port, () => {
    console.log(`> Amah Live ready on http://localhost:${port} (${dev ? "development" : "production"})`);
  });
});
