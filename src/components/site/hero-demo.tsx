"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Bot } from "lucide-react";

// A looping, illustrative product scene for the landing page hero.
const PAGES = ["/", "/collections/summer", "/products/linen-shirt", "/cart"];
const SCRIPT = [
  { from: "visitor", text: "Hi! Does the linen shirt run small?" },
  { from: "ai", text: "It fits true to size. If you're between sizes, most customers go one size up for a relaxed look." },
  { from: "visitor", text: "Great, and do you ship to Toronto?" },
  { from: "ai", text: "Yes — 3 to 5 business days, free over $60. 🇨🇦" },
];

export function HeroDemo() {
  const reduce = useReducedMotion();
  const [page, setPage] = useState(0);
  const [shown, setShown] = useState(reduce ? SCRIPT.length : 0);
  const [secs, setSecs] = useState(42);

  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    const p = setInterval(() => setPage((x) => (x + 1) % PAGES.length), 3200);
    return () => {
      clearInterval(t);
      clearInterval(p);
    };
  }, [reduce]);

  useEffect(() => {
    if (reduce) return;
    const id = setTimeout(() => setShown((n) => (n >= SCRIPT.length ? 0 : n + 1)), shown >= SCRIPT.length ? 5000 : 1900);
    return () => clearTimeout(id);
  }, [shown, reduce]);

  return (
    <div className="relative mx-auto w-full max-w-[520px]" aria-hidden>
      {/* Visitor card */}
      <div className="rounded-2xl border bg-card p-4 shadow-[0_12px_40px_rgba(15,23,42,0.08)]">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="flex items-center gap-2 font-medium text-ink">
            <span className="live-dot" /> 3 visitors online
          </span>
          <span>Live</span>
        </div>
        <div className="mt-3 flex items-center gap-3 rounded-xl bg-accent/60 p-3">
          <span className="flex size-9 items-center justify-center rounded-full bg-[#7C3AED] text-xs font-semibold text-white">EM</span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium text-ink">Emma · Toronto</div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              Now on
              <AnimatePresence mode="wait">
                <motion.span key={page} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="font-medium text-primary">
                  {PAGES[page]}
                </motion.span>
              </AnimatePresence>
            </div>
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            {Math.floor(secs / 60)}m {String(secs % 60).padStart(2, "0")}s
          </span>
        </div>
        <div className="mt-2 flex items-center gap-3 px-3 py-2 text-xs text-muted-foreground">
          <span className="flex size-7 items-center justify-center rounded-full bg-[#EA580C] text-[10px] font-semibold text-white">#K2</span>
          Visitor #K2 · Miami · viewing /pricing
        </div>
      </div>

      {/* Chat card */}
      <div className="relative -mt-3 ml-8 rounded-2xl border bg-card shadow-[0_20px_60px_rgba(15,23,42,0.12)] sm:ml-16">
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <span className="flex size-7 items-center justify-center rounded-full bg-[#7C3AED] text-[10px] font-semibold text-white">EM</span>
          <div className="text-sm font-medium text-ink">Emma</div>
          <span className="ml-auto flex items-center gap-1 rounded-md bg-accent px-1.5 py-0.5 text-[11px] font-medium text-accent-foreground">
            <Bot className="size-3" /> AI replying
          </span>
        </div>
        <div className="h-[230px] space-y-2.5 overflow-hidden bg-background p-4">
          <AnimatePresence initial={false}>
            {SCRIPT.slice(0, shown).map((m, i) => (
              <motion.div
                key={`${i}-${m.text}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className={m.from === "visitor" ? "flex justify-start" : "flex justify-end"}
              >
                <div
                  className={
                    m.from === "visitor"
                      ? "max-w-[80%] rounded-2xl rounded-tl-md border bg-card px-3 py-2 text-[13px] text-ink"
                      : "max-w-[80%] rounded-2xl rounded-tr-md bg-accent px-3 py-2 text-[13px] text-accent-foreground ring-1 ring-primary/15"
                  }
                >
                  {m.text}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>

      {/* Notification */}
      <motion.div
        initial={reduce ? false : { opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.6, duration: 0.5 }}
        className="absolute -top-6 -right-2 hidden w-60 rounded-xl border bg-card p-3 shadow-lg sm:block"
      >
        <div className="text-[11px] font-medium text-muted-foreground">Amah Live · now</div>
        <div className="mt-0.5 text-[13px] font-semibold text-ink">New visitor from Toronto</div>
        <div className="text-xs text-muted-foreground">Viewing /products/linen-shirt</div>
      </motion.div>
    </div>
  );
}
