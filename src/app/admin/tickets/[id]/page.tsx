import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getRealAdminUser } from "@/lib/auth";
import { TicketDetailAdmin } from "@/components/platform/TicketDetailAdmin";

export const metadata: Metadata = { title: "Support Ticket" };
export const dynamic = "force-dynamic";

export default async function AdminTicketDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getRealAdminUser();
  if (!user) redirect("/login?next=/admin/tickets");
  if (!user.isPlatformAdmin) redirect("/dashboard");

  const { id } = await params;
  return <TicketDetailAdmin ticketId={id} />;
}
