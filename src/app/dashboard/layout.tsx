import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { SessionProvider } from "@/components/dashboard/SessionContext";
import { ThemeProvider } from "@/components/dashboard/ThemeProvider";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { Topbar } from "@/components/dashboard/Topbar";
import { WelcomePopup } from "@/components/dashboard/WelcomePopup";
import { AiAssistant } from "@/components/dashboard/AiAssistant";
import { SupportSessionBanner } from "@/components/dashboard/SupportSessionBanner";

export const metadata: Metadata = {
  title: {
    default: "Dashboard",
    template: "%s | DuesPilot Dashboard",
  },
  robots: { index: false, follow: false },
};

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/dashboard");
  }

  // A suspended organization is blocked entirely — but never for a platform
  // admin themselves (their own real identity, or a support session
  // layered onto this org), so DuesPilot's own team can still get in to fix
  // whatever needs fixing. Nothing here deletes or hides any data; it's
  // purely a view-time block.
  if (user.orgStatus === "SUSPENDED" && !user.isPlatformAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg p-6">
        <div className="max-w-sm rounded-xl border border-border bg-surface p-6 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-8 w-8 text-error" />
          <h1 className="mt-3 text-lg font-bold text-ink">Account suspended</h1>
          <p className="mt-2 text-sm text-ink-soft">
            {user.organizationName}&rsquo;s DuesPilot account has been suspended. All your data is safe and
            nothing has been deleted — contact DuesPilot support to resolve this.
          </p>
        </div>
      </div>
    );
  }

  return (
    <SessionProvider user={user}>
      <ThemeProvider>
        {user.supportSession && (
          <SupportSessionBanner
            reason={user.supportSession.reason}
            expiresAt={user.supportSession.expiresAt.toISOString()}
            homeOrganizationName={user.supportSession.homeOrganizationName}
          />
        )}
        <WelcomePopup />
        <AiAssistant />
        <div className="flex min-h-screen bg-bg">
          <Sidebar className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen" />
          <div className="flex min-w-0 flex-1 flex-col">
            <Topbar />
            {/* Extra bottom padding so page content (e.g. a collapsed card's
                trailing label) never sits directly under the fixed "Ask AI"
                launcher button in the bottom-right corner. */}
            <main className="flex-1 p-4 pb-24 sm:p-6 sm:pb-28">{children}</main>
          </div>
        </div>
      </ThemeProvider>
    </SessionProvider>
  );
}
