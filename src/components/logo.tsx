import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7", className)} aria-hidden>
      <rect width="32" height="32" rx="9" className="fill-ink" />
      <path d="M9 21.5V12a3 3 0 013-3h8a3 3 0 013 3v5a3 3 0 01-3 3h-6.2L10.6 22.4a1 1 0 01-1.6-.9z" fill="#FBFAF7" />
      <circle cx="21.5" cy="10.5" r="3.5" fill="oklch(0.72 0.17 150)" stroke="var(--ink)" strokeWidth="1.6" />
    </svg>
  );
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("flex items-center gap-2 font-semibold tracking-tight text-ink", className)}>
      <LogoMark />
      <span className="text-[17px]">
        Amah <span className="text-primary">Live</span>
      </span>
    </Link>
  );
}
