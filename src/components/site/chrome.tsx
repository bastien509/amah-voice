import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/logo";
import { PLAN_ORDER, PLANS } from "@/lib/plans";
import { cn } from "@/lib/utils";

export function SiteNav() {
  return (
    <header className="sticky top-0 z-40 border-b border-transparent bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-5">
        <Logo />
        <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex" aria-label="Main">
          <Link href="/#features" className="hover:text-ink">
            Features
          </Link>
          <Link href="/#ai" className="hover:text-ink">
            AI agent
          </Link>
          <Link href="/#channels" className="hover:text-ink">
            Channels
          </Link>
          <Link href="/pricing" className="hover:text-ink">
            Pricing
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Button variant="ghost" className="hidden sm:inline-flex" render={<Link href="/login" />}>
            Sign in
          </Button>
          <Button className="h-9 px-4" render={<Link href="/signup" />}>
            Start free
          </Button>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t bg-background">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-sm text-muted-foreground">Live chat, real-time visitor tracking and an AI agent for small businesses that want to answer every customer.</p>
        </div>
        <FooterCol title="Product" links={[["Features", "/#features"], ["AI agent", "/#ai"], ["Channels", "/#channels"], ["Pricing", "/pricing"]]} />
        <FooterCol title="Get started" links={[["Create account", "/signup"], ["Sign in", "/login"], ["Mobile app", "/#mobile"]]} />
        <FooterCol title="Amah" links={[["amah.ai", "https://amah.ai"], ["Terms", "/terms"], ["Privacy", "/privacy"]]} />
      </div>
      <div className="border-t py-6 text-center text-xs text-muted-foreground">© {new Date().getFullYear()} Amah Live. All rights reserved.</div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <div className="text-sm font-semibold text-ink">{title}</div>
      <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
        {links.map(([l, h]) => (
          <li key={l}>
            <Link href={h} className="hover:text-ink">
              {l}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PricingCards() {
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {PLAN_ORDER.map((id) => {
        const p = PLANS[id];
        const pop = id === "GROWTH";
        return (
          <div key={id} className={cn("relative flex flex-col rounded-2xl border bg-card p-6", pop && "border-ink shadow-[0_8px_30px_rgba(15,23,42,0.08)]")}>
            {pop && <span className="absolute -top-3 left-6 rounded-full bg-ink px-2.5 py-0.5 text-xs font-medium text-white">Most popular</span>}
            <h3 className="text-base font-semibold text-ink">{p.name}</h3>
            <p className="mt-1 min-h-10 text-sm text-muted-foreground">{p.tagline}</p>
            <div className="mt-5 flex items-baseline gap-1">
              <span className="text-4xl font-semibold tracking-tight text-ink">${p.price}</span>
              <span className="text-sm text-muted-foreground">/ month</span>
            </div>
            <Button className="mt-6 h-10 w-full" variant={pop ? "default" : "outline"} render={<Link href="/signup" />}>
              {p.price === 0 ? "Start free" : `Start with ${p.name}`}
            </Button>
            <ul className="mt-6 space-y-2.5 text-sm">
              {p.highlights.map((h) => (
                <li key={h} className="flex gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span className="text-ink/90">{h}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
