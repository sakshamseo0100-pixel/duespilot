import type { Metadata } from "next";
import { ComingSoon } from "@/components/marketing/ComingSoon";

export const metadata: Metadata = {
  title: "Guides — Coming Soon",
  description:
    "Step-by-step guides on receivables management, invoicing and payment follow-ups — coming soon.",
};

export default function GuidesComingSoonPage() {
  return (
    <ComingSoon
      eyebrowLabel="Guides"
      heading="We're Updating Our Resources"
      description="We're working on practical blogs, guides and industry insights to help businesses manage their receivables more effectively. Our resources will be available soon."
    />
  );
}
