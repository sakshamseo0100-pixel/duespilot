import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";

export const metadata: Metadata = {
  title: "Login",
  description: "Log in to your DuesPilot account.",
};

export default function LoginPage() {
  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-gradient-to-b from-blue-light/60 to-transparent px-5 py-16">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-white p-8 shadow-sm">
        <Link href="/" className="flex items-center justify-center gap-2 font-bold text-navy">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy text-sm text-white">DP</span>
          <span className="text-lg tracking-tight">DuesPilot</span>
        </Link>
        <h1 className="mt-6 text-center text-xl font-bold text-navy">Log in to your account</h1>
        <p className="mt-1 text-center text-sm text-ink-soft">Access your receivables dashboard</p>

        <form className="mt-6 space-y-4">
          <label className="block text-sm">
            <span className="font-medium text-ink">Business email</span>
            <input
              type="email"
              placeholder="you@company.in"
              className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">Password</span>
            <input
              type="password"
              placeholder="••••••••"
              className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
          </label>
          <Button href="/dashboard" className="w-full">
            Log In <ArrowRight className="h-4 w-4" />
          </Button>
        </form>

        <p className="mt-5 text-center text-xs text-ink-soft">
          This is a demo login screen. Submitting goes straight to the interactive demo dashboard —
          real authentication requires Supabase (or another provider) credentials to be configured.
        </p>
        <p className="mt-4 text-center text-sm text-ink-soft">
          New to DuesPilot?{" "}
          <Link href="/contact" className="font-semibold text-blue hover:underline">
            Book a free demo
          </Link>
        </p>
      </div>
    </div>
  );
}
