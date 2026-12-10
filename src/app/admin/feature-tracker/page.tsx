import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getRealAdminUser } from "@/lib/auth";
import { FeatureTracker } from "@/components/platform/FeatureTracker";

export const metadata: Metadata = {
  title: "Product Improvement & A-Z Gap Analysis",
};

export const dynamic = "force-dynamic";

export default async function FeatureTrackerPage() {
  const user = await getRealAdminUser();
  if (!user) redirect("/login?next=/admin/feature-tracker");
  if (!user.isPlatformAdmin) redirect("/dashboard");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy">Product Improvement &amp; A&ndash;Z Gap Analysis</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Internal-only. What&apos;s implemented, what needs work, and what&apos;s still planned across the
          whole product.
        </p>
      </div>
      <FeatureTracker />
    </div>
  );
}
