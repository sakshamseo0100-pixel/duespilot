import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { FeatureTracker } from "@/components/platform/FeatureTracker";

export const metadata: Metadata = {
  title: "Product Improvement & A-Z Gap Analysis",
};

export const dynamic = "force-dynamic";

export default async function FeatureTrackerPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/dashboard/platform/features");
  if (!user.isPlatformAdmin) redirect("/dashboard");

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/platform" className="inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Platform
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-navy">Product Improvement &amp; A&ndash;Z Gap Analysis</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Internal-only. What&apos;s implemented, what needs work, and what&apos;s still planned across the
          whole product.
        </p>
      </div>
      <FeatureTracker />
    </div>
  );
}
