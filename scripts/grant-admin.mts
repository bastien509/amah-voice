// Admin: give (or remove) platform-admin rights to an existing user.
//   npx tsx scripts/grant-admin.mts <email> [--remove]
import { PrismaClient } from "@prisma/client";

const [email, flag] = process.argv.slice(2);
if (!email) {
  console.error("usage: npx tsx scripts/grant-admin.mts <email> [--remove]");
  process.exit(1);
}
const db = new PrismaClient();
const u = await db.user.update({ where: { email: email.toLowerCase() }, data: { isSuperAdmin: flag !== "--remove" } }).catch(() => null);
console.log(u ? `${u.email}: platform admin = ${u.isSuperAdmin}` : `No user with email ${email}`);
await db.$disconnect();
