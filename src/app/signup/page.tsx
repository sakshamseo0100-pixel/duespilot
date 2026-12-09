import type { Metadata } from "next";
import Link from "next/link";
import { SignupForm } from "./SignupForm";

export const metadata: Metadata = {
  title: "Create your account",
  description: "Create your free DuesPilot account.",
};

export default function SignupPage() {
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
        <h1 className="mt-6 text-center text-xl font-bold text-navy">Create your account</h1>
        <p className="mt-1 text-center text-sm text-ink-soft">Start tracking receivables in minutes</p>

        <SignupForm googleEnabled={googleEnabled} />

        <p className="mt-4 text-center text-sm text-ink-soft">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-blue hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
