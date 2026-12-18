import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, sessionCookie, signSession } from "@/lib/auth";
import { body, fail, json } from "@/lib/api";
import { DEFAULT_WIDGET } from "@/lib/widget-settings";

const Schema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(80),
  email: z.string().trim().toLowerCase().email("Please enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  company: z.string().trim().min(2, "Please enter your business name").max(80),
  website: z.string().trim().max(200).optional().or(z.literal("")),
});

export async function POST(req: Request) {
  const r = await body(req, Schema);
  if ("error" in r) return r.error;
  const { name, email, password, company, website } = r.data;
  if (await db.user.findUnique({ where: { email } })) return fail("An account with this email already exists. Try signing in.", 409);

  let site = website || null;
  if (site && !/^https?:\/\//i.test(site)) site = `https://${site}`;

  const user = await db.user.create({
    data: {
      name,
      email,
      passwordHash: await hashPassword(password),
      memberships: {
        create: {
          role: "OWNER",
          workspace: {
            create: {
              name: company,
              websiteUrl: site,
              publicKey: randomBytes(12).toString("base64url"),
              widget: { ...DEFAULT_WIDGET, title: `Hi there 👋`, subtitle: `Questions? ${company} is here to help.` } as object,
              ai: { enabled: false, mode: "always", name: `${company} Assistant`, tone: "friendly and concise" },
              automations: {
                create: {
                  name: "Welcome new visitors",
                  trigger: { type: "time_on_page", seconds: 15 },
                  message: `Hi! 👋 Welcome to ${company}. Can I help you find something?`,
                },
              },
            },
          },
        },
      },
    },
    include: { memberships: true },
  });

  const token = await signSession({ userId: user.id, workspaceId: user.memberships[0].workspaceId });
  return json({ ok: true, token }, { headers: { "set-cookie": sessionCookie(token) } });
}
