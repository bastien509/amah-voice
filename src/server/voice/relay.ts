import type { IncomingMessage, Server as HttpServer } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer } from "ws";
import { VoiceSession } from "./session";
import { verifyRelay } from "./twiml";

export const RELAY_PATH = "/voice/relay";

/**
 * Twilio Conversation Relay connects here for every AI-handled call.
 * The link is signed by /api/voice/incoming, so nobody else can open a session.
 */
export function attachVoiceRelay(server: HttpServer) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });

  server.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = new URL(req.url ?? "/", "http://local");
    if (url.pathname !== RELAY_PATH) return; // Socket.IO and Next handle their own upgrades
    const params = verifyRelay(url.searchParams);
    if (!params) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      const session = new VoiceSession(ws, params);
      ws.on("message", (data) => session.handle(data.toString()));
      ws.on("close", () => void session.close());
      ws.on("error", (e) => console.error("[voice ws]", e.message));
    });
  });
}
