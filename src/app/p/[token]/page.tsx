import type { Metadata } from "next";
import { loadPortalStatement } from "@/lib/portal";
import { PortalView } from "./PortalView";

export const metadata: Metadata = {
  title: "Your account statement",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

// Public, login-free statement page. The token in the URL is the only
// credential; an invalid one renders a plain "link not valid" screen rather
// than a 404 so a customer who mistyped it isn't left guessing.
export default async function PortalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const statement = await loadPortalStatement(token);

  if (!statement) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-bg px-6">
        <div className="max-w-md rounded-2xl border border-border bg-surface p-8 text-center">
          <h1 className="text-lg font-bold text-ink">This link isn&rsquo;t valid</h1>
          <p className="mt-2 text-sm text-ink-soft">
            The statement link you opened is incomplete or no longer active. Please ask the business that
            sent it for a fresh link.
          </p>
        </div>
      </main>
    );
  }

  return <PortalView token={token} initial={statement} />;
}
