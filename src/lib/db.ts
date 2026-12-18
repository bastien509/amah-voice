import { PrismaClient } from "@prisma/client";

// Profile photo bytes are only read by /api/avatar/[id] (which selects them explicitly).
const make = () => new PrismaClient({ omit: { user: { avatar: true } } });

const g = globalThis as unknown as { __prisma?: ReturnType<typeof make> };

export const db = g.__prisma ?? make();
g.__prisma = db;
