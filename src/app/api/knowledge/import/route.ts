import { z } from "zod";
import { authed, body, fail, json } from "@/lib/api";
import { assertPublicUrl } from "@/lib/safe-url";
import { importWebsite } from "@/server/ai";

const Schema = z.object({ url: z.string().trim().min(4, "Enter your website address") });

export const POST = authed(async (req, { workspace }) => {
  const r = await body(req, Schema);
  if ("error" in r) return r.error;
  let url = r.data.url;
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  try {
    await assertPublicUrl(url);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Invalid address", 422);
  }
  const n = await importWebsite(workspace.id, url, 10, assertPublicUrl);
  if (!n) return fail("We couldn't read any pages from that website. Check the address, or add answers manually.", 422);
  return json({ imported: n });
});
