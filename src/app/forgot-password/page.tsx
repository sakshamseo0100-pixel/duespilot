import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Mail } from "lucide-react";

export const metadata: Metadata = {
  title: "Forgot Password",
  description: "Get help regaining access to your DuesPilot account.",
  robots: { index: false, follow: false },
};

// DuesPilot doesn't yet have reliable self-service password reset emails
// (the shared sending address can only deliver to the account it's
// registered with — see src/lib/email.ts). Rather than ship a "check your
// inbox" flow that would silently fail for real users, this is an honest,
// human-assisted path instead.
export default function ForgotPasswordPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-5 py-16">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-white p-8 shadow-sm">
        <Link href="/" className="flex items-center justify-center gap-2 font-bold text-navy">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy text-sm text-white">DP</span>
          <span className="text-lg tracking-tight">DuesPilot</span>
        </Link>
        <h1 className="mt-6 text-center text-xl font-bold text-navy">Reset your password</h1>
        <p className="mt-2 text-center text-sm text-ink-soft">
          Self-service reset isn&rsquo;t available yet. Email our team and we&rsquo;ll verify you and get you back in
          within one business day.
        </p>
        <a
          href="mailto:hello@duespilot.in?subject=Password%20reset%20request"
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-blue px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-[#1d4ed8]"
        >
          <Mail className="h-4 w-4" /> Email hello@duespilot.in
        </a>
        <Link href="/login" className="mt-5 flex items-center justify-center gap-1 text-sm font-medium text-blue hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to login
        </Link>
      </div>
    </div>
  );
}
