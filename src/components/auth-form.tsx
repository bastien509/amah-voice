"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/logo";
import { api } from "@/lib/client";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const params = useSearchParams();
  const [form, setForm] = useState({ name: "", email: "", password: "", company: "", website: "" });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "signup") await api("/api/auth/signup", { body: form });
      else await api("/api/auth/login", { body: { email: form.email, password: form.password } });
      const next = params.get("next");
      router.push(next && (next.startsWith("/app") || next.startsWith("/adminpanel")) ? next : "/app");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,560px)]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 className="text-2xl font-semibold text-ink">{mode === "signup" ? "Create your free account" : "Welcome back"}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {mode === "signup" ? "Live chat on your website in five minutes. No credit card needed." : "Sign in to answer your visitors."}
          </p>
          <form onSubmit={submit} className="mt-8 space-y-4" noValidate={false}>
            {mode === "signup" && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="name">Your name</Label>
                  <Input id="name" autoComplete="name" value={form.name} onChange={set("name")} required minLength={2} className="h-10" />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="company">Business name</Label>
                    <Input id="company" autoComplete="organization" value={form.company} onChange={set("company")} required minLength={2} className="h-10" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="website">
                      Website <span className="font-normal text-muted-foreground">(optional)</span>
                    </Label>
                    <Input id="website" value={form.website} onChange={set("website")} placeholder="yourshop.com" className="h-10" />
                  </div>
                </div>
              </>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">Work email</Label>
              <Input id="email" type="email" autoComplete="email" value={form.email} onChange={set("email")} required className="h-10" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={show ? "text" : "password"}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  value={form.password}
                  onChange={set("password")}
                  required
                  minLength={mode === "signup" ? 8 : 1}
                  className="h-10 pr-10"
                />
                <button type="button" onClick={() => setShow(!show)} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-ink" aria-label={show ? "Hide password" : "Show password"}>
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              {mode === "signup" && <p className="text-xs text-muted-foreground">At least 8 characters.</p>}
            </div>
            {error && (
              <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            )}
            <Button type="submit" className="h-10 w-full" disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" />}
              {mode === "signup" ? "Create account" : "Sign in"}
            </Button>
          </form>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            {mode === "signup" ? (
              <>
                Already have an account?{" "}
                <Link href="/login" className="font-medium text-primary hover:underline">
                  Sign in
                </Link>
              </>
            ) : (
              <>
                New to Amah Live?{" "}
                <Link href="/signup" className="font-medium text-primary hover:underline">
                  Create a free account
                </Link>
              </>
            )}
          </p>
        </div>
      </div>
      <aside className="relative hidden overflow-hidden bg-ink p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="text-sm text-white/60">Trusted by small businesses that answer fast.</div>
        <div>
          <div className="space-y-3">
            <div className="flex items-center gap-2 rounded-xl bg-white/5 px-4 py-3 text-sm ring-1 ring-white/10">
              <span className="live-dot" /> New visitor from Miami is viewing <span className="font-medium">/pricing</span>
            </div>
            <div className="ml-10 rounded-2xl rounded-tl-md bg-white/10 px-4 py-3 text-sm ring-1 ring-white/10">Do you deliver this weekend?</div>
            <div className="mr-10 ml-auto w-fit rounded-2xl rounded-tr-md bg-primary px-4 py-3 text-sm">Yes! Orders before Friday 5pm arrive Saturday. 🚚</div>
          </div>
          <p className="mt-10 max-w-sm text-2xl leading-snug font-semibold tracking-tight">
            See who&apos;s on your site. Say hello at the right moment. Let AI handle the rest.
          </p>
        </div>
        <div className="text-xs text-white/50">© {new Date().getFullYear()} Amah Live</div>
      </aside>
    </div>
  );
}
