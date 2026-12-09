import type { Metadata } from "next";
import { DashboardDataProvider } from "@/components/dashboard/DashboardDataContext";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { Topbar } from "@/components/dashboard/Topbar";

export const metadata: Metadata = {
  title: {
    default: "Dashboard",
    template: "%s | DuesPilot Dashboard",
  },
  robots: { index: false, follow: false },
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <DashboardDataProvider>
      <div className="flex min-h-screen bg-bg">
        <Sidebar className="hidden lg:flex" />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <main className="flex-1 p-4 sm:p-6">{children}</main>
        </div>
      </div>
    </DashboardDataProvider>
  );
}
