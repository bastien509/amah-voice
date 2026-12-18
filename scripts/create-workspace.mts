// Admin: create (or upgrade) a customer workspace with a complimentary plan.
//   NEW_PASSWORD=... npx tsx scripts/create-workspace.mts <email> "<Name>" "<Business>" <websiteUrl> <PLAN>
// The password is read from NEW_PASSWORD so it never appears in shell history or logs.
import { randomBytes } from "node:crypto";
import { PrismaClient, type Plan } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEFAULT_WIDGET } from "../src/lib/widget-settings.ts";

const [email, name, company, website, plan = "PRO"] = process.argv.slice(2);
const password = process.env.NEW_PASSWORD;
if (!email || !name || !company || !password) {
  console.error('usage: NEW_PASSWORD=... npx tsx scripts/create-workspace.mts <email> "<Name>" "<Business>" <websiteUrl> <PLAN>');
  process.exit(1);
}
const db = new PrismaClient();
const existing = await db.user.findUnique({ where: { email: email.toLowerCase() }, include: { memberships: true } });
if (existing) {
  const wsId = existing.memberships[0]?.workspaceId;
  await db.workspace.update({ where: { id: wsId }, data: { plan: plan as Plan, subStatus: "ACTIVE" } });
  console.log(`Existing account: workspace set to ${plan}`);
} else {
  const u = await db.user.create({
    data: {
      email: email.toLowerCase(),
      name,
      passwordHash: await bcrypt.hash(password, 11),
      memberships: {
        create: {
          role: "OWNER",
          workspace: {
            create: {
              name: company,
              websiteUrl: website || null,
              publicKey: randomBytes(12).toString("base64url"),
              plan: plan as Plan,
              subStatus: "ACTIVE",
              widget: { ...DEFAULT_WIDGET, subtitle: `Questions? The ${company} team is here to help.` } as object,
              ai: { enabled: false, mode: "always", name: `${company} Assistant`, tone: "friendly and concise" },
              automations: {
                create: {
                  name: "Welcome new visitors",
                  trigger: { type: "first_visit", seconds: 20 },
                  message: `Hi! 👋 Welcome to ${company}. Can I help you with anything?`,
                },
              },
            },
          },
        },
      },
    },
    include: { memberships: { include: { workspace: true } } },
  });
  console.log(`Created ${u.email} · workspace "${company}" on ${plan} · widget key ${u.memberships[0].workspace.publicKey}`);
}
await db.$disconnect();
