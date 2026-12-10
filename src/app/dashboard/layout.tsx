import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { SessionProvider } from "@/components/dashboard/SessionContext";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { Topbar } from "@/components/dashboard/Topbar";
import { WelcomePopup } from "@/components/dashboard/WelcomePopup";
import { AiAssistant } from "@/components/dashboard/AiAssistant";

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

  return (
    <SessionProvider user={user}>
      <WelcomePopup />
      <AiAssistant />
      <div className="flex min-h-screen bg-bg">
        <Sidebar className="hidden lg:flex" />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <main className="flex-1 p-4 sm:p-6">{children}</main>
        </div>
      </div>
    </SessionProvider>
  );
}
