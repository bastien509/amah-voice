import { SignJWT, importPKCS8 } from "jose";
import { db } from "@/lib/db";
import { setting } from "@/server/config";

// Firebase Cloud Messaging HTTP v1, called directly (no firebase-admin dependency).
interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

let sa: { b64: string; account: ServiceAccount } | null = null;
let token: { value: string; exp: number } | null = null;

function account(): ServiceAccount | null {
  const b64 = setting("FCM_SERVICE_ACCOUNT_B64");
  if (!b64) return null;
  if (sa?.b64 !== b64) {
    sa = { b64, account: JSON.parse(Buffer.from(b64, "base64").toString("utf8")) as ServiceAccount };
    token = null;
  }
  return sa.account;
}

export const pushConfigured = () => Boolean(setting("FCM_SERVICE_ACCOUNT_B64"));

async function accessToken(a: ServiceAccount) {
  if (token && token.exp > Date.now() + 60_000) return token.value;
  const key = await importPKCS8(a.private_key, "RS256");
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/firebase.messaging" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(a.client_email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  const j = (await r.json()) as { access_token: string; expires_in: number };
  token = { value: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return token.value;
}

/** Sends a push notification to every registered device of the workspace members. */
export async function pushToWorkspace(
  workspaceId: string,
  n: { title: string; body: string; data?: Record<string, string> },
  exceptUserId?: string,
) {
  const a = account();
  if (!a) return;
  const devices = await db.device.findMany({
    where: { user: { memberships: { some: { workspaceId } } }, ...(exceptUserId ? { userId: { not: exceptUserId } } : {}) },
  });
  if (!devices.length) return;
  const bearer = await accessToken(a);
  await Promise.all(
    devices.map(async (d) => {
      const r = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, {
        method: "POST",
        headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
        body: JSON.stringify({
          message: {
            token: d.token,
            notification: { title: n.title, body: n.body.slice(0, 180) },
            data: { ...(n.data ?? {}), workspaceId },
            android: { priority: "HIGH", notification: { channel_id: "live_chat", sound: "default", icon: "ic_stat_amah", color: "#0F766E" } },
            apns: { payload: { aps: { sound: "default" } } },
          },
        }),
      }).catch(() => null);
      // Drop tokens FCM reports as gone.
      if (r && (r.status === 404 || r.status === 400)) {
        const txt = await r.text();
        if (/UNREGISTERED|INVALID_ARGUMENT/.test(txt)) await db.device.delete({ where: { id: d.id } }).catch(() => {});
      }
    }),
  );
}
