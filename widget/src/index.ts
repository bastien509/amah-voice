import { io, type Socket } from "socket.io-client";
import { css } from "./styles";

// ---------------------------------------------------------------------------
// Amah Live chat widget. Embed:
//   <script src="https://live.amah.ai/widget.js" data-key="YOUR_KEY" async></script>
// ---------------------------------------------------------------------------

type Sender = "VISITOR" | "AGENT" | "BOT" | "AI" | "SYSTEM";
interface Card {
  kind: "payment" | "info";
  title: string;
  subtitle?: string;
  lines?: { label: string; value: string }[];
  price?: string;
  button?: { label: string; url: string };
  status?: "open" | "paid";
}
interface Msg {
  id: string;
  senderType: Sender;
  author: string | null;
  body: string;
  card?: Card | null;
  attachments?: Attachment[];
  createdAt: string;
}
interface Attachment {
  id: string;
  kind: "image" | "audio" | "video" | "file";
  mime: string;
  name: string | null;
  size: number;
  /** Signs the file link so this visitor can open it. */
  t?: string;
}
interface Trigger {
  type: "time_on_page" | "page_url" | "first_visit" | "returning_visitor" | "exit_intent" | "scroll_depth";
  seconds?: number;
  contains?: string;
  percent?: number;
}
interface Init {
  widget: {
    color: string;
    title: string;
    subtitle: string;
    greeting: string;
    launcherText: string;
    desktop: Placement;
    mobile: Placement;
    pages: { mode: "all" | "hide" | "only"; patterns: string[] };
    askEmail: "never" | "after_first_message";
    offlineMessage: string;
  };
  branding: boolean;
  whatsapp: { number: string; text: string } | null;
  callMe: boolean;
  voiceNumber: string | null;
  workspaceName: string;
  agentsOnline: number;
  aiName: string | null;
  visitor: { name: string | null; email: string | null; visits: number };
  messages: Msg[];
  automations: { id: string; trigger: Trigger }[];
}

interface Placement {
  display: boolean;
  position: "right" | "left";
  size: "small" | "medium" | "large";
  offsetX: number;
  offsetY: number;
  buttonType: "corner" | "sidebar";
}

declare global {
  interface Window {
    AmahLive?: {
      open(): void;
      close(): void;
      identify(d: { name?: string; email?: string }): void;
      /** Hide or show the chat from your own code (e.g. hide for signed-in members). */
      hide(): void;
      show(): void;
    };
    __amahLiveLoaded?: boolean;
  }
}

// WhatsApp glyph (white on the brand-coloured header, green in the card).
const WA_ICON = (s: number) =>
  `<svg viewBox="0 0 32 32" width="${s}" height="${s}" aria-hidden="true"><path fill="currentColor" d="M16.04 3C8.86 3 3.02 8.82 3.02 16c0 2.3.6 4.53 1.74 6.5L3 29l6.68-1.74A13 13 0 0 0 16.04 29C23.22 29 29.06 23.18 29.06 16S23.22 3 16.04 3Zm0 23.62c-2 0-3.95-.54-5.65-1.55l-.4-.24-3.96 1.03 1.06-3.86-.26-.4A10.6 10.6 0 0 1 5.4 16c0-5.86 4.77-10.62 10.64-10.62 5.86 0 10.63 4.76 10.63 10.62 0 5.86-4.77 10.62-10.63 10.62Zm5.83-7.95c-.32-.16-1.89-.93-2.18-1.04-.3-.1-.5-.16-.72.16-.21.32-.82 1.04-1.01 1.25-.18.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.9-1.78-2.21-.18-.32-.02-.5.14-.65.14-.14.32-.37.48-.56.16-.18.21-.32.32-.53.1-.21.05-.4-.03-.56-.08-.16-.72-1.73-.98-2.37-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.09-1.12 2.66 0 1.57 1.14 3.09 1.3 3.3.16.21 2.25 3.43 5.45 4.81.76.33 1.35.52 1.81.67.76.24 1.46.2 2 .12.61-.09 1.89-.77 2.15-1.51.27-.75.27-1.38.19-1.51-.08-.13-.29-.21-.61-.37Z"/></svg>`;

const PHONE_ICON = (s: number) =>
  `<svg viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2Z"/></svg>`;

(function boot() {
  if (window.__amahLiveLoaded) return;
  window.__amahLiveLoaded = true;
  // Crawlers and automated browsers are not visitors: don't track or notify for them.
  if (
    navigator.webdriver ||
    /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|bingpreview|phantom|puppeteer|playwright|selenium/i.test(navigator.userAgent)
  )
    return;

  const script =
    (document.currentScript as HTMLScriptElement | null) ??
    (document.querySelector('script[src*="widget.js"][data-key]') as HTMLScriptElement | null);
  const key = script?.dataset.key;
  if (!script || !key) return console.warn("[Amah Live] Missing data-key on the widget script tag.");
  const origin = new URL(script.src).origin;

  const store = {
    get: (k: string) => {
      try {
        return localStorage.getItem(`amah_live_${k}`);
      } catch {
        return null;
      }
    },
    set: (k: string, v: string) => {
      try {
        localStorage.setItem(`amah_live_${k}`, v);
      } catch {}
    },
  };
  let clientId = store.get("cid");
  if (!clientId) {
    clientId = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    store.set("cid", clientId);
  }

  // ---------------- DOM ----------------
  const host = document.createElement("div");
  host.id = "amah-live-widget";
  host.style.cssText = "position:fixed;z-index:2147483646;bottom:0;right:0;width:0;height:0;";
  const root = host.attachShadow({ mode: "open" });
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  const style = el("style");
  style.textContent = css;
  root.append(style);

  const wrap = el("div", "wrap");
  const panel = el("section", "panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Live chat");
  const header = el("header", "head");
  const headTitle = el("div", "title");
  const headSub = el("div", "sub");
  const status = el("div", "status");
  const closeBtn = el("button", "close");
  closeBtn.setAttribute("aria-label", "Close chat");
  closeBtn.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
  const headText = el("div", "headtext");
  headText.append(headTitle, headSub, status);
  // "Chat on WhatsApp": a header shortcut that stays visible during the chat (shown only if the business connected WhatsApp).
  const waHead = el("a", "wa-head") as HTMLAnchorElement;
  waHead.target = "_blank";
  waHead.rel = "noopener";
  waHead.setAttribute("aria-label", "Chat on WhatsApp");
  waHead.title = "Chat on WhatsApp";
  waHead.innerHTML = WA_ICON(18);
  waHead.style.display = "none";
  // "Call me": the business's AI phone agent calls the visitor back within seconds.
  const callHead = el("button", "wa-head call-head") as HTMLButtonElement;
  callHead.type = "button";
  callHead.setAttribute("aria-label", "Get a call");
  callHead.title = "Get a call";
  callHead.innerHTML = PHONE_ICON(17);
  callHead.style.display = "none";
  const headActions = el("div", "head-actions");
  headActions.append(callHead, waHead, closeBtn);
  header.append(headText, headActions);

  const list = el("div", "list");
  list.setAttribute("aria-live", "polite");
  const typing = el("div", "typing");
  typing.innerHTML = `<span></span><span></span><span></span>`;
  const typingLabel = el("em", "typing-label");
  typing.append(typingLabel);

  const form = el("form", "composer");
  const input = el("textarea", "input") as HTMLTextAreaElement;
  input.rows = 1;
  input.placeholder = "Write a message…";
  input.setAttribute("aria-label", "Message");
  input.maxLength = 4000;
  const send = el("button", "send");
  send.type = "submit";
  send.setAttribute("aria-label", "Send message");
  send.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18"><path d="M4 12l16-8-6 16-2.5-6.5L4 12z" fill="currentColor"/></svg>`;
  // Attach a screenshot, photo, video or document.
  const attach = el("button", "attach") as HTMLButtonElement;
  attach.type = "button";
  attach.setAttribute("aria-label", "Attach a file");
  attach.title = "Send a photo, video or file";
  attach.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.4 11.1l-8.5 8.5a5.5 5.5 0 01-7.8-7.8l8.5-8.5a3.7 3.7 0 015.2 5.2l-8.5 8.5a1.8 1.8 0 01-2.6-2.6l7.8-7.8"/></svg>`;
  const fileInput = el("input", "file-input") as HTMLInputElement;
  fileInput.type = "file";
  fileInput.multiple = true;
  fileInput.accept = "image/*,video/*,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip";
  fileInput.tabIndex = -1;
  fileInput.setAttribute("aria-hidden", "true");
  form.append(attach, input, send, fileInput);

  const brand = el("a", "brand");
  brand.href = `https://live.amah.ai/?ref=widget&utm_source=widget&utm_medium=powered_by&utm_campaign=${encodeURIComponent(location.hostname)}`;
  brand.target = "_blank";
  brand.rel = "noopener";
  brand.setAttribute("aria-label", "Powered by Amah Live");
  // Static markup only (no visitor or customer data).
  brand.innerHTML = `<span class="by">POWERED BY</span><svg viewBox="0 0 32 32" width="14" height="14" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#141B2B"/><path d="M9 21.5V12a3 3 0 013-3h8a3 3 0 013 3v5a3 3 0 01-3 3h-6.2L10.6 22.4a1 1 0 01-1.6-.9z" fill="#FBFAF7"/><circle cx="21.5" cy="10.5" r="3.5" fill="#34C77B" stroke="#141B2B" stroke-width="1.6"/></svg><span class="name">Amah Live</span>`;

  panel.append(header, list, typing, form, brand);

  const preview = el("button", "preview");
  preview.setAttribute("aria-label", "Open chat");
  const launcher = el("button", "launcher");
  launcher.setAttribute("aria-label", "Open live chat");
  launcher.innerHTML = `<svg class="ic-chat" viewBox="0 0 24 24" width="26" height="26"><path d="M4 5.5A2.5 2.5 0 016.5 3h11A2.5 2.5 0 0120 5.5v8a2.5 2.5 0 01-2.5 2.5H10l-4.2 3.6c-.5.4-1.3.1-1.3-.6V16A2.5 2.5 0 014 13.5v-8z" fill="currentColor"/></svg><svg class="ic-close" viewBox="0 0 24 24" width="24" height="24"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const badge = el("span", "badge");
  launcher.append(badge);
  const pill = el("button", "pill");
  const tab = el("button", "tab");
  tab.setAttribute("aria-label", "Open live chat");
  const tabBadge = el("span", "badge");

  wrap.append(panel, preview, pill, launcher);
  root.append(tab);
  root.append(wrap);

  // ---------------- State ----------------
  let cfg: Init | null = null;
  let opened = false;
  let unread = 0;
  let messages: Msg[] = [];
  let socket: Socket | null = null;
  let emailAsked = false;

  const setColor = (c: string) => {
    wrap.style.setProperty("--brand", c);
    tab.style.setProperty("--brand", c);
  };

  const SIZE = { small: 48, medium: 60, large: 72 } as const;
  let hiddenByCode = false;

  function pageAllowed(rules: Init["widget"]["pages"]) {
    if (rules.mode === "all" || !rules.patterns.length) return true;
    const match = rules.patterns.some((p) => {
      const pat = p.trim();
      if (!pat) return false;
      const target = pat.includes("?") ? location.pathname + location.search : location.pathname;
      const re = new RegExp("^" + pat.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$", "i");
      const norm = target.length > 1 ? target.replace(/\/$/, "") : target;
      return re.test(target) || re.test(norm);
    });
    return rules.mode === "only" ? match : !match;
  }

  /** Applies size, side, distance, button type and visibility for the current device and page. */
  function applyPlacement() {
    if (!cfg) return;
    const mobile = window.innerWidth <= 768;
    const p = mobile ? cfg.widget.mobile : cfg.widget.desktop;
    const visible = !hiddenByCode && p.display && pageAllowed(cfg.widget.pages);
    host.style.display = visible ? "" : "none";
    if (!visible && opened) setOpen(false);
    const sidebar = !mobile && p.buttonType === "sidebar";
    wrap.style.setProperty("--size", `${SIZE[p.size] ?? 60}px`);
    wrap.style.setProperty("--offx", `${p.offsetX}px`);
    wrap.style.setProperty("--offy", `${p.offsetY}px`);
    wrap.classList.toggle("left", p.position === "left");
    wrap.classList.toggle("sidebar", sidebar);
    wrap.classList.toggle("mobile", mobile);
    tab.classList.toggle("show", sidebar && !opened);
    tab.classList.toggle("left", p.position === "left");
  }
  let resizeTimer: number | undefined;
  window.addEventListener("resize", () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(applyPlacement, 150);
  });

  function fmtTime(iso: string) {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function linkify(parent: HTMLElement, text: string) {
    const re = /(https?:\/\/[^\s<]+)/g;
    let last = 0;
    for (const m of text.matchAll(re)) {
      parent.append(document.createTextNode(text.slice(last, m.index)));
      const a = el("a", "", m[0]);
      a.href = m[0];
      a.target = "_blank";
      a.rel = "noopener nofollow";
      parent.append(a);
      last = (m.index ?? 0) + m[0].length;
    }
    parent.append(document.createTextNode(text.slice(last)));
  }

  function waUrl() {
    const w = cfg?.whatsapp;
    return w ? `https://wa.me/${w.number}?text=${encodeURIComponent(w.text)}` : "";
  }

  /** Channel card: offered before the visitor starts typing here. */
  function waCard() {
    const a = el("a", "wa-card") as HTMLAnchorElement;
    a.href = waUrl();
    a.target = "_blank";
    a.rel = "noopener";
    a.innerHTML = `<span class="wa-ico">${WA_ICON(22)}</span><span class="wa-txt"><b>Chat on WhatsApp</b><span>Prefer WhatsApp? Message us there.</span></span><svg class="wa-go" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    return a;
  }

  let callOpen = false;
  // "code": the visitor proves the number is theirs with the code Twilio Verify sent before we call.
  let callState: "idle" | "sending" | "code" | "checking" | "done" | "error" = "idle";
  let callMsg = "";
  let callPhone = "";
  let callChannel: "sms" | "call" = "sms";
  let callAtCode = false;

  /** Channel card (like WhatsApp's): opens the "Call me" form. */
  function callTeaser() {
    const b = el("button", "wa-card call-teaser") as HTMLButtonElement;
    b.type = "button";
    b.innerHTML = `<span class="wa-ico call-ico">${PHONE_ICON(20)}</span><span class="wa-txt"><b>Talk to us by phone</b><span>Get a call in seconds. Our assistant answers now.</span></span><svg class="wa-go" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    b.addEventListener("click", () => {
      callOpen = true;
      callState = "idle";
      render();
    });
    return b;
  }

  /** Asks the server; it answers with a code request, a call, or an error the visitor can read. */
  async function askCall(body: Record<string, string>) {
    const r = await fetch(`${origin}/api/voice/call-me`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key, clientId, ...body }),
    });
    const j = (await r.json().catch(() => ({}))) as { error?: string; verify?: boolean; channel?: "sms" | "call" };
    if (!r.ok) throw new Error(j.error || "We couldn't call you. Please try again.");
    return j;
  }

  /** Inline card: the visitor types a number, confirms it with a code, and the AI agent calls them. */
  function callCard() {
    const box = el("form", "call-card") as HTMLFormElement;
    if (callState === "done") {
      box.innerHTML = `<div class="call-ok">${PHONE_ICON(20)}<div><b>Calling you now…</b><span>Pick up: our assistant is ringing your phone.</span></div></div>`;
      return box;
    }
    const atCode = callState === "code" || callState === "checking" || (callState === "error" && callAtCode);
    const title = el("b");
    const sub = el("span");
    const row = el("div", "call-row");
    const inp = el("input") as HTMLInputElement;
    const btn = el("button") as HTMLButtonElement;
    btn.type = "submit";
    if (atCode) {
      title.textContent = "Enter your code";
      sub.textContent = callChannel === "call" ? `We're calling ${callPhone} with a short code.` : `We texted a code to ${callPhone}. It proves the number is yours.`;
      inp.type = "text";
      inp.inputMode = "numeric";
      inp.autocomplete = "one-time-code";
      inp.maxLength = 10;
      inp.placeholder = "123456";
      inp.setAttribute("aria-label", "The code we sent you");
      btn.textContent = callState === "checking" ? "Calling…" : "Call me";
      btn.disabled = callState === "checking";
    } else {
      title.textContent = "Get a call in seconds";
      sub.textContent = "Our assistant calls you right away and can help with this page.";
      inp.type = "tel";
      inp.autocomplete = "tel";
      inp.placeholder = "+1 809 555 0100";
      inp.value = callPhone;
      inp.setAttribute("aria-label", "Your phone number with country code");
      btn.textContent = callState === "sending" ? "Sending…" : "Call me";
      btn.disabled = callState === "sending";
    }
    row.append(inp, btn);
    box.append(title, sub, row);
    if (atCode) {
      const back = el("button", "call-dial") as HTMLButtonElement;
      back.type = "button";
      back.textContent = "Use another number";
      back.addEventListener("click", () => {
        callState = "idle";
        callAtCode = false;
        render();
      });
      box.append(back);
    } else if (cfg?.voiceNumber) {
      const dial = el("a", "call-dial") as HTMLAnchorElement;
      dial.href = `tel:${cfg.voiceNumber}`;
      dial.textContent = `or call us: ${cfg.voiceNumber}`;
      box.append(dial);
    }
    if (callState === "error" && callMsg) {
      const er = el("span", "call-err");
      er.setAttribute("role", "alert");
      er.textContent = callMsg;
      box.append(er);
    }
    box.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const value = inp.value.trim();
      if (atCode) {
        if (!/^\d{4,10}$/.test(value)) {
          callState = "error";
          callMsg = "Enter the code from the text we sent.";
          return render();
        }
        callState = "checking";
        render();
        try {
          await askCall({ phone: callPhone, code: value });
          callState = "done";
        } catch (err) {
          callState = "error";
          callMsg = err instanceof Error ? err.message : "We couldn't call you.";
        }
        return render();
      }
      if (value.replace(/\D/g, "").length < 8) {
        callState = "error";
        callMsg = "Please enter your number with its country code.";
        return render();
      }
      callPhone = value;
      callState = "sending";
      render();
      try {
        const j = await askCall({ phone: value });
        if (j.verify) {
          callChannel = j.channel === "call" ? "call" : "sms";
          callAtCode = true;
          callState = "code";
        } else callState = "done";
      } catch (err) {
        callAtCode = false;
        callState = "error";
        callMsg = err instanceof Error ? err.message : "We couldn't call you.";
      }
      render();
    });
    setTimeout(() => inp.focus(), 50);
    return box;
  }

  function render() {
    list.textContent = "";
    if (cfg?.widget.greeting) {
      list.append(bubble({ id: "greet", senderType: "BOT", author: cfg.workspaceName, body: cfg.widget.greeting, createdAt: "" }));
    }
    const fresh = !messages.some((m) => m.senderType === "VISITOR");
    if (cfg?.callMe && fresh && !callOpen) list.append(callTeaser());
    if (cfg?.whatsapp && fresh) list.append(waCard());
    for (const m of messages) list.append(bubble(m));
    if (callOpen && cfg?.callMe) list.append(callCard());
    if (needsEmail()) list.append(emailCard());
    list.scrollTop = list.scrollHeight;
  }

  function bubble(m: Msg) {
    const mine = m.senderType === "VISITOR";
    const row = el("div", `row ${mine ? "me" : "them"}`);
    if (m.card) {
      row.append(cardView(m.card));
    } else if (m.attachments?.length) {
      for (const a of m.attachments) row.append(fileView(a, mine));
      if (m.body && !FILE_LABEL.test(m.body.trim())) {
        const b = el("div", "bubble");
        linkify(b, m.body);
        row.append(b);
      }
    } else {
      const b = el("div", "bubble");
      linkify(b, m.body);
      row.append(b);
    }
    if (!mine) {
      const who = m.senderType === "AI" ? cfg?.aiName ?? "Assistant" : m.author ?? cfg?.workspaceName ?? "";
      const meta = el("div", "meta", `${who}${m.createdAt ? ` · ${fmtTime(m.createdAt)}` : ""}`);
      if (m.senderType === "AI") meta.prepend(el("span", "ai-tag", "AI"));
      row.prepend(meta);
    }
    return row;
  }

  const FILE_LABEL = /^((📷 Photo|🎤 Voice message|🎬 Video|📄 .+)\n?)+$/u;
  const fileUrl = (a: Attachment) => `${origin}/api/media/${encodeURIComponent(a.id)}?t=${encodeURIComponent(a.t ?? "")}`;
  const fmtSize = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

  /** A photo, video or document in the conversation. */
  function fileView(a: Attachment, mine: boolean) {
    const url = fileUrl(a);
    if (a.kind === "image") {
      const link = el("a", "media") as HTMLAnchorElement;
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener";
      link.title = "Open full size";
      const img = el("img") as HTMLImageElement;
      img.src = url;
      img.alt = a.name || (mine ? "Your photo" : "Photo");
      img.loading = "lazy";
      img.addEventListener("load", () => {
        if (list.scrollHeight - list.scrollTop - list.clientHeight < img.height + 80) list.scrollTop = list.scrollHeight;
      });
      link.append(img);
      return link;
    }
    if (a.kind === "video") {
      const v = el("video", "media video") as HTMLVideoElement;
      v.src = url;
      v.controls = true;
      v.preload = "metadata";
      v.setAttribute("playsinline", "");
      return v;
    }
    if (a.kind === "audio") {
      const au = el("audio", "audio") as HTMLAudioElement;
      au.src = url;
      au.controls = true;
      au.preload = "none";
      return au;
    }
    const f = el("a", "file") as HTMLAnchorElement;
    f.href = url;
    f.target = "_blank";
    f.rel = "noopener";
    f.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>`;
    const txt = el("span", "file-text");
    txt.append(el("b", "", a.name || "File"), el("small", "", `${fmtSize(a.size)} · Open`));
    f.append(txt);
    return f;
  }

  /** Rich card pushed by the business (often live, during a phone call): a product, a plan, a payment link. */
  function cardView(k: Card) {
    const box = el("div", `card card-${k.kind}${k.status === "paid" ? " card-paid" : ""}`);
    const head = el("div", "card-head");
    head.append(el("b", "", k.title));
    if (k.status === "paid") head.append(el("span", "card-badge", "Paid ✓"));
    box.append(head);
    if (k.subtitle) box.append(el("div", "card-sub", k.subtitle));
    if (k.lines?.length) {
      const ul = el("ul", "card-lines");
      for (const l of k.lines) {
        const li = el("li");
        li.append(el("span", "", l.label), el("span", "", l.value));
        ul.append(li);
      }
      box.append(ul);
    }
    if (k.price) {
      const p = el("div", "card-price");
      p.append(el("span", "", k.kind === "payment" ? "Total" : "Price"), el("b", "", k.price));
      box.append(p);
    }
    if (k.button && k.status !== "paid" && /^https:\/\//.test(k.button.url)) {
      const a = el("a", "card-btn") as HTMLAnchorElement;
      a.href = k.button.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = k.button.label;
      box.append(a);
    }
    return box;
  }

  function needsEmail() {
    return (
      cfg?.widget.askEmail === "after_first_message" &&
      !cfg.visitor.email &&
      messages.some((m) => m.senderType === "VISITOR") &&
      !messages.some((m) => m.senderType === "AGENT")
    );
  }

  function emailCard() {
    const card = el("form", "email-card");
    const label = el("label", "", cfg && cfg.agentsOnline === 0 ? cfg.widget.offlineMessage : "Get notified by email if you leave:");
    const row = el("div", "email-row");
    const inp = el("input") as HTMLInputElement;
    inp.type = "email";
    inp.required = true;
    inp.placeholder = "you@example.com";
    inp.setAttribute("aria-label", "Your email");
    const ok = el("button", "", "Save");
    ok.type = "submit";
    row.append(inp, ok);
    card.append(label, row);
    card.addEventListener("submit", (e) => {
      e.preventDefault();
      const email = inp.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return inp.focus();
      socket?.emit("identify", { email });
      if (cfg) cfg.visitor.email = email;
      card.replaceWith(el("div", "email-done", "Thanks! We'll reply here and by email."));
    });
    if (!emailAsked) emailAsked = true;
    return card;
  }

  function renderStatus() {
    if (!cfg) return;
    const online = cfg.agentsOnline > 0 || cfg.aiName;
    status.textContent = cfg.agentsOnline > 0 ? "We're online" : cfg.aiName ? "Our assistant replies instantly" : "We'll reply as soon as we can";
    status.classList.toggle("on", Boolean(online));
  }

  function setOpen(v: boolean) {
    opened = v;
    try {
      sessionStorage.setItem("amah_live_open", v ? "1" : "0");
    } catch {}
    wrap.classList.toggle("open", v);
    launcher.setAttribute("aria-label", v ? "Close live chat" : "Open live chat");
    tab.classList.toggle("show", wrap.classList.contains("sidebar") && !v);
    if (v) {
      unread = 0;
      updateBadge();
      preview.classList.remove("show");
      pill.classList.remove("show");
      store.set("pill", "1");
      // On phones, focusing would pop the keyboard over the greeting and channel options.
      if (!matchMedia("(pointer: coarse)").matches) setTimeout(() => input.focus(), 150);
      list.scrollTop = list.scrollHeight;
    }
  }

  function updateBadge() {
    badge.textContent = unread ? String(unread) : "";
    badge.classList.toggle("show", unread > 0);
    tabBadge.textContent = badge.textContent;
    tabBadge.classList.toggle("show", unread > 0);
  }

  function ping() {
    try {
      const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g);
      g.connect(ctx.destination);
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
      o.start();
      o.stop(ctx.currentTime + 0.36);
    } catch {}
  }

  function showPreview(m: Msg) {
    preview.textContent = "";
    preview.append(el("strong", "", m.senderType === "AI" ? cfg?.aiName ?? "Assistant" : m.author ?? cfg?.workspaceName ?? ""));
    preview.append(el("span", "", m.body.length > 140 ? `${m.body.slice(0, 140)}…` : m.body));
    preview.classList.add("show");
  }

  // ---------------- Events ----------------
  launcher.addEventListener("click", () => setOpen(!opened));
  closeBtn.addEventListener("click", () => setOpen(false));
  callHead.addEventListener("click", () => {
    callOpen = !callOpen;
    if (callState !== "sending") callState = "idle";
    render();
  });
  preview.addEventListener("click", () => setOpen(true));
  pill.addEventListener("click", () => setOpen(true));
  tab.addEventListener("click", () => setOpen(true));

  let typingTimer: number | undefined;
  input.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
    window.clearTimeout(typingTimer);
    typingTimer = window.setTimeout(() => socket?.emit("typing", { text: input.value }), 250);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      form.requestSubmit();
    }
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const body = input.value.trim();
    if (!body || !socket) return;
    input.value = "";
    input.style.height = "auto";
    socket.emit("typing", { text: "" });
    send.disabled = true;
    socket.emit("message", { body }, (r: { error?: string }) => {
      send.disabled = false;
      if (r?.error) {
        input.value = body;
        const err = el("div", "error", r.error);
        list.append(err);
        setTimeout(() => err.remove(), 4000);
      }
    });
  });

  // ---------------- Files ----------------
  const MAX_BYTES = 16 * 1024 * 1024;
  function flash(text: string) {
    const err = el("div", "error", text);
    list.append(err);
    list.scrollTop = list.scrollHeight;
    setTimeout(() => err.remove(), 5000);
  }
  function upload(files: File[]) {
    if (!files.length) return;
    if (!cfg) return flash("The chat is still connecting. Try again in a moment.");
    if (files.length > 5) return flash("You can send up to 5 files at a time.");
    const big = files.find((f) => f.size > MAX_BYTES);
    if (big) return flash(`${big.name || "This file"} is larger than 16 MB.`);
    // The server only accepts people it has seen act (see "human"): uploading is one.
    if (!isHuman) {
      isHuman = true;
      socket?.emit("human");
    }
    const fd = new FormData();
    fd.append("key", key!);
    fd.append("clientId", clientId!);
    const caption = input.value.trim();
    if (caption) fd.append("body", caption);
    for (const f of files) fd.append("files", f, f.name);

    const row = el("div", "row me");
    const box = el("div", "uploading");
    const label = el("span", "", files.length > 1 ? `Sending ${files.length} files…` : `Sending ${files[0].name || "file"}…`);
    const bar = el("i");
    box.append(label, bar);
    row.append(box);
    list.append(row);
    list.scrollTop = list.scrollHeight;
    attach.disabled = true;

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${origin}/api/widget/upload`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) bar.style.width = `${Math.round((e.loaded / e.total) * 100)}%`;
    };
    const done = (error?: string) => {
      attach.disabled = false;
      row.remove();
      if (error) flash(error);
      else if (caption) {
        input.value = "";
        input.style.height = "auto";
      }
    };
    xhr.onload = () => {
      let r: { error?: string } = {};
      try {
        r = JSON.parse(xhr.responseText);
      } catch {}
      done(xhr.status >= 200 && xhr.status < 300 ? undefined : r.error || "Couldn't send the file. Please try again.");
    };
    xhr.onerror = () => done("Couldn't send the file. Check your connection and try again.");
    xhr.send(fd);
  }
  attach.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => {
    upload(Array.from(fileInput.files ?? []));
    fileInput.value = "";
  });
  // Paste a screenshot straight into the message box.
  input.addEventListener("paste", (e) => {
    const files = Array.from(e.clipboardData?.files ?? []);
    if (!files.length) return;
    e.preventDefault();
    upload(files);
  });
  // Drag and drop onto the chat.
  panel.addEventListener("dragover", (e) => {
    if (!e.dataTransfer?.types.includes("Files")) return;
    e.preventDefault();
    panel.classList.add("dropping");
  });
  panel.addEventListener("dragleave", (e) => {
    if (!panel.contains(e.relatedTarget as Node)) panel.classList.remove("dropping");
  });
  panel.addEventListener("drop", (e) => {
    if (!e.dataTransfer?.files.length) return;
    e.preventDefault();
    panel.classList.remove("dropping");
    upload(Array.from(e.dataTransfer.files));
  });

  // ---------------- Realtime ----------------
  let isHuman = false;
  const HUMAN_EVENTS = ["pointermove", "pointerdown", "touchstart", "wheel", "keydown"] as const;
  const onHuman = (e: Event) => {
    if (!e.isTrusted || isHuman) return;
    isHuman = true;
    for (const t of HUMAN_EVENTS) removeEventListener(t, onHuman, true);
    socket?.emit("human");
  };
  for (const t of HUMAN_EVENTS) addEventListener(t, onHuman, { capture: true, passive: true });

  function connect() {
    socket = io(`${origin}/visitor`, {
      transports: ["websocket", "polling"],
      auth: {
        key,
        clientId,
        url: location.href,
        title: document.title,
        referrer: document.referrer,
        lang: navigator.language,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
    });

    // A visitor only appears in the dashboard after a real person moves, touches, scrolls with
    // a wheel or types. Scrapers load pages without any of that, so they're never shown or counted.
    socket.on("connect", () => {
      if (isHuman) socket?.emit("human");
    });

    socket.on("init", (d: Init) => {
      const first = !cfg;
      cfg = d;
      messages = d.messages;
      setColor(d.widget.color);
      tab.textContent = d.widget.launcherText || "Chat";
      tab.append(tabBadge);
      applyPlacement();
      headTitle.textContent = d.widget.title;
      headSub.textContent = d.widget.subtitle;
      brand.style.display = d.branding ? "" : "none";
      waHead.style.display = d.whatsapp ? "" : "none";
      callHead.style.display = d.callMe ? "" : "none";
      if (d.whatsapp) waHead.href = waUrl();
      pill.textContent = d.widget.launcherText;
      if (first && d.widget.launcherText && !store.get("pill") && !messages.length) setTimeout(() => pill.classList.add("show"), 1200);
      renderStatus();
      render();
      wrap.classList.add("ready");
      if (first) {
        let wasOpen = false;
        try {
          wasOpen = sessionStorage.getItem("amah_live_open") === "1";
        } catch {}
        if (wasOpen) setOpen(true);
        runAutomations(d.automations, d.visitor.visits);
      }
    });

    socket.on("message:update", (m: Msg) => {
      const i = messages.findIndex((x) => x.id === m.id);
      if (i < 0) return;
      messages[i] = m;
      render();
    });

    socket.on("message", (m: Msg) => {
      if (messages.some((x) => x.id === m.id)) return;
      messages.push(m);
      typing.classList.remove("show");
      render();
      if (m.senderType !== "VISITOR" && !opened) {
        unread++;
        updateBadge();
        showPreview(m);
        ping();
      }
    });

    socket.on("agent:typing", (d: { name?: string; typing: boolean }) => {
      typing.classList.toggle("show", d.typing);
      typingLabel.textContent = d.typing && d.name ? `${d.name} is typing` : "";
      if (d.typing) list.scrollTop = list.scrollHeight;
    });

    socket.on("agents", (d: { online: number }) => {
      if (cfg) cfg.agentsOnline = d.online;
      renderStatus();
    });

    socket.on("open", () => setOpen(true));
  }

  // SPA navigation tracking
  let lastUrl = location.href;
  const onNav = () => {
    if (location.href === lastUrl) return;
    lastUrl = location.href;
    applyPlacement();
    setTimeout(() => socket?.emit("page", { url: location.href, title: document.title }), 50);
    if (cfg) runAutomations(cfg.automations, cfg.visitor.visits, true);
  };
  for (const fn of ["pushState", "replaceState"] as const) {
    const orig = history[fn];
    history[fn] = function (this: History, ...args: Parameters<typeof orig>) {
      const r = orig.apply(this, args);
      onNav();
      return r;
    } as typeof orig;
  }
  window.addEventListener("popstate", onNav);
  window.addEventListener("hashchange", onNav);

  // ---------------- Automations ----------------
  const timers: number[] = [];
  const fired = new Set<string>(JSON.parse(store.get("fired") ?? "[]") as string[]);
  function fire(id: string) {
    if (fired.has(id) || opened || host.style.display === "none") return;
    fired.add(id);
    store.set("fired", JSON.stringify([...fired].slice(-50)));
    socket?.emit("automation", { id });
  }
  function runAutomations(list: Init["automations"], visits: number, navigation = false) {
    timers.splice(0).forEach((t) => clearTimeout(t));
    for (const a of list) {
      const t = a.trigger;
      if (fired.has(a.id)) continue;
      const later = (s = 0) => timers.push(window.setTimeout(() => fire(a.id), s * 1000));
      if (t.type === "time_on_page") later(t.seconds);
      if (t.type === "page_url" && t.contains && location.href.toLowerCase().includes(t.contains.toLowerCase())) later(t.seconds);
      if (t.type === "first_visit" && visits <= 1 && !navigation) later(t.seconds);
      if (t.type === "returning_visitor" && visits > 1 && !navigation) later(t.seconds);
      if (t.type === "exit_intent" && !navigation) {
        const h = (e: MouseEvent) => {
          if (e.clientY <= 0) {
            document.removeEventListener("mouseout", h);
            fire(a.id);
          }
        };
        document.addEventListener("mouseout", h);
      }
      if (t.type === "scroll_depth") {
        const h = () => {
          const pct = ((scrollY + innerHeight) / document.documentElement.scrollHeight) * 100;
          if (pct >= (t.percent ?? 50)) {
            removeEventListener("scroll", h);
            fire(a.id);
          }
        };
        addEventListener("scroll", h, { passive: true });
      }
    }
  }

  window.AmahLive = {
    open: () => setOpen(true),
    close: () => setOpen(false),
    identify: (d) => socket?.emit("identify", d),
    hide: () => {
      hiddenByCode = true;
      applyPlacement();
    },
    show: () => {
      hiddenByCode = false;
      applyPlacement();
    },
  };

  const mount = () => {
    document.body.append(host);
    connect();
  };
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount);
})();
