import { authed, json } from "@/lib/api";
import { planOf } from "@/lib/plans";
import { isTwilioWa, type ChannelSettings } from "@/server/channels";
import { twilioConfigured, twilioSandboxNumber } from "@/server/twilio";

// Lists channel connections without exposing access tokens.
export const GET = authed(async (_req, { workspace }) => {
  const ch = (workspace.channels ?? {}) as ChannelSettings;
  const app = process.env.APP_URL ?? "";
  const wa = ch.whatsapp;
  return json({
    allowed: planOf(workspace.plan).channels,
    webhooks: {
      meta: `${app}/api/webhooks/meta`,
      tiktok: `${app}/api/webhooks/tiktok`,
      verifyToken: process.env.META_VERIFY_TOKEN ?? "",
    },
    // "Connect through Amah Live" (shared Twilio account) is offered when the platform has it set up.
    whatsappEasy: { available: twilioConfigured(), sandbox: twilioSandboxNumber() },
    whatsapp: !wa
      ? { connected: false }
      : isTwilioWa(wa)
        ? { connected: true, label: wa.displayPhone ?? wa.from, id: wa.from, provider: "twilio", sandbox: wa.from === twilioSandboxNumber() }
        : { connected: true, label: wa.displayPhone ?? wa.phoneNumberId, id: wa.phoneNumberId, provider: "meta" },
    messenger: ch.messenger ? { connected: true, label: ch.messenger.pageName ?? ch.messenger.pageId, id: ch.messenger.pageId } : { connected: false },
    tiktok: ch.tiktok ? { connected: true, label: ch.tiktok.displayName ?? ch.tiktok.businessId, id: ch.tiktok.businessId } : { connected: false },
  });
});
