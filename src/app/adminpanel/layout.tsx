import { notFound, redirect } from "next/navigation";
import { currentAdmin } from "@/lib/admin";
import { currentMe } from "@/lib/me";
import { AdminShell } from "@/components/admin/shell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await currentAdmin();
  if (!admin) {
    // Signed-in customers get a 404: the panel isn't advertised.
    if (await currentMe()) notFound();
    redirect("/login?next=/adminpanel");
  }
  return <AdminShell admin={{ name: admin.name, email: admin.email }}>{children}</AdminShell>;
}
