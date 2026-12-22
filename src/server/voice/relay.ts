import type { IncomingMessage, Server as HttpServer } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer } from "ws";
import { db } from "@/lib/db";
import { VoiceSession } from "./session";
import { agentFor, TAC_WS_PATH } from "./tac";
import { verifyRelay } from "./twiml";

export const RELAY_PATH = "/voice/relay";

const refuse = (socket: Duplex) => {
  socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
  socket.destroy();
};

/**
 * Twilio Conversation Relay connects here for every AI-handled call.
 * The link is signed by /api/voice/incoming, so nobody else can open a session.
 * - /voice/relay: Amah's own session reads the socket.
 * - /voice/tac: Twilio Agent Connect reads the socket, and Amah's session answers through it.
 */
export function attachVoiceRelay(server: HttpServer) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });

  server.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = new URL(req.url ?? "/", "http://local");
    if (url.pathname !== RELAY_PATH && url.pathname !== TAC_WS_PATH) return; // Socket.IO and Next handle their own upgrades
    const params = verifyRelay(url.searchParams);
    if (!params) return refuse(socket);

    if (url.pathname === RELAY_PATH) {
      return wss.handleUpgrade(req, socket, head, (ws) => {
        const session = new VoiceSession(ws, params);
        ws.on("message", (data) => session.handle(data.toString()));
        ws.on("close", () => void session.close());
        ws.on("error", (e) => console.error("[voice ws]", e.message));
      });
    }

    void (async () => {
      const workspace = await db.workspace.findUnique({ where: { id: params.w } });
      const agent = workspace ? await agentFor(workspace)?.catch((e) => (console.error("[tac]", e instanceof Error ? e.message : e), null)) : null;
      if (!agent) return refuse(socket);
      wss.handleUpgrade(req, socket, head, (ws) => {
        const session = new VoiceSession(ws, params, agent);
        // Both read the same socket: the session takes the call's details, Agent Connect takes the turns.
        ws.on("message", (data) => session.handle(data.toString()));
        ws.on("close", () => void session.close());
        ws.on("error", (e) => console.error("[voice ws]", e.message));
        agent.voice.handleWebSocketConnection(ws);
      });
    })().catch((e) => {
      console.error("[tac] upgrade", e instanceof Error ? e.message : e);
      refuse(socket);
    });
  });
}
