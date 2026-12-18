import { db } from "@/lib/db";
import { authed, json } from "@/lib/api";
import { convDto } from "@/server/hub";

export const GET = authed(async (req, { workspace }) => {
  const url = new URL(req.url);
  const status = url.searchParams.get("status") === "SOLVED" ? "SOLVED" : "OPEN";
  const channel = url.searchParams.get("channel");
  const q = url.searchParams.get("q")?.trim();
  const list = await db.conversation.findMany({
    where: {
      workspaceId: workspace.id,
      status,
      // Chats that only hold an automated greeting stay out of the inbox until someone writes.
      messages: { some: { senderType: { in: ["VISITOR", "AGENT"] } } },
      ...(channel && ["WEB", "WHATSAPP", "MESSENGER", "TIKTOK"].includes(channel) ? { channel: channel as never } : {}),
      ...(q
        ? {
            OR: [
              { lastMessage: { contains: q, mode: "insensitive" } },
              { visitor: { name: { contains: q, mode: "insensitive" } } },
              { visitor: { email: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    orderBy: { lastMessageAt: "desc" },
    take: 100,
    include: { visitor: true },
  });
  return json({ conversations: list.map(convDto) });
});
