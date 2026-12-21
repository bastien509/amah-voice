# Amah Voice — an AI phone agent for any website, in one widget

**Amah Voice** gives any online seller an AI receptionist that answers the phone, calls website visitors back in seconds, and hands the call to a human when needed — all from the same one-line chat widget they already paste into their site.

It is part of **[Amah Live](https://live.amah.ai)**, a live-chat and customer-messaging platform for small businesses (website chat, live visitor tracking, WhatsApp, Messenger and an AI agent in one inbox). Amah Voice adds the phone, powered by **Twilio Conversation Relay** and **Claude**.

> Built for the Twilio Voice AI Hackathon — **Track 1: The Voice AI Agent**.

---

## The problem

Small businesses lose customers every time the phone rings and nobody answers: the owner is serving someone, driving, or asleep. Phone menus push callers away, and "real" AI call centers are built for enterprises, not for a shop, a salon or a creator platform. Many of these businesses also serve customers in several languages.

## What Amah Voice does

- **Answers your business number 24/7** with a natural voice that handles interruptions, and switches automatically between **English, French, Spanish and Portuguese** to match the caller.
- **"Call me" from the website.** A visitor taps *Talk to us by phone* in the chat widget, types their number, and the AI agent calls them within seconds — already knowing **which page they are looking at**.
- **Shows things on the caller's screen while talking.** During a "Call me" call, the agent pushes live cards into the visitor's chat window — a plan, a product, a page with a button — and says "I've put it on your screen". Buttons can only open the business's own website.
- **Closes the sale on the call.** After confirming items and total out loud (prices only from the business knowledge), the agent creates an **invoice with a "Pay now" PayPal link**. The card appears live on the caller's screen and can be sent on WhatsApp. When the customer pays, the card turns **Paid ✓**, the team is notified, and — if the caller is still on the line — **the agent thanks them for the payment in real time**. Money goes straight to the seller's own PayPal account.
- **Does real work during the call** (Claude tool use): records orders, bookings, quote and callback requests; takes messages; saves the caller's name and email; **sends a WhatsApp recap or link while still on the call**; **transfers the caller to the owner's phone** after whispering a one-sentence summary; leaves a voicemail if nobody picks up.
- **Knows the business.** It answers from the same knowledge base as the website chat agent (FAQ, pricing, how-tos), and never invents prices or policies.
- **Everything lands in one inbox.** The transcript streams live into Amah Live's inbox (web and mobile app, with push notifications). **If a team member types during the call, the caller hears it in the agent's voice.** After the call, Claude writes a summary, the outcome and the next step.

## How a seller turns it on (2 minutes, no code)

1. Paste the Amah Live widget on the website (one `<script>` line — most sellers already have it).
2. **Channels & install → AI phone agent → Use my Twilio number**: paste the Twilio Account SID and Auth Token, pick one of the account's numbers, click **Connect**.
   Amah Live points that number's voice webhook to the agent automatically. The Auth Token is encrypted at rest and never returned to the browser.
   *(Pro workspaces can instead get a managed number from Amah Live's pool.)*
3. Optional: **Channels & install → Payments → Connect my PayPal** (Client ID + Secret, live or sandbox; checked with PayPal before saving, Secret encrypted) so the agent can take payments.
4. Done — the website's chat shows **Talk to us by phone**, and every call to the number is answered by the agent.

Settings: agent name, voice (ElevenLabs), languages, greeting, transfer number, phone rules, WhatsApp follow-ups, "Call me" button, payment links on/off and maximum amount per link, maximum call length, monthly AI minutes.

## How Twilio powers it

| Twilio product | How Amah Voice uses it |
|---|---|
| **Conversation Relay** (`<Connect><ConversationRelay>`) | Real-time speech for every call: **Deepgram nova-3** speech-to-text with **automatic language detection** (`multi`) when several languages are enabled, **ElevenLabs v4** multilingual voice, Twilio **semantic turn detection** (single-language), `interruptible="any"` barge-in, `ignoreBackchannel`, `echoPromptFiltering`, DTMF, speech-recognition **hints** built from the business name, website and knowledge titles. |
| **Conversation Relay WebSocket protocol** | `setup` / `prompt` / `interrupt` / `dtmf` handled by `src/server/voice/session.ts`; Claude's reply is **streamed token by token** as `text` messages so the caller hears the first words immediately; on `interrupt` the reply is cancelled and the AI's memory is cut to what the caller actually heard (`utteranceUntilInterrupt`); `end` + `handoffData` drives transfers and hang-ups. |
| **Programmable Voice — TwiML** | `<Dial>` with `<Number url=…>` call whisper for warm transfers, `<Record>` voicemail with recording callbacks, `<Say>` fallbacks when the agent is off or out of minutes. |
| **Voice REST API** | Outbound "Call me" calls (`Calls.json`) with status callbacks; configuring the seller's number (`IncomingPhoneNumbers`) when they connect it; listing and buying numbers for the managed pool. |
| **Recordings API** | Voicemails are proxied to the team through an authenticated route (Twilio media stays private). |
| **Messaging — WhatsApp senders** | WhatsApp recaps sent **during** a call, and WhatsApp conversations in the same inbox (inbound webhook, delivery status callbacks, templates via the Content API outside the 24-hour window). |
| **Webhook security** | Every Twilio request is verified with `X-Twilio-Signature` using **the right account's Auth Token** (each seller's own account, or the platform's). The Conversation Relay WebSocket only accepts **HMAC-signed, 10-minute links** generated for that call. |

## Architecture

```mermaid
flowchart LR
  Caller((Caller)) <-->|PSTN| TW[Twilio Voice]
  Visitor((Website visitor)) -->|"Call me" in widget| API[Amah Live API]
  API -->|Calls API| TW
  TW -->|"/api/voice/incoming (signed)"| API
  API -->|"TwiML: Connect + ConversationRelay"| TW
  TW <-->|"WebSocket /voice/relay (STT text in, streamed text out)"| VS[Voice session]
  VS <-->|"streaming + tool use"| Claude[Claude]
  VS -->|tools| Tools{{show_on_screen · create_payment_link · create_request · take_message · save_contact · send_whatsapp · transfer_to_human · end_call}}
  Tools -->|WhatsApp| TW
  Tools -->|"live cards (Socket.IO)"| Widget[Visitor's chat window]
  Tools -->|invoice + Pay now| Pay[PayPal checkout · seller's account]
  Pay -->|"captured: card turns Paid, agent says thanks"| VS
  VS -->|live transcript, push| Inbox[Amah Live inbox · web + mobile]
  Inbox -->|agent types during call| VS
  TW -->|"/api/voice/action: transfer or hang up"| API
  API -->|"Dial + whisper / Record voicemail"| TW
```

- **Next.js 16** app with a custom Node server (`server.ts`) that hosts the web app, **Socket.IO** (live chat, live visitors, live call transcripts) and the **Conversation Relay WebSocket** on the same port.
- **Claude** (`@anthropic-ai/sdk`): streaming replies with tool use for calls (low-latency model, thinking off, prompt caching on the business knowledge); structured output for call summaries.
- **PostgreSQL + Prisma**: workspaces, conversations, messages, calls (`Call` model with direction, outcome, summary, duration, recording).
- **Widget**: vanilla TypeScript in a Shadow DOM (`widget/`), bundled with esbuild to `public/widget.js`.

### Key files

| Path | What it does |
|---|---|
| `src/server/voice/twiml.ts` | Builds the `<ConversationRelay>` TwiML (languages, voices, STT, turn detection) and signs the WebSocket link |
| `src/server/voice/relay.ts` | Accepts Conversation Relay WebSocket upgrades on `/voice/relay` (signature-checked) |
| `src/server/voice/session.ts` | The live call: setup, streaming Claude replies, barge-in, language, live inbox updates, human interjection |
| `src/server/voice/tools.ts` | The agent's actions during a call (on-screen cards, payment links, orders, messages, WhatsApp, transfer, hang up) |
| `src/server/payments.ts`, `src/app/pay/[id]`, `src/app/api/pay/*` | Payment links: invoice page, PayPal Orders v2 checkout and capture (amount verified), live "Paid" updates |
| `src/server/voice/summary.ts` | After-call summary, outcome and usage |
| `src/server/voice/webhook.ts`, `src/app/api/voice/*` | Twilio voice webhooks: incoming, action (transfer/hang-up), whisper, voicemail, recordings, status, "Call me" |
| `src/server/voice/numbers.ts`, `creds.ts` | Per-workspace Twilio accounts (bring your own) and the managed number pool |
| `src/components/app/voice-agent.tsx` | Channels page: connect Twilio, settings, test call, recent calls |
| `widget/src/index.ts` | The website widget, including *Talk to us by phone*, *Chat on WhatsApp* and live cards (product, plan, Pay now) |
| `src/components/app/payments-section.tsx` | Payments: connect the seller's PayPal, recent payment links |

## Run it locally

Requirements: Node.js 22, PostgreSQL, a Twilio account (upgraded, with the **Predictive and Generative AI/ML Features Addendum** accepted under Voice → Settings → General), an Anthropic API key, and a public HTTPS URL for Twilio webhooks (for example a tunnel to `localhost:3100`).

```bash
npm install
cp .env.example .env            # fill DATABASE_URL, JWT_SECRET, APP_URL (your public HTTPS URL)
npx prisma db push
npm run build:widget
npm run dev                     # http://localhost:3100
```

1. Sign up, then make your user a platform admin: `npx tsx scripts/grant-admin.mts you@example.com`.
2. In **/adminpanel → Keys & settings**, paste your Anthropic API key (or set `ANTHROPIC_API_KEY` in `.env`).
3. In **Channels & install → AI phone agent**, connect your Twilio account and number.
4. Paste the widget snippet from **Channels & install** into any web page, open it, and tap **Talk to us by phone** — or call your Twilio number.

Production: `Dockerfile` + `deploy/` (Docker, nginx with WebSocket upgrades, Let's Encrypt).

## Tests

```bash
npm test          # unit tests: signed relay links, TwiML, voice settings, tool gating, Twilio signatures, encryption
npm run test:e2e  # end-to-end against a running server (forged webhooks rejected, unsigned relay refused, plans, widget, inbox…)
npm run typecheck
```

## Testing it as a judge

The live platform runs at **https://live.amah.ai**. A test account, the phone number to call, and step-by-step testing instructions are provided in the Devpost submission.

## License

[MIT](./LICENSE) © 2026 Petit Sebastien
