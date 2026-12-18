import { redirect } from "next/navigation";
import { currentMe } from "@/lib/me";
import { AppProvider } from "@/components/app/provider";
import { Shell } from "@/components/app/shell";
import type { MeDto } from "@/lib/client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard", robots: { index: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await currentMe();
  if (!me) redirect("/login");
  if (me.suspended && !me.isSuperAdmin) {
    return (
      <main className="flex min-h-dvh items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border bg-card p-8 text-center">
          <h1 className="text-xl font-semibold text-ink">This workspace is suspended</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {me.workspace.name} is temporarily unavailable and its chat widget is turned off. Please contact Amah Live support to restore it.
          </p>
        </div>
      </main>
    );
  }
  return (
    <AppProvider initial={me as MeDto}>
      <Shell>{children}</Shell>
    </AppProvider>
  );
}
