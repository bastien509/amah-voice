import type { Workspace } from "@prisma/client";
import { db } from "@/lib/db";
import type { VoiceSettings } from "@/lib/voice-settings";
import { decryptSecret, encryptSecret } from "@/server/config";
import { platformTwilio, type TwilioCreds } from "@/server/twilio";

type RawVoice = Partial<VoiceSettings> & { authTokenEnc?: string };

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

/** Saves voice settings, keeping the encrypted token unless a new one is given (or it's cleared). */
export async function saveVoice(workspaceId: string, patch: Partial<VoiceSettings> & { authToken?: string | null }) {
  const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { voice: true } });
  const current = (ws.voice ?? {}) as RawVoice;
  const { authToken, ...rest } = patch;
  const next: RawVoice = { ...current, ...rest };
  if (authToken === null) delete next.authTokenEnc;
  else if (authToken) next.authTokenEnc = encryptSecret(authToken);
  await db.workspace.update({ where: { id: workspaceId }, data: { voice: next as object } });
}
