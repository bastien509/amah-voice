import { db } from "@/lib/db";
import { hub } from "@/server/hub";

export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ ok: true, realtime: Boolean(hub.io) });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
