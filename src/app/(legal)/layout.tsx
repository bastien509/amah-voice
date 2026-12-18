import { SiteFooter, SiteNav } from "@/components/site/chrome";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteNav />
      <main className="mx-auto max-w-2xl px-5 py-16 text-[15px] leading-relaxed text-ink/90 [&_h1]:text-3xl [&_h1]:font-semibold [&_h1]:text-ink [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-ink [&_p]:mt-3">
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
