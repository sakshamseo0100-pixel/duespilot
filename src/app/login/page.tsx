import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = {
  title: "Login",
  description: "Log in to your DuesPilot account.",
  // A login form has no unique content for search and nothing crawlable
  // behind it, so it shouldn't be indexed or have its links followed.
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  const googleEnabled = Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );
  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-gradient-to-b from-blue-light/60 to-transparent px-5 py-16">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-white p-8 shadow-sm">
        <Link href="/" className="flex items-center justify-center gap-2 font-bold text-navy">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy text-sm text-white">DP</span>
          <span className="text-lg tracking-tight">DuesPilot</span>
        </Link>
        <h1 className="mt-6 text-center text-xl font-bold text-navy">Log in to your account</h1>
        <p className="mt-1 text-center text-sm text-ink-soft">Access your receivables dashboard</p>

        <Suspense fallback={null}>
          <LoginForm googleEnabled={googleEnabled} />
        </Suspense>

        <p className="mt-5 text-center text-sm text-ink-soft">
          New to DuesPilot?{" "}
          <Link href="/signup" className="font-semibold text-blue hover:underline">
            Create a free account
          </Link>
        </p>
      </div>
    </div>
  );
}
