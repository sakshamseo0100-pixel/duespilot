import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getRealAdminUser } from "@/lib/auth";
import { TicketsTable } from "@/components/platform/TicketsTable";

export const metadata: Metadata = { title: "Support Tickets" };
export const dynamic = "force-dynamic";

export default async function AdminTicketsPage() {
  const user = await getRealAdminUser();
  if (!user) redirect("/login?next=/admin/tickets");
  if (!user.isPlatformAdmin) redirect("/dashboard");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy">Support Tickets</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Every ticket raised by every organisation, across the whole platform.
        </p>
      </div>
      <TicketsTable />
    </div>
  );
}
