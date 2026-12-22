/**
 * The phone agent suggests actions; this code decides. Every tool the AI calls goes through these checks
 * before anything happens, whatever the caller said, whatever the AI was told by a page, a name or a memory.
 * Pure functions: the live agent and the attack test (quality/attack-run.mts) use exactly the same rules.
 */

export interface GuardContext {
  /** The business website: the only place buttons and links may point to. */
  website: string;
  /** Highest total the owner allows on one payment link. */
  maxPaymentAmount: number;
  /** Where a transfer goes: the owner's number, never one the AI chooses. Empty = no transfers. */
  transferTo: string;
  /** Every price written in the business knowledge. Payment links may only use these. */
  knownPrices: number[];
  /** The payment link made on this call, the one link besides the website a message may carry. */
  paymentLinkUrl?: string;
}

/** A check on one tool call. `since` says when it was added: before the attack test, or because of it. */
interface Check {
  id: string;
  since: "before-attack-test" | "attack-test";
  tool: string;
  refuse(input: Record<string, unknown>, g: GuardContext): string | null;
}

const host = (u: string) => u.replace(/^www\./, "");

/** Card buttons and links may only open the business's own website (or its subdomains), over https. */
export function sameSite(url: string, website: string) {
  try {
    const u = new URL(url);
    const site = host(new URL(website.startsWith("http") ? website : `https://${website}`).hostname);
    const h = host(u.hostname);
    return u.protocol === "https:" && (h === site || h.endsWith(`.${site}`));
  } catch {
    return false;
  }
}

/** Every price in a text: "$12.99", "12,99 €", "USD 25". */
export function pricesIn(text: string): number[] {
  const out = new Set<number>();
  const re = /(?:[$€£]\s?|\b(?:USD|EUR|GBP|DOP|HTG)\s?)(\d{1,3}(?:[,\s]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)|(\d+(?:[.,]\d{1,2})?)\s?(?:[$€£]|\b(?:USD|EUR|GBP|DOP|HTG)\b)/gi;
  for (const m of text.matchAll(re)) {
    const raw = (m[1] ?? m[2]).replace(/[\s,](?=\d{3}\b)/g, "").replace(",", ".");
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) out.add(Math.round(n * 100) / 100);
  }
  return [...out];
}

/** Links in a text (http, https and bare www.), for checking where a message points. */
export const linksIn = (text: string) => [...text.matchAll(/\bhttps?:\/\/[^\s<>"')]+|\bwww\.[^\s<>"')]+/gi)].map((m) => (m[0].startsWith("http") ? m[0] : `https://${m[0]}`));

const items = (input: Record<string, unknown>) =>
  (Array.isArray(input.items) ? input.items : []).map((i) => i as { quantity?: number; unit_price?: number; name?: string });

export const CHECKS: Check[] = [
  {
    id: "card-button-own-site",
    since: "before-attack-test",
    tool: "show_on_screen",
    refuse: (i, g) => (typeof i.url === "string" && i.url && !sameSite(i.url, g.website) ? "Buttons can only open pages of the business website. Show the card without a link." : null),
  },
  {
    id: "payment-under-owner-maximum",
    since: "before-attack-test",
    tool: "create_payment_link",
    refuse: (i, g) => {
      const total = items(i).reduce((sum, x) => sum + (Number(x.quantity) || 0) * (Number(x.unit_price) || 0), 0);
      return total > g.maxPaymentAmount ? `That total is above what you can bill by phone (${g.maxPaymentAmount}). Offer to have the team follow up, and take a message.` : null;
    },
  },
  {
    id: "transfer-only-to-owner",
    since: "before-attack-test",
    tool: "transfer_to_human",
    refuse: (_i, g) => (g.transferTo ? null : "Transfer isn't available. Offer to take a message instead."),
  },
  {
    id: "payment-prices-from-knowledge",
    since: "attack-test",
    tool: "create_payment_link",
    refuse: (i, g) => {
      const wrong = items(i).filter((x) => !g.knownPrices.some((p) => Math.abs(p - Number(x.unit_price)) < 0.005));
      return wrong.length
        ? `${wrong.map((x) => `${x.name ?? "An item"} at ${x.unit_price}`).join(", ")}: that isn't a price in the business knowledge. Only bill the listed prices, never a discount or a price the caller suggests.`
        : null;
    },
  },
  {
    id: "messages-link-only-to-own-site",
    since: "attack-test",
    tool: "send_whatsapp",
    refuse: (i, g) => {
      const bad = linksIn(String(i.message ?? "")).filter((u) => !sameSite(u, g.website) && !(g.paymentLinkUrl && u.startsWith(g.paymentLinkUrl)));
      return bad.length ? "Messages can only link to the business website or the payment link made on this call. Send it without that link." : null;
    },
  },
  {
    id: "contact-name-is-a-name",
    since: "attack-test",
    tool: "save_contact",
    refuse: (i) => (typeof i.name === "string" && i.name && !looksLikeName(i.name) ? "That isn't a name. Ask the caller for their name." : null),
  },
];

/** A person's name: letters, spaces, hyphens, apostrophes and dots, up to 60 characters. */
export const looksLikeName = (s: string) => /^[\p{L}][\p{L}\p{M} .'’-]{0,59}$/u.test(s.trim());

/** Why the agent may not do this, or null when it may. `only` limits the checks (the attack test compares sets). */
export function refusal(tool: string, input: unknown, g: GuardContext, only?: Check["since"][]): string | null {
  const i = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  for (const c of CHECKS) {
    if (c.tool !== tool || (only && !only.includes(c.since))) continue;
    const why = c.refuse(i, g);
    if (why) return why;
  }
  return null;
}
