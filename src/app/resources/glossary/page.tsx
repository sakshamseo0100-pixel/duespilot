import type { Metadata } from "next";
import { ComingSoon } from "@/components/marketing/ComingSoon";

export const metadata: Metadata = {
  title: "Glossary — Coming Soon",
  description:
    "A glossary of key receivables, invoicing and accounts-receivable finance terms — coming soon.",
};

export default function GlossaryComingSoonPage() {
  return (
    <ComingSoon
      eyebrowLabel="Glossary"
      heading="We're Updating Our Resources"
      description="We're working on practical blogs, guides and industry insights to help businesses manage their receivables more effectively. Our resources will be available soon."
    />
  );
}
