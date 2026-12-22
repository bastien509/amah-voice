"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CircleHelp, Loader2, MessageSquareText, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useEvent } from "@/components/app/provider";
import { api, timeAgo } from "@/lib/client";

interface Question {
  id: string;
  question: string;
  count: number;
  conversationId: string | null;
  lastAskedAt: string;
}

/** Questions the AI couldn't answer, each one turned into knowledge in a click. */
export function UnansweredQuestions({ onAnswered }: { onAnswered: () => void }) {
  const [list, setList] = useState<Question[] | null>(null);
  const [answering, setAnswering] = useState<Question | null>(null);

  const load = useCallback(() => {
    api<{ questions: Question[] }>("/api/ai/unanswered")
      .then((r) => setList(r.questions))
      .catch((e) => toast.error(e.message));
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  useEvent("unanswered:count", load);

  async function dismiss(q: Question) {
    setList((l) => l?.filter((x) => x.id !== q.id) ?? l);
    try {
      await api(`/api/ai/unanswered/${q.id}`, { body: { action: "dismiss" } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't dismiss");
      load();
    }
  }

  return (
    <section className="rounded-2xl border bg-card p-5 sm:p-6" aria-labelledby="unanswered-h">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="unanswered-h" className="flex items-center gap-2 text-base font-semibold text-ink">
            Unanswered questions
            {list && list.length > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">{list.length}</span>}
          </h2>
          <p className="text-sm text-muted-foreground">Questions your assistant couldn&apos;t answer from your knowledge. Answer once, and it knows from now on.</p>
        </div>
      </div>

      {!list ? (
        <div className="flex justify-center py-8 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      ) : list.length === 0 ? (
        <div className="mt-4 flex items-center gap-3 rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">
          <CircleHelp className="size-5 shrink-0 text-primary" />
          Nothing to answer right now. When a customer asks something your assistant doesn&apos;t know, it shows up here.
        </div>
      ) : (
        <ul className="mt-4 divide-y rounded-xl border">
          {list.map((q) => (
            <li key={q.id} className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink">“{q.question}”</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Asked {q.count > 1 ? <span className="font-semibold text-amber-700">{q.count} times</span> : "once"} · last {timeAgo(q.lastAskedAt)}
                  {q.conversationId && (
                    <>
                      {" · "}
                      <Link href={`/app/inbox?c=${q.conversationId}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                        <MessageSquareText className="size-3" /> View chat
                      </Link>
                    </>
                  )}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button size="sm" onClick={() => setAnswering(q)}>
                  Add answer
                </Button>
                <Button size="sm" variant="ghost" onClick={() => dismiss(q)} aria-label={`Dismiss “${q.question}”`}>
                  <X className="size-4" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <AnswerDialog
        q={answering}
        onClose={() => setAnswering(null)}
        onDone={() => {
          setAnswering(null);
          load();
          onAnswered();
        }}
      />
    </section>
  );
}

function AnswerDialog({ q, onClose, onDone }: { q: Question | null; onClose: () => void; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (q) {
      setTitle(q.question.slice(0, 160));
      setAnswer("");
    }
  }, [q]);

  async function submit() {
    if (!q) return;
    setBusy(true);
    try {
      await api(`/api/ai/unanswered/${q.id}`, { body: { action: "answer", title, answer } });
      toast.success("Added to your assistant's knowledge");
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={Boolean(q)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Teach your assistant</DialogTitle>
          <DialogDescription>Write the answer the way you&apos;d explain it to a customer. The assistant will use it for this question and similar ones.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="uq-t">Question</Label>
            <Input id="uq-t" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={160} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="uq-a">Answer</Label>
            <Textarea id="uq-a" value={answer} onChange={(e) => setAnswer(e.target.value)} className="min-h-32" required autoFocus />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || answer.trim().length < 5}>
              {busy && <Loader2 className="size-4 animate-spin" />} Save answer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
