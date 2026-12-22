// Amah Voice: per-workspace settings for the AI phone agent (shared by server and dashboard).

export type VoiceGender = "female" | "male";

export const VOICE_LANGUAGES = [
  { code: "en-US", label: "English", greeting: "Hi, thanks for calling {business}! How can I help you today?" },
  { code: "fr-FR", label: "French", greeting: "Bonjour, merci d'avoir appelé {business} ! Comment puis-je vous aider ?" },
  { code: "es-US", label: "Spanish", greeting: "¡Hola, gracias por llamar a {business}! ¿En qué puedo ayudarle?" },
  { code: "pt-BR", label: "Portuguese", greeting: "Olá, obrigado por ligar para {business}! Como posso ajudar?" },
] as const;
export type VoiceLanguage = (typeof VOICE_LANGUAGES)[number]["code"];

/** ElevenLabs v4 voices (multilingual: one voice speaks every enabled language). */
export const VOICES: Record<VoiceGender, { id: string; label: string }> = {
  female: { id: "21m00Tcm4TlvDq8ikWAM-v4", label: "Rachel (warm, female)" },
  male: { id: "UgBBYS2sOqTuMpoF3BR0-v4", label: "Mark (calm, male)" },
};

export interface VoiceSettings {
  /** Turned on by the owner. Calls are answered only when on and a number is assigned. */
  enabled: boolean;
  /**
   * "own": the seller's own Twilio account and number (any plan; Twilio bills them).
   * "amah": a number from Amah Live's pool (Pro).
   */
  provider: "own" | "amah";
  /** The seller's Twilio Account SID when provider is "own" (public identifier; the token is stored encrypted, server-side only). */
  accountSid: string | null;
  /** The Twilio number answering calls (E.164). */
  number: string | null;
  agentName: string;
  greeting: string; // empty = the default greeting of the first language
  voice: VoiceGender;
  languages: VoiceLanguage[]; // first one is the default; 2+ = automatic language detection
  /** Where to send callers who ask for a person (E.164). Empty = take a message instead. */
  transferTo: string;
  /** Extra rules for phone calls, on top of the AI agent's knowledge. */
  instructions: string;
  /** Let the agent text a recap or link to the caller on WhatsApp during the call. */
  whatsappFollowup: boolean;
  /** Visitors can ask to be called from the website chat ("Call me"). */
  callMe: boolean;
  maxCallMinutes: number;
  /** Let the agent create payment links (invoice + PayPal checkout) during calls. Needs a connected payment account. */
  paymentLinks: boolean;
  /** Highest total the agent may put on one payment link. */
  maxPaymentAmount: number;
  /**
   * How calls reach the agent. "relay": Amah's own Conversation Relay session.
   * "tac": Twilio Agent Connect, with every call recorded in Conversation Orchestrator and the
   * customer remembered in Conversation Memory (needs `agentConnect`).
   */
  engine: "relay" | "tac";
  /** The Twilio Verify service that texts "Call me" visitors their code, made on first use in the business's own account. */
  verifyServiceSid: string | null;
  /** Twilio ids made when Agent Connect was turned on (the API key secret is stored encrypted, server-side only). */
  agentConnect: {
    apiKeySid: string;
    storeId: string;
    configurationId: string;
    /** Twilio Conversation Intelligence, set up with Agent Connect (older setups may not have it). */
    intelligenceId?: string;
    outcomeOperatorId?: string;
    watchOperatorId?: string;
  } | null;
}

export const DEFAULT_VOICE: VoiceSettings = {
  enabled: false,
  provider: "own",
  accountSid: null,
  number: null,
  agentName: "Ava",
  greeting: "",
  voice: "female",
  languages: ["en-US", "fr-FR"],
  transferTo: "",
  instructions: "",
  whatsappFollowup: true,
  callMe: true,
  maxCallMinutes: 10,
  paymentLinks: true,
  maxPaymentAmount: 500,
  engine: "relay",
  agentConnect: null,
  verifyServiceSid: null,
};

export function voiceSettings(raw: unknown): VoiceSettings {
  // authTokenEnc and apiSecretEnc are stored next to the settings but must never reach the browser.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { authTokenEnc, apiSecretEnc, ...r } = (raw && typeof raw === "object" ? raw : {}) as Partial<VoiceSettings> & { authTokenEnc?: string; apiSecretEnc?: string };
  const langs = (r.languages ?? DEFAULT_VOICE.languages).filter((l) => VOICE_LANGUAGES.some((v) => v.code === l));
  // Settings saved before sellers could bring their own Twilio used Amah Live's numbers.
  const provider = r.provider ?? (r.number && !r.accountSid ? "amah" : "own");
  // Agent Connect runs only once its Twilio parts exist.
  const engine = r.engine === "tac" && r.agentConnect ? "tac" : "relay";
  return { ...DEFAULT_VOICE, ...r, provider, engine, languages: langs.length ? langs : ["en-US"] };
}

export function defaultGreeting(s: VoiceSettings, business: string) {
  const lang = VOICE_LANGUAGES.find((l) => l.code === s.languages[0]) ?? VOICE_LANGUAGES[0];
  return lang.greeting.replace("{business}", business);
}
