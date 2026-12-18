import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/** Social share card (Facebook, WhatsApp, LinkedIn, X, Slack…): 1200×630, rendered once at build time. */
export const OG_SIZE = { width: 1200, height: 630 };

const INK = "#141B2B";
const PAPER = "#FBFAF7";
const TEAL = "#0F766E";
const GREEN = "#34C77B";
const MUTED = "#5B6170";
const LINE = "#E7E3DA";

const fonts = async () => {
  const dir = join(process.cwd(), "src/assets/fonts");
  const [regular, semibold] = await Promise.all([readFile(join(dir, "Geist-400.ttf")), readFile(join(dir, "Geist-600.ttf"))]);
  return [
    { name: "Geist", data: regular, weight: 400 as const, style: "normal" as const },
    { name: "Geist", data: semibold, weight: 600 as const, style: "normal" as const },
  ];
};

function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <rect width="32" height="32" rx="9" fill={INK} />
      <path d="M9 21.5V12a3 3 0 013-3h8a3 3 0 013 3v5a3 3 0 01-3 3h-6.2L10.6 22.4a1 1 0 01-1.6-.9z" fill={PAPER} />
      <circle cx="21.5" cy="10.5" r="3.5" fill={GREEN} stroke={INK} strokeWidth="1.6" />
    </svg>
  );
}

const VISITORS = [
  { initials: "MJ", color: "#EA580C", place: "Port-au-Prince", page: "Pricing", time: "2m 14s" },
  { initials: "SL", color: "#0E7490", place: "Montréal", page: "Checkout", time: "48s" },
  { initials: "AD", color: "#7C3AED", place: "Miami", page: "Linen shirt", time: "5m 02s" },
];

export async function ogImage({ kicker, title, accent, sub }: { kicker: string; title: string; accent: string; sub: string }) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: PAPER, fontFamily: "Geist", color: INK, padding: 64 }}>
        {/* Left: message */}
        <div style={{ display: "flex", flexDirection: "column", width: 600, justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <Mark size={52} />
            <div style={{ display: "flex", fontSize: 32, fontWeight: 600, letterSpacing: -0.5 }}>
              Amah<span style={{ color: TEAL, marginLeft: 8 }}>Live</span>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 22, color: MUTED }}>
              <div style={{ width: 12, height: 12, borderRadius: 12, background: GREEN }} />
              {kicker}
            </div>
            <div style={{ display: "flex", flexDirection: "column", marginTop: 16, fontSize: 54, fontWeight: 600, lineHeight: 1.06, letterSpacing: -1.6 }}>
              <span>{title}</span>
              <span style={{ color: TEAL }}>{accent}</span>
            </div>
            <div style={{ display: "flex", marginTop: 22, fontSize: 25, lineHeight: 1.35, color: MUTED }}>{sub}</div>
          </div>
          <div style={{ display: "flex", fontSize: 22, fontWeight: 600, color: TEAL }}>live.amah.ai</div>
        </div>

        {/* Right: product snapshot */}
        <div style={{ display: "flex", flexDirection: "column", marginLeft: 48, flex: 1, justifyContent: "center", gap: 18 }}>
          <div style={{ display: "flex", flexDirection: "column", background: "#FFFFFF", border: `1.5px solid ${LINE}`, borderRadius: 24, padding: "22px 24px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <span style={{ fontSize: 22, fontWeight: 600 }}>Live visitors</span>
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 18, color: MUTED, border: `1.5px solid ${LINE}`, borderRadius: 99, padding: "4px 12px" }}>
                <div style={{ width: 9, height: 9, borderRadius: 9, background: GREEN }} />3 online
              </div>
            </div>
            {VISITORS.map((v) => (
              <div key={v.initials} style={{ display: "flex", alignItems: "center", gap: 14, paddingTop: 14, paddingBottom: 14, borderTop: `1.5px solid ${LINE}` }}>
                <div style={{ display: "flex", width: 44, height: 44, borderRadius: 44, background: v.color, color: "#fff", fontSize: 17, fontWeight: 600, alignItems: "center", justifyContent: "center" }}>
                  {v.initials}
                </div>
                <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                  <span style={{ fontSize: 19, fontWeight: 600 }}>{v.page}</span>
                  <span style={{ fontSize: 16, color: MUTED }}>{v.place}</span>
                </div>
                <span style={{ fontSize: 17, color: MUTED }}>{v.time}</span>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", alignSelf: "flex-end", alignItems: "center", gap: 12, background: TEAL, color: "#fff", borderRadius: 22, borderBottomRightRadius: 6, padding: "14px 20px", fontSize: 20 }}>
            Hi! Need help choosing a size?
          </div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: await fonts() },
  );
}
