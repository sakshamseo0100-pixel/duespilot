import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getRealAdminUser } from "@/lib/auth";
import { SessionProvider } from "@/components/dashboard/SessionContext";
import { AdminSidebar } from "@/components/admin/AdminSidebar";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s | DuesPilot Admin" },
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

// Always the real, non-support-session identity — see getRealAdminUser()'s
// doc comment in src/lib/auth.ts. A platform admin currently inside a
// support session still sees their true identity and full admin nav here;
// the support session only affects what getCurrentUser() returns to the
// customer-facing /dashboard tree.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getRealAdminUser();
  if (!user) redirect("/login?next=/admin");
  if (!user.isPlatformAdmin) redirect("/dashboard");

  return (
    <SessionProvider user={user}>
      <div className="flex min-h-screen bg-bg">
        <AdminSidebar className="hidden lg:flex" />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-between border-b border-border bg-white px-4 py-3 sm:px-6">
            <div className="text-sm text-ink-soft">
              Signed in as <span className="font-medium text-ink">{user.name}</span> ·{" "}
              <span className="rounded-full bg-navy/5 px-2 py-0.5 text-xs font-semibold text-navy">
                {user.platformAdminRole === "SUPER_ADMIN" ? "Super Admin" : "Support Agent"}
              </span>
            </div>
            <a href="/dashboard" className="text-xs font-medium text-ink-soft hover:text-ink">
              ← Back to product
            </a>
          </header>
          <main className="flex-1 p-4 sm:p-6">{children}</main>
        </div>
      </div>
    </SessionProvider>
  );
}
