import { authed, json } from "@/lib/api";
import { buildMe } from "@/lib/me";

export const GET = authed(async (_req, { user, workspace, role }) => json(await buildMe(user, workspace, role)));
