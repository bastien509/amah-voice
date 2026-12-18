import { Check, Minus } from "lucide-react";
import { PricingCards, SiteFooter, SiteNav } from "@/components/site/chrome";
import { PLAN_ORDER, PLANS, fmtLimit } from "@/lib/plans";

const DESC = "Compare Amah Live plans: a free live chat plan, then Starter $19, Growth $49 and Pro $129 a month with live visitor tracking, AI chatbot, WhatsApp, Messenger and TikTok. Cancel anytime.";
export const metadata = {
  title: "Pricing: free live chat, paid plans from $19/month",
  description: DESC,
  alternates: { canonical: "/pricing" },
  openGraph: { title: "Amah Live pricing", description: DESC, url: "/pricing", siteName: "Amah Live", type: "website" },
};

type Cell = string | boolean;
const ROWS: { group: string; rows: [string, (id: (typeof PLAN_ORDER)[number]) => Cell][] }[] = [
  {
    group: "Conversations",
    rows: [
      ["Conversations per month", (id) => fmtLimit(PLANS[id].conversations)],
      ["AI-answered conversations", (id) => fmtLimit(PLANS[id].aiConversations)],
      ["Team seats", (id) => String(PLANS[id].seats)],
    ],
  },
  {
    group: "Live chat & tracking",
    rows: [
      ["Website chat widget", () => true],
      ["Live visitors (who's on your site now)", (id) => PLANS[id].liveVisitors],
      ["New-visitor alerts on your phone", (id) => PLANS[id].liveVisitors],
      ["Visited pages history", (id) => PLANS[id].pageHistory],
      ["Live typing preview", (id) => PLANS[id].typingPreview],
      ["Automated messages", (id) => String(PLANS[id].automations)],
      ["Mobile app & push notifications", () => true],
      ["Remove “Powered by Amah Live”", (id) => PLANS[id].removeBranding],
    ],
  },
  {
    group: "Channels",
    rows: [
      ["Facebook Messenger", (id) => PLANS[id].channels.includes("MESSENGER")],
      ["WhatsApp Business", (id) => PLANS[id].channels.includes("WHATSAPP")],
      ["TikTok messages", (id) => PLANS[id].channels.includes("TIKTOK")],
    ],
  },
  {
    group: "AI agent",
    rows: [
      ["Learns from your website", () => true],
      ["Human hand-off with notification", () => true],
      ["AI Copilot drafts and translates replies", (id) => PLANS[id].copilot],
      ["Unanswered questions report", () => true],
      ["Smart AI model (first 300 AI chats a month)", (id) => PLANS[id].smartAi],
    ],
  },
];

export default function PricingPage() {
  return (
    <>
      <SiteNav />
      <main className="mx-auto max-w-6xl px-5 py-16 sm:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="text-4xl font-semibold tracking-tight text-ink sm:text-5xl">Plans for every stage</h1>
          <p className="mt-4 text-lg text-muted-foreground">Monthly billing through PayPal. Upgrade, downgrade or cancel whenever you want.</p>
        </div>
        <div className="mt-14">
          <PricingCards />
        </div>

        <div className="mt-20 overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <caption className="sr-only">Plan comparison</caption>
            <thead>
              <tr className="border-b">
                <th scope="col" className="w-[34%] p-4 text-left font-medium text-muted-foreground">
                  Compare plans
                </th>
                {PLAN_ORDER.map((id) => (
                  <th key={id} scope="col" className="p-4 text-left">
                    <div className="font-semibold text-ink">{PLANS[id].name}</div>
                    <div className="font-normal text-muted-foreground">${PLANS[id].price}/mo</div>
                  </th>
                ))}
              </tr>
            </thead>
            {ROWS.map((g) => (
              <tbody key={g.group}>
                <tr>
                  <th colSpan={5} scope="colgroup" className="bg-muted/50 px-4 py-2.5 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    {g.group}
                  </th>
                </tr>
                {g.rows.map(([label, fn]) => (
                  <tr key={label} className="border-b last:border-0">
                    <th scope="row" className="p-4 text-left font-normal text-ink">
                      {label}
                    </th>
                    {PLAN_ORDER.map((id) => {
                      const v = fn(id);
                      return (
                        <td key={id} className="p-4 text-ink">
                          {v === true ? <Check className="size-4 text-primary" aria-label="Included" /> : v === false ? <Minus className="size-4 text-muted-foreground/50" aria-label="Not included" /> : v}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          A conversation is one chat with one person in a month, whatever the number of messages. Prices in USD, taxes may apply.
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
