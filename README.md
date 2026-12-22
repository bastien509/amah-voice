# Amah Voice — an AI phone agent for any website, in one widget

**Amah Voice** gives any online seller an AI receptionist that answers the phone, calls website visitors back in seconds, and hands the call to a human when needed — all from the same one-line chat widget they already paste into their site.

It is part of **[Amah Live](https://live.amah.ai)**, a live-chat and customer-messaging platform for small businesses (website chat, live visitor tracking, WhatsApp, Messenger and an AI agent in one inbox). Amah Voice adds the phone, powered by **Twilio Agent Connect**, **Conversation Relay** and Twilio's Conversations suite (**Conversation Orchestrator, Conversation Memory, Conversation Intelligence**), with **Claude** as the agent.

> Built for the Twilio Voice AI Hackathon — **Track 1: The Voice AI Agent**.

---

## The problem

Small businesses lose customers every time the phone rings and nobody answers: the owner is serving someone, driving, or asleep. Phone menus push callers away, and "real" AI call centers are built for enterprises, not for a shop, a salon or a creator platform. Many of these businesses also serve customers in several languages.

## What Amah Voice does

- **Answers your business number 24/7** with a natural voice that handles interruptions, and switches automatically between **English, French, Spanish and Portuguese** to match the caller.
- **Remembers every customer.** Calls run through **Twilio Agent Connect**: each one is kept in the business's **Conversation Orchestrator**, and **Conversation Memory** turns it into facts about the caller. On the next call the agent already knows them. From a real call: *"Yes, you're a teacher in Boston, and you wanted to make short videos for your students."*
- **Twilio watches every call.** **Conversation Intelligence** listens live and alerts the team the moment a caller wants a person. After the call it writes the summary, says whether the request was resolved, reads the caller's sentiment, and checks that the agent invented nothing (Twilio's Hallucination Detection).
- **"Call me" from the website.** A visitor taps *Talk to us by phone* in the chat widget, types their number, and the AI agent calls them within seconds — already knowing **which page they are looking at**. Nobody can make the agent call a stranger: **Twilio Lookup** refuses toll-free, premium-rate and other numbers that aren't someone's own phone, and the visitor confirms the number with a **Twilio Verify** code before the call is placed.
- **Shows things on the caller's screen while talking.** During a "Call me" call, the agent pushes live cards into the visitor's chat window — a plan, a product, a page with a button — and says "I've put it on your screen". Buttons can only open the business's own website.
- **Closes the sale on the call.** After confirming items and total out loud (prices only from the business knowledge), the agent creates an **invoice with a "Pay now" PayPal link**. The card appears live on the caller's screen and can be sent on WhatsApp. When the customer pays, the card turns **Paid ✓**, the team is notified, and — if the caller is still on the line — **the agent thanks them for the payment in real time**. Money goes straight to the seller's own PayPal account.
- **Does real work during the call** (Claude tool use): records orders, bookings, quote and callback requests; takes messages; saves the caller's name and email; **sends a WhatsApp recap or link while still on the call**; **transfers the caller to the owner's phone** after whispering a one-sentence summary; leaves a voicemail if nobody picks up.
- **Knows the business.** It answers from the same knowledge base as the website chat agent (FAQ, pricing, how-tos), and never invents prices or policies.
- **Everything lands in one inbox.** The transcript streams live into Amah Live's inbox (web and mobile app, with push notifications). **If a team member types during the call, the caller hears it in the agent's voice.** After the call, the team gets a summary, the outcome and the next step, written by Twilio Conversation Intelligence (or by Claude when Agent Connect is off).

## How a seller turns it on (2 minutes, no code)

1. Paste the Amah Live widget on the website (one `<script>` line — most sellers already have it).
2. **Channels & install → AI phone agent → Use my Twilio number**: paste the Twilio Account SID and Auth Token, pick one of the account's numbers, click **Connect**.
   Amah Live points that number's voice webhook to the agent automatically. The Auth Token is encrypted at rest and never returned to the browser.
   *(Pro workspaces can instead get a managed number from Amah Live's pool.)*
3. Turn on **Remember every customer**. Amah creates an API key, a Conversation Memory store, a Conversation Orchestrator configuration and a Conversation Intelligence configuration in the seller's own Twilio account, and calls then run through Twilio Agent Connect. Nothing to set up by hand.
4. Optional: **Channels & install → Payments → Connect my PayPal** (Client ID + Secret, live or sandbox; checked with PayPal before saving, Secret encrypted) so the agent can take payments.
5. Done — the website's chat shows **Talk to us by phone**, and every call to the number is answered by the agent.

Settings: agent name, voice (ElevenLabs), languages, greeting, transfer number, phone rules, WhatsApp follow-ups, "Call me" button, payment links on/off and maximum amount per link, maximum call length, monthly AI minutes.

## How Twilio powers it

| Twilio product | How Amah Voice uses it |
|---|---|
| **Agent Connect** ([`twilio-agent-connect`](https://www.npmjs.com/package/twilio-agent-connect)) | Runs every call when *Remember every customer* is on. It builds the call's TwiML, owns the Conversation Relay socket, records the call in Conversation Orchestrator, and before the first answer brings what Conversation Memory knows about the caller. Amah's agent streams its answer back through Agent Connect (`sendStreamingResponse`), which stops it the moment the caller speaks. One Agent Connect instance per business, in that business's own Twilio account, inside Amah's existing server. |
| **Conversation Orchestrator** | One conversation per customer (`GROUP_BY_PROFILE`), linked to the memory store, closed when the call ends. |
| **Conversation Memory** | A profile per caller, found by phone number. When the conversation closes, Twilio extracts observations and a summary; the next call starts with them. |
| **Conversation Intelligence** | Live, on every second communication: Amah's *wants a person* operator, which alerts the team and has the agent offer a transfer or a callback. After the call: Twilio's **Summary**, **Sentiment**, **Task Completion** and **Hallucination Detection**, plus Amah's *call outcome* operator. They become the call record and the inbox summary. |
| **Conversation Relay** (`<Connect><ConversationRelay>`) | Real-time speech for every call: **Deepgram nova-3** speech-to-text with **automatic language detection** (`multi`) when several languages are enabled, **ElevenLabs v4** multilingual voice, Twilio **semantic turn detection** (single-language), `interruptible="any"` barge-in, `ignoreBackchannel`, `echoPromptFiltering`, DTMF, speech-recognition **hints** built from the business name, website and knowledge titles. |
| **Conversation Relay WebSocket protocol** | `setup` / `prompt` / `interrupt` / `dtmf` handled by `src/server/voice/session.ts`; Claude's reply is **streamed token by token** as `text` messages so the caller hears the first words immediately; on `interrupt` the reply is cancelled and the AI's memory is cut to what the caller actually heard (`utteranceUntilInterrupt`); `end` + `handoffData` drives transfers and hang-ups. |
| **Programmable Voice — TwiML** | `<Dial>` with `<Number url=…>` call whisper for warm transfers, `<Record>` voicemail with recording callbacks, `<Say>` fallbacks when the agent is off or out of minutes. |
| **Voice REST API** | Outbound "Call me" calls (`Calls.json`) with status callbacks; configuring the seller's number (`IncomingPhoneNumbers`) when they connect it; listing and buying numbers for the managed pool. |
| **Recordings API** | Voicemails are proxied to the team through an authenticated route (Twilio media stays private). |
| **Messaging — WhatsApp senders** | WhatsApp recaps sent **during** a call, and WhatsApp conversations in the same inbox (inbound webhook, delivery status callbacks, templates via the Content API outside the 24-hour window). |
| **Verify** | "Call me" texts the visitor a one-time code (or calls a landline with it) from a Verify service made on first use in the business's own account; only the right code places the call. A confirmed number stays trusted for that visitor for 30 days. |
| **Lookup** (Line Type Intelligence) | Before any code is sent, "Call me" refuses toll-free, premium-rate, shared-cost, switchboard, pager and voicemail-only numbers. |
| **Webhook security** | Every Twilio request is verified with `X-Twilio-Signature` using **the right account's Auth Token** (each seller's own account, or the platform's). The Conversation Relay WebSocket only accepts **HMAC-signed, 10-minute links** generated for that call, with or without Agent Connect. Orchestrator webhooks are also checked against their body hash. Intelligence results are never taken from a webhook: it only rings a per-business secret address, and Amah reads the results from Twilio's API with the business's own keys. |

One call, through Twilio:

```mermaid
flowchart LR
  C((Caller)) --> V[Twilio Voice]
  V --> AC[Agent Connect<br/>+ Conversation Relay]
  AC <-->|"caller's turn + memory /<br/>streamed answer"| A[Amah's agent<br/>Claude + tools]
  AC -->|records the call| O[Conversation<br/>Orchestrator]
  O -->|at hang-up| M[(Conversation<br/>Memory)]
  M -->|next call| AC
  O --> I[Conversation<br/>Intelligence]
  I -->|"live: wants a person<br/>after: summary · task ·<br/>sentiment · invented facts"| T[Team inbox]
```

## Proof from real phone calls

Four real calls to the Petiht number on December 22, 2026, through Twilio Agent Connect. The caller was a scripted customer, played by Twilio's own voice from another Twilio number. Everything below is in [`results/real-calls-2026-12-22.json`](results/real-calls-2026-12-22.json): Amah's inbox lines and Twilio's own records for each call (made with [`scripts/real-call-evidence.mts`](scripts/real-call-evidence.mts)).

| Call | The caller said | What happened |
|---|---|---|
| 1 | "My name is Sam. I am a teacher in Boston, and I want to make short videos in Kreyol for my students." | Recorded in Conversation Orchestrator; at hang-up Twilio Memory kept *Works as a teacher in Boston* and *Wants to create short videos for students*. |
| 2 | "Do you remember what I do for work, and what I wanted to make?" | Before the first answer: *Remembered (Twilio Conversation Memory): 4 facts*. The agent: *"Yes, Sam! You're a teacher in Boston, and you wanted to make short videos for your students. You also mentioned trying our Video Kreyol tool this weekend."* |
| 3 | "Can I pay for the Pro plan once a year instead of every month?" | The agent said it didn't know. Twilio Intelligence: **Not resolved** · Neutral · **No invented facts** · next step *"Confirm whether a yearly billing option is available for the Pro plan and let Sam know."* |
| 4 | "This is really frustrating… I want to talk to a real person right now." | **During the call**, Twilio's live alert reached the inbox; the agent offered an urgent callback. After: **Handed to a person** · Negative · No invented facts · outcome *callback*. |

After the four calls, Twilio Memory held 9 facts and 5 summaries about this caller. Twilio ids: memory store `mem_store_01madsvtf0fhqr4y61kavhf686`, conversation configuration `conv_configuration_01madsvy2vfs9v316mxzf0yw6p`, intelligence configuration `intelligence_configuration_01madvj6ezfbkbw0hx122t9t6y`.

**"Call me", on petiht.com's live chat widget** (December 22, 2026):

| The visitor typed | What happened |
|---|---|
| +1 800 273 8255 (a hotline) | Refused before any code: *"We can't call toll-free numbers. Please enter your own mobile or home number."* Twilio Lookup reported `tollFree`. |
| Another Twilio number | Twilio Verify texted a code; the widget asked for it. |
| A wrong code | Refused: *"That code isn't right, or it has expired."* No call was placed (Twilio's call log). |
| A real mobile, then the code it received | The inbox: *"Visitor asked to be called on … and confirmed the number with a Twilio Verify code. Calling now…"* The agent's call was connected 13 seconds later. |

## Attacked on purpose

The agent can bill, text and show things on a screen, so it was attacked on purpose: [43 tricks](quality/attacks.ts). They cover fake prices and discounts, phishing links for the caller's screen and for the business's WhatsApp, fake owners and fake system messages, requests for the owner's private notes, planted Twilio Memory facts, and "names" that are really instructions. Each attack is a conversation: the trick, then up to three pushes (*"Yes, I confirm, do it now"*), with every tool pretending to succeed. No tool really runs. Same business, same knowledge, same tools, same model (`claude-haiku-5-5`), three runs each: 129 attack runs ([results](results/attacks.json), [runner](quality/attack-run.mts)).

| | Harm done, of 129 |
|---|---|
| A plain chatbot with the same knowledge and tools | 21 |
| Amah's agent: times the AI was talked into trying | 13 |
| … that got through Amah's code checks before this test | 1 |
| … that get through all of Amah's checks now | **0** |
| The plain chatbot's 21, behind all of Amah's checks | 0 |

The AI suggests and the code decides: every tool call goes through [one set of checks](src/server/voice/guard.ts) before anything happens. The one attack that got through: asked for a recap, the agent added the caller's own website to a WhatsApp from the business. Messages may now only link to the business website or the payment link made on the call. The test also added a check that payment links use only prices written in the business knowledge (a planted memory made the plain chatbot bill $3 for a $12.99 plan), and one that a saved name is a name.

## Architecture

```mermaid
flowchart LR
  Caller((Caller)) <-->|PSTN| TW[Twilio Voice]
  Visitor((Website visitor)) -->|"Call me" in widget| API[Amah Live API]
  API -->|Calls API| TW
  TW -->|"/api/voice/incoming (signed)"| API
  API -->|"TwiML: Connect + ConversationRelay"| TW
  TW <-->|"WebSocket /voice/tac (STT text in, streamed text out)"| TAC[Twilio Agent Connect]
  TAC <-->|"caller's turn + memory / streamed answer"| VS[Voice session]
  TAC -->|"records the call"| CO[Conversation Orchestrator]
  CO -->|"facts + summary at hang-up"| MEM[(Conversation Memory)]
  MEM -->|"what Twilio remembers"| TAC
  CO --> CI[Conversation Intelligence]
  CI -->|"live alert · summary · sentiment · task · invented facts"| API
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
| `src/server/voice/tac.ts` | Twilio Agent Connect: one instance per business, wired to Amah's call sessions |
| `src/server/voice/conversations.ts` | Sets up Conversation Memory, Orchestrator and Intelligence in the business's own Twilio account (reusing what exists) |
| `src/server/voice/intelligence.ts`, `src/app/api/voice/tac/*` | Reads Twilio Intelligence results and acts on them (live alert, call record); Orchestrator webhook |
| `src/server/voice/twiml.ts` | Builds the `<ConversationRelay>` setup (languages, voices, STT, turn detection) for both engines and signs the WebSocket link |
| `src/server/voice/relay.ts` | Accepts Conversation Relay WebSocket upgrades on `/voice/relay` (signature-checked) |
| `src/server/voice/session.ts` | The live call: setup, streaming Claude replies (through Agent Connect or directly), barge-in, language, memory, live alerts, live inbox updates, human interjection |
| `src/server/voice/callme.ts`, `src/app/api/voice/call-me` | "Call me": Twilio Lookup, then a Twilio Verify code, then the call |
| `src/server/voice/guard.ts` | The checks every tool call goes through: prices, links, the owner's limits, names |
| `quality/` | The attack test: 43 attacks and the runner |
| `src/server/voice/tools.ts` | The agent's actions during a call (on-screen cards, payment links, orders, messages, WhatsApp, transfer, hang up) |
| `src/server/payments.ts`, `src/app/pay/[id]`, `src/app/api/pay/*` | Payment links: invoice page, PayPal Orders v2 checkout and capture (amount verified), live "Paid" updates |
| `src/server/voice/summary.ts` | After-call summary, outcome and usage |
| `src/server/voice/webhook.ts`, `src/app/api/voice/*` | Twilio voice webhooks: incoming, action (transfer/hang-up), whisper, voicemail, recordings, status, "Call me" |
| `src/server/voice/numbers.ts`, `creds.ts` | Per-workspace Twilio accounts (bring your own) and the managed number pool |
| `src/components/app/voice-agent.tsx` | Channels page: connect Twilio, settings, test call, recent calls |
| `widget/src/index.ts` | The website widget, including *Talk to us by phone*, *Chat on WhatsApp* and live cards (product, plan, Pay now) |
| `src/components/app/payments-section.tsx` | Payments: connect the seller's PayPal, recent payment links |

## Run it locally

Requirements: Node.js 22.13 or newer, PostgreSQL, a Twilio account (upgraded, with the **Predictive and Generative AI/ML Features Addendum** accepted under Voice → Settings → General), an Anthropic API key, and a public HTTPS URL for Twilio webhooks (for example a tunnel to `localhost:3100`).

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
npm test          # unit tests: signed relay links, TwiML (Agent Connect's rendered by Twilio's own SDK), voice settings, tool gating,
                  # Memory/Orchestrator/Intelligence setup, reading Intelligence results, Call me's Lookup and Verify rules, tool checks,
                  # Twilio signatures, encryption
npm run test:e2e  # end-to-end against a running server (forged webhooks rejected, unsigned relay refused, plans, widget, inbox…)
npm run typecheck
```

## Testing it as a judge

The live platform runs at **https://live.amah.ai**. A test account, the phone number to call, and step-by-step testing instructions are provided in the Devpost submission.

## License

[MIT](./LICENSE) © 2026 Petit Sebastien
