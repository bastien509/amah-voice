import { clearCookie } from "@/lib/auth";
import { json } from "@/lib/api";

export async function POST() {
  return json({ ok: true }, { headers: { "set-cookie": clearCookie() } });
}
