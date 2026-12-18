import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import { requireMember } from "./auth";

export const json = (data: unknown, init?: number | ResponseInit) =>
  NextResponse.json(data, typeof init === "number" ? { status: init } : init);

export const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function body<T>(req: Request, schema: ZodType<T>): Promise<{ data: T } | { error: Response }> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { error: fail("Invalid JSON body") };
  }
  const r = schema.safeParse(raw);
  if (!r.success) return { error: fail(r.error.issues[0]?.message ?? "Invalid input", 422) };
  return { data: r.data };
}

type Ctx = NonNullable<Awaited<ReturnType<typeof requireMember>>>;

/** Wraps a route handler so it only runs for a signed-in workspace member. */
export function authed<P = unknown>(
  fn: (req: Request, ctx: Ctx, params: P) => Promise<Response>,
  opts: { ownerOnly?: boolean } = {},
) {
  return async (req: Request, route: { params: Promise<P> }) => {
    const ctx = await requireMember(req);
    if (!ctx) return fail("Not signed in", 401);
    if (ctx.workspace.suspended) return fail("This workspace is suspended. Please contact Amah Live support.", 403);
    if (opts.ownerOnly && ctx.role !== "OWNER") return fail("Only the workspace owner can do this", 403);
    try {
      return await fn(req, ctx, (await route?.params) as P);
    } catch (e) {
      console.error("[api]", e);
      return fail("Something went wrong on our side. Please try again.", 500);
    }
  };
}
