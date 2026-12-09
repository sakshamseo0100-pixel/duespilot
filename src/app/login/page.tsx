import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = {
  title: "Login",
  description: "Log in to your DuesPilot account.",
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

        <div className="mt-5 rounded-lg bg-bg px-3 py-2.5 text-xs text-ink-soft">
          <p className="font-semibold text-ink">Demo credentials</p>
          <p className="mt-1">
            owner@duespilot.demo / finance@duespilot.demo / accounts@duespilot.demo / viewer@duespilot.demo
          </p>
          <p>password: DuesPilot@123</p>
        </div>
        <p className="mt-4 text-center text-sm text-ink-soft">
          New to DuesPilot?{" "}
          <Link href="/signup" className="font-semibold text-blue hover:underline">
            Create a free account
          </Link>
        </p>
      </div>
    </div>
  );
}
