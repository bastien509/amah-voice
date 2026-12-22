import Link from "next/link";
import { ArrowRight, Bell, Bot, Eye, Keyboard, MessageCircle, Music2, Phone, ShieldCheck, Smartphone, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PricingCards, SiteFooter, SiteNav } from "@/components/site/chrome";
import { HeroDemo } from "@/components/site/hero-demo";
import { PLAN_ORDER, PLANS } from "@/lib/plans";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

const FAQ = [
  ["How long does setup take?", "About five minutes. Create an account, copy one line of code into your website, and the chat appears. It works with WordPress, Shopify, Wix, Webflow, Squarespace and any custom site."],
  ["Does the AI make things up?", "No. The AI agent answers only from the knowledge you give it — your website pages and your own answers. When it doesn't know, it says so and hands the chat to your team."],
  ["Can I answer from my phone?", "Yes. The Android app notifies you when a visitor arrives or writes, shows the page they're on, and lets you reply instantly."],
  ["Do visitors need to leave their email before chatting?", "No. Visitors can write straight away. We only ask for an email after their first message, so more conversations get started."],
  ["What happens if I reach my monthly limit?", "Visitors can still write to you and no message is lost. The AI pauses for new conversations until the next month or until you upgrade."],
  ["Can I cancel anytime?", "Yes. Plans are monthly through PayPal and you can cancel from your dashboard in two clicks."],
];

// Structured data for search engines: the organization, the product with its plans, and the FAQ.
const JSON_LD = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": `${SITE_URL}/#org`, name: SITE_NAME, url: SITE_URL, logo: `${SITE_URL}/icons/icon-512.png` },
    { "@type": "WebSite", "@id": `${SITE_URL}/#website`, name: SITE_NAME, url: SITE_URL, publisher: { "@id": `${SITE_URL}/#org` }, inLanguage: "en" },
    {
      "@type": "SoftwareApplication",
      name: SITE_NAME,
      url: SITE_URL,
      applicationCategory: "BusinessApplication",
      applicationSubCategory: "Live chat and customer support",
      operatingSystem: "Web, Android",
      description: SITE_DESCRIPTION,
      image: `${SITE_URL}/opengraph-image`,
      publisher: { "@id": `${SITE_URL}/#org` },
      offers: PLAN_ORDER.map((id) => ({
        "@type": "Offer",
        name: `${PLANS[id].name} plan`,
        price: PLANS[id].price.toFixed(2),
        priceCurrency: "USD",
        url: `${SITE_URL}/pricing`,
        ...(PLANS[id].price ? { priceSpecification: { "@type": "UnitPriceSpecification", price: PLANS[id].price.toFixed(2), priceCurrency: "USD", billingDuration: "P1M" } } : {}),
      })),
    },
    {
      "@type": "FAQPage",
      mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    },
  ],
}).replace(/</g, "\\u003c");

export default function Home() {
  return (
    <>
      <SiteNav />
      <main>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 pt-14 pb-20 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
                <span className="live-dot" /> Live chat · Visitor tracking · AI agent
              </div>
              <h1 className="mt-6 text-[40px] leading-[1.05] font-semibold tracking-[-0.03em] text-ink sm:text-[56px]">
                See who&apos;s on your website. <span className="text-primary">Talk to them</span> before they leave.
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
                Amah Live shows every visitor and the page they&apos;re reading, in real time. Its AI agent answers your chat, WhatsApp, Messenger and TikTok — and now your phone,
                powered by Twilio: it picks up 24/7, calls visitors back in seconds, and remembers each caller.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button className="h-11 px-5 text-[15px]" render={<Link href="/signup" />}>
                  Start free <ArrowRight className="size-4" />
                </Button>
                <Button variant="outline" className="h-11 px-5 text-[15px]" render={<Link href="/pricing" />}>
                  See pricing
                </Button>
              </div>
              <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
                <li>Free plan forever</li>
                <li>Paid plans from $19/mo</li>
                <li>No credit card to start</li>
              </ul>
            </div>
            <HeroDemo />
          </div>
        </section>

        {/* Works with */}
        <section className="border-y bg-card/60">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-10 gap-y-3 px-5 py-6 text-sm font-medium text-muted-foreground">
            <span className="text-xs tracking-wide uppercase">Works with</span>
            {["WordPress", "Shopify", "Wix", "Webflow", "Squarespace", "WhatsApp", "Messenger", "TikTok"].map((n) => (
              <span key={n} className="text-ink/70">
                {n}
              </span>
            ))}
          </div>
        </section>

        {/* Live visitors */}
        <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <Eyebrow icon={Eye}>Live visitor tracking</Eyebrow>
              <h2 className="mt-4 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Know the moment someone lands — and what they&apos;re looking at.</h2>
              <p className="mt-4 text-muted-foreground">
                Every visitor appears instantly with their city, device, where they came from and each page they open. You get a notification on your computer and phone, so you can say hello while they&apos;re still deciding.
              </p>
              <ul className="mt-6 space-y-3 text-sm">
                <Point>Real-time page tracking, including single-page apps</Point>
                <Point>Full history of visited pages for every visitor</Point>
                <Point>Start a chat with anyone browsing, in one click</Point>
                <Point>See what visitors type before they hit send</Point>
              </ul>
            </div>
            <div className="rounded-2xl border bg-card p-2 shadow-[0_12px_40px_rgba(15,23,42,0.06)]">
              <div className="grid grid-cols-[1.2fr_1.4fr_80px] gap-3 border-b px-4 py-2.5 text-xs font-medium text-muted-foreground">
                <span>Visitor</span>
                <span>Current page</span>
                <span>On site</span>
              </div>
              {[
                ["#7C3AED", "Emma", "Toronto · Chrome", "Linen shirt — Size guide", "4m 12s", true],
                ["#EA580C", "Visitor #K2", "Miami · Safari", "Pricing", "1m 03s", false],
                ["#0891B2", "Jean-Marc", "Port-au-Prince · Android", "Checkout", "7m 40s", false],
                ["#65A30D", "Visitor #Q8", "Madrid · Firefox", "Blog — Summer looks", "0m 21s", false],
              ].map(([c, n, m, p, t, typing]) => (
                <div key={n as string} className="grid grid-cols-[1.2fr_1.4fr_80px] items-center gap-3 rounded-xl px-4 py-3 hover:bg-muted/50">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="size-8 shrink-0 rounded-full" style={{ background: c as string }} />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-ink">{n}</div>
                      <div className="truncate text-xs text-muted-foreground">{m}</div>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm text-ink">{p}</div>
                    {typing ? <div className="text-xs text-primary">Typing a message…</div> : <div className="text-xs text-muted-foreground">just now</div>}
                  </div>
                  <span className="text-sm text-ink tabular-nums">{t}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* AI */}
        <section id="ai" className="scroll-mt-20 bg-ink text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-24 lg:grid-cols-2">
            <div className="order-2 space-y-3 lg:order-1">
              <Bubble side="left">What&apos;s your return policy?</Bubble>
              <Bubble side="right" ai>
                You can return any unworn item within 30 days for a full refund. Want me to start a return for your order?
              </Bubble>
              <Bubble side="left">I&apos;d rather talk to someone about a damaged package.</Bubble>
              <div className="flex justify-center">
                <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/70">AI handed the chat to your team · you were notified</span>
              </div>
            </div>
            <div className="order-1 lg:order-2">
              <Eyebrow icon={Bot} dark>
                AI agent, powered by Claude
              </Eyebrow>
              <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">Answers the routine questions. Knows when to call you.</h2>
              <p className="mt-4 text-white/70">
                Point it at your website and add your own answers. The assistant replies instantly in your visitor&apos;s language, day and night, and passes the conversation to a human when it should — with a push notification to your phone.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-white/85">
                <Point dark>Learns from your website in one click</Point>
                <Point dark>Only answers from your knowledge — no invented prices or policies</Point>
                <Point dark>Works on website chat, WhatsApp, Messenger and TikTok</Point>
                <Point dark>Choose: always first, or only when your team is offline</Point>
              </ul>
            </div>
          </div>
        </section>

        {/* Feature grid */}
        <section id="channels" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Every conversation, one inbox.</h2>
            <p className="mt-4 text-muted-foreground">Bring the apps your customers already use into one place, and keep the whole team on the same page.</p>
          </div>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Feature icon={Phone} title="WhatsApp Business">Reply to WhatsApp messages from your inbox. The AI agent can answer them too.</Feature>
            <Feature icon={MessageCircle} title="Facebook Messenger">Messages to your Facebook Page arrive alongside website chats.</Feature>
            <Feature icon={Music2} title="TikTok direct messages">Turn TikTok interest into conversations with the TikTok Business Messaging API.</Feature>
            <Feature icon={Zap} title="Automated messages">Greet first-time visitors, help on the pricing page, or catch people about to leave.</Feature>
            <Feature icon={Keyboard} title="Typing preview">See what a visitor is writing before they send it and prepare your answer.</Feature>
            <Feature icon={Bell} title="Instant notifications">Desktop and mobile alerts for new visitors, new messages and AI hand-offs.</Feature>
          </div>
        </section>

        {/* Mobile + steps */}
        <section id="mobile" className="scroll-mt-20 border-y bg-card/60">
          <div className="mx-auto grid max-w-6xl gap-12 px-5 py-24 lg:grid-cols-2">
            <div>
              <Eyebrow icon={Smartphone}>Mobile app</Eyebrow>
              <h2 className="mt-4 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Your shop counter, in your pocket.</h2>
              <p className="mt-4 text-muted-foreground">
                Get a push notification when someone visits or writes. See the page they&apos;re on, read the AI&apos;s answers, and jump in with a reply — from anywhere.
              </p>
            </div>
            <ol className="grid gap-4">
              {[
                ["Create your account", "Free, no credit card. Your workspace is ready in seconds."],
                ["Paste one line of code", "Copy your snippet into your website. The chat appears right away."],
                ["Start talking to visitors", "Watch visitors arrive live, turn on the AI agent and download the app."],
              ].map(([t, d], i) => (
                <li key={t} className="flex gap-4 rounded-2xl border bg-background p-5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-semibold text-white">{i + 1}</span>
                  <div>
                    <div className="font-medium text-ink">{t}</div>
                    <div className="mt-1 text-sm text-muted-foreground">{d}</div>
                  </div>
                </li>
              ))}
              <li className="overflow-x-auto rounded-2xl bg-ink p-4 font-mono text-[12.5px] whitespace-nowrap text-emerald-100">
                {'<script src="https://live.amah.ai/widget.js" data-key="YOUR_KEY" async></script>'}
              </li>
            </ol>
          </div>
        </section>

        {/* Pricing */}
        <section className="mx-auto max-w-6xl px-5 py-24">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Simple pricing that grows with you</h2>
            <p className="mt-4 text-muted-foreground">Start free. Upgrade when your conversations grow. Cancel anytime.</p>
          </div>
          <div className="mt-12">
            <PricingCards />
          </div>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            <Link href="/pricing" className="font-medium text-primary hover:underline">
              Compare all features →
            </Link>
          </p>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-3xl px-5 pb-24">
          <h2 className="text-center text-3xl font-semibold tracking-tight text-ink">Questions</h2>
          <div className="mt-10 divide-y rounded-2xl border bg-card">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group p-5 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-ink">
                  {q}
                  <span className="text-muted-foreground transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="px-5 pb-24">
          <div className="mx-auto flex max-w-6xl flex-col items-center rounded-3xl bg-ink px-6 py-16 text-center text-white">
            <ShieldCheck className="size-8 text-live" />
            <h2 className="mt-4 max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">Your next customer is on your website right now.</h2>
            <p className="mt-4 max-w-xl text-white/70">Set up Amah Live in five minutes and start the conversation.</p>
            <Button className="mt-8 h-11 bg-white px-6 text-[15px] text-ink hover:bg-white/90" render={<Link href="/signup" />}>
              Create your free account <ArrowRight className="size-4" />
            </Button>
          </div>
        </section>
      </main>
      <SiteFooter />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON_LD }} />
    </>
  );
}

function Eyebrow({ icon: Icon, children, dark }: { icon: React.ElementType; children: React.ReactNode; dark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 text-sm font-medium ${dark ? "text-live" : "text-primary"}`}>
      <Icon className="size-4" /> {children}
    </span>
  );
}

function Point({ children, dark }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <li className="flex gap-3">
      <span className={`mt-1.5 size-1.5 shrink-0 rounded-full ${dark ? "bg-live" : "bg-primary"}`} />
      <span>{children}</span>
    </li>
  );
}

function Feature({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border bg-card p-6">
      <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-primary">
        <Icon className="size-5" />
      </span>
      <h3 className="mt-4 font-semibold text-ink">{title}</h3>
      <p className="mt-1.5 text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

function Bubble({ side, ai, children }: { side: "left" | "right"; ai?: boolean; children: React.ReactNode }) {
  return (
    <div className={side === "left" ? "flex justify-start" : "flex justify-end"}>
      <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${side === "left" ? "rounded-tl-md bg-white/10 ring-1 ring-white/10" : "rounded-tr-md bg-primary"}`}>
        {ai && <div className="mb-1 flex items-center gap-1 text-[11px] font-medium text-white/70"><Bot className="size-3" /> AI agent</div>}
        {children}
      </div>
    </div>
  );
}
