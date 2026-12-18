"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { ChevronDown, Languages, Loader2, Lock, Sparkles, Wand2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";

type Mode = "suggest" | "shorter" | "friendlier" | "fix" | "kreyol" | "french" | "english";

const IMPROVE: { mode: Mode; label: string }[] = [
  { mode: "shorter", label: "Make it shorter" },
  { mode: "friendlier", label: "Make it friendlier" },
  { mode: "fix", label: "Fix spelling & grammar" },
];
const TRANSLATE: { mode: Mode; label: string }[] = [
  { mode: "kreyol", label: "Kreyòl" },
  { mode: "french", label: "Français" },
  { mode: "english", label: "English" },
];

const chip = "inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors disabled:opacity-50";

/** AI Copilot: drafts a reply or rewrites the agent's draft. It never sends anything by itself. */
export function CopilotBar({
  conversationId,
  text,
  setText,
  enabled,
}: {
  conversationId: string;
  text: string;
  setText: (t: string) => void;
  enabled: boolean;
}) {
  const [busy, setBusy] = useState<Mode | null>(null);

  if (!enabled) {
    return (
      <Link href="/app/billing" className={cn(chip, "text-muted-foreground hover:bg-muted")}>
        <Lock className="size-3.5" /> AI Copilot drafts replies for you · Starter and above
      </Link>
    );
  }

  async function run(mode: Mode) {
    setBusy(mode);
    try {
      const r = await api<{ text: string }>("/api/ai/copilot", { body: { conversationId, mode, draft: text } });
      setText(r.text);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Copilot failed");
    } finally {
      setBusy(null);
    }
  }

  const hasDraft = text.trim().length > 0;
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="AI Copilot">
      <button type="button" onClick={() => run("suggest")} disabled={busy !== null} className={cn(chip, "bg-accent text-accent-foreground hover:bg-accent/70")}>
        {busy === "suggest" ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
        {busy === "suggest" ? "Writing…" : "Suggest reply"}
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger disabled={!hasDraft || busy !== null} className={cn(chip, "text-ink hover:bg-muted")} title={hasDraft ? "Improve your draft" : "Write a draft first"}>
          {busy && busy !== "suggest" ? <Loader2 className="size-3.5 animate-spin" /> : <Wand2 className="size-3.5" />}
          Improve <ChevronDown className="size-3" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-52">
          {IMPROVE.map((o) => (
            <DropdownMenuItem key={o.mode} onClick={() => run(o.mode)}>
              <Wand2 className="size-4" /> {o.label}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-xs text-muted-foreground">Translate to</DropdownMenuLabel>
            {TRANSLATE.map((o) => (
              <DropdownMenuItem key={o.mode} onClick={() => run(o.mode)}>
                <Languages className="size-4" /> {o.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <span className="ml-1 text-[11px] text-muted-foreground">Review before sending</span>
    </div>
  );
}
