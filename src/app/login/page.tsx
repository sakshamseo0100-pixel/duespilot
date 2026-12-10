import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { LoginHeroPanel } from "@/components/marketing/LoginHeroPanel";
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
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden lg:block">
        <LoginHeroPanel />
      </div>

      <div className="relative flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
        <div className="absolute right-6 top-6 flex items-center gap-2 text-sm text-ink-soft sm:right-10 sm:top-8">
          <span className="hidden sm:inline">New to DuesPilot?</span>
          <Button href="/signup" variant="outline" size="sm">Sign Up</Button>
        </div>

        <div className="mx-auto w-full max-w-sm">
          <Link href="/" className="flex items-center gap-2 font-bold text-navy lg:hidden">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy text-sm text-white">DP</span>
            <span className="text-lg tracking-tight">DuesPilot</span>
          </Link>

          <h1 className="mt-8 text-2xl font-bold tracking-tight text-navy lg:mt-0">Welcome back</h1>
          <p className="mt-1.5 text-sm text-ink-soft">Sign in to continue to your DuesPilot workspace.</p>

          <div className="mt-8">
            <Suspense fallback={null}>
              <LoginForm googleEnabled={googleEnabled} />
            </Suspense>
          </div>

          <p className="mt-6 text-center text-sm text-ink-soft">
            Don&rsquo;t have an account?{" "}
            <Link href="/signup" className="font-semibold text-blue hover:underline">
              Create account
            </Link>
          </p>

          <div className="mt-8 flex items-center justify-center gap-4 border-t border-border pt-5 text-xs text-ink-soft">
            <span className="flex items-center gap-1.5"><Lock className="h-3.5 w-3.5" /> Encrypted connection</span>
            <span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" /> Privacy first</span>
          </div>
        </div>
      </div>
    </div>
  );
}
