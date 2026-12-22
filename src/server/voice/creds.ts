import type { Workspace } from "@prisma/client";
import { db } from "@/lib/db";
import type { VoiceSettings } from "@/lib/voice-settings";
import { decryptSecret, encryptSecret } from "@/server/config";
import { platformTwilio, type TwilioCreds } from "@/server/twilio";

type RawVoice = Partial<VoiceSettings> & { authTokenEnc?: string; apiSecretEnc?: string };

/** The Twilio account that runs this workspace's phone agent: the seller's own, or Amah Live's. */
export function voiceCreds(ws: Pick<Workspace, "voice">): TwilioCreds | null {
  const v = (ws.voice ?? {}) as RawVoice;
  if (v.provider === "own") {
    if (!v.accountSid || !v.authTokenEnc) return null;
    try {
      return { sid: v.accountSid, token: decryptSecret(v.authTokenEnc) };
    } catch {
      return null;
    }
  }
  return platformTwilio();
}

/** The API key Agent Connect uses in this workspace's Twilio account, or null when it isn't set up. */
export function agentConnectKey(ws: Pick<Workspace, "voice">): { sid: string; secret: string } | null {
  const v = (ws.voice ?? {}) as RawVoice;
  if (!v.agentConnect?.apiKeySid || !v.apiSecretEnc) return null;
  try {
    return { sid: v.agentConnect.apiKeySid, secret: decryptSecret(v.apiSecretEnc) };
  } catch {
    return null;
  }
}

/** Saves voice settings, keeping the encrypted token and key secret unless new ones are given (or they're cleared). */
export async function saveVoice(workspaceId: string, patch: Partial<VoiceSettings> & { authToken?: string | null; apiSecret?: string | null }) {
  const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { voice: true } });
  const current = (ws.voice ?? {}) as RawVoice;
  const { authToken, apiSecret, ...rest } = patch;
  const next: RawVoice = { ...current, ...rest };
  if (authToken === null) delete next.authTokenEnc;
  else if (authToken) next.authTokenEnc = encryptSecret(authToken);
  if (apiSecret === null) delete next.apiSecretEnc;
  else if (apiSecret) next.apiSecretEnc = encryptSecret(apiSecret);
  await db.workspace.update({ where: { id: workspaceId }, data: { voice: next as object } });
}
