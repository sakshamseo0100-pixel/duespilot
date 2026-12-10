import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getRealAdminUser } from "@/lib/auth";
import { LeadsTable } from "@/components/platform/LeadsTable";

export const metadata: Metadata = { title: "Leads" };
export const dynamic = "force-dynamic";

export default async function LeadsPage() {
  const user = await getRealAdminUser();
  if (!user) redirect("/login?next=/admin/leads");
  if (!user.isPlatformAdmin) redirect("/dashboard");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy">Demo Request Leads</h1>
        <p className="mt-1 text-sm text-ink-soft">Submissions from the public "Request a demo" form.</p>
      </div>
      <LeadsTable />
    </div>
  );
}
