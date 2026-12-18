export type ButtonSize = "small" | "medium" | "large";
export type Side = "right" | "left";

export interface DevicePlacement {
  display: boolean;
  position: Side;
  size: ButtonSize;
  offsetX: number; // px from the side edge
  offsetY: number; // px from the bottom
  buttonType: "corner" | "sidebar"; // sidebar = vertical tab on the screen edge (desktop only)
}

export interface PageRules {
  /** all: every page · hide: hidden on matching pages · only: shown only on matching pages */
  mode: "all" | "hide" | "only";
  /** Paths, e.g. "/", "/signup", "/blog/*" or "*checkout*". Matched against path + query. */
  patterns: string[];
}

export interface WidgetSettings {
  color: string;
  title: string;
  subtitle: string;
  greeting: string;
  launcherText: string;
  /** @deprecated kept for old saved settings; use desktop/mobile.position */
  position?: Side;
  askEmail: "never" | "after_first_message";
  offlineMessage: string;
  notifyNewVisitors: boolean;
  desktop: DevicePlacement;
  mobile: DevicePlacement;
  pages: PageRules;
  /** "Chat on WhatsApp" card + header button. Shown only when the workspace has WhatsApp connected. */
  whatsapp: { show: boolean; message: string };
}

const DESKTOP: DevicePlacement = { display: true, position: "right", size: "medium", offsetX: 20, offsetY: 20, buttonType: "corner" };
const MOBILE: DevicePlacement = { display: true, position: "right", size: "medium", offsetX: 14, offsetY: 14, buttonType: "corner" };

export const DEFAULT_WIDGET: WidgetSettings = {
  color: "#0F766E",
  title: "Hi there 👋",
  subtitle: "Ask us anything. We usually reply in a few minutes.",
  greeting: "Hello! How can we help you today?",
  launcherText: "Chat with us",
  askEmail: "after_first_message",
  offlineMessage: "We're away right now. Leave your email and we'll get back to you.",
  notifyNewVisitors: true,
  desktop: DESKTOP,
  mobile: MOBILE,
  pages: { mode: "all", patterns: [] },
  whatsapp: { show: true, message: "" },
};

export const BUTTON_PX: Record<ButtonSize, number> = { small: 48, medium: 60, large: 72 };

export function widgetSettings(raw: unknown): WidgetSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<WidgetSettings>;
  // Older settings only had one `position` for every device.
  const legacy = r.position ? { position: r.position } : {};
  return {
    ...DEFAULT_WIDGET,
    ...r,
    desktop: { ...DESKTOP, ...legacy, ...(r.desktop ?? {}) },
    mobile: { ...MOBILE, ...legacy, ...(r.mobile ?? {}), buttonType: "corner" },
    pages: { ...DEFAULT_WIDGET.pages, ...(r.pages ?? {}) },
    whatsapp: { ...DEFAULT_WIDGET.whatsapp, ...(r.whatsapp ?? {}) },
  };
}

/** Same matching the widget uses: "*" is a wildcard, otherwise exact path (query ignored unless given). */
export function matchesPattern(pattern: string, path: string, search = "") {
  const p = pattern.trim();
  if (!p) return false;
  const target = p.includes("?") ? path + search : path;
  const re = new RegExp("^" + p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$", "i");
  const norm = (s: string) => (s.length > 1 ? s.replace(/\/$/, "") : s);
  return re.test(target) || re.test(norm(target));
}
