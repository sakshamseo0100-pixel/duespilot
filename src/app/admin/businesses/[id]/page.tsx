import { OrgManagementPanel } from "@/components/admin/OrgManagementPanel";

export const dynamic = "force-dynamic";

export default async function BusinessDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OrgManagementPanel organizationId={id} />;
}
