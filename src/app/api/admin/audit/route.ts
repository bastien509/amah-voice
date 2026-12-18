import { db } from "@/lib/db";
import { json } from "@/lib/api";
import { adminOnly } from "@/lib/admin";

export const GET = adminOnly(async () => json({ entries: await db.adminAudit.findMany({ orderBy: { createdAt: "desc" }, take: 200 }) }));
