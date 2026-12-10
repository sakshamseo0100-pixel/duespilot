"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

const GOOGLE_ERRORS: Record<string, string> = {
  google_not_configured: "Google Sign-In isn't set up yet.",
  google_state_mismatch: "Google Sign-In session expired — please try again.",
  google_exchange_failed: "Couldn't complete Google Sign-In — please try again.",
  google_email_unverified: "Your Google email isn't verified.",
  account_disabled: "This account has been disabled. Contact your organization's admin.",
};

export function LoginForm({ googleEnabled }: { googleEnabled: boolean }) {
  const router = useRouter();
  const search = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const urlError = search.get("error");
  const [error, setError] = useState<string | null>(
    urlError ? GOOGLE_ERRORS[urlError] ?? "Something went wrong." : null
  );
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Login failed.");
        setLoading(false);
        return;
      }
      const next = search.get("next") ?? "/dashboard";
      router.push(next);
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
      setLoading(false);
    }
  }

  return (
    <>
    {googleEnabled && (
      <>
        <a
          href="/api/auth/google/start"
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm font-semibold text-ink hover:bg-bg"
        >
          <svg viewBox="0 0 48 48" className="h-4 w-4"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.1 8 3l5.7-5.7C34.5 6 29.5 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.7-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.6 15.9 18.9 13 24 13c3.1 0 5.8 1.1 8 3l5.7-5.7C34.5 6 29.5 4 24 4c-7.4 0-13.8 4.2-17 10.3z"/><path fill="#4CAF50" d="M24 44c5.4 0 10.3-1.8 14-5.3l-6.5-5.3c-2 1.4-4.6 2.3-7.5 2.3-5.2 0-9.6-3.3-11.2-8l-6.5 5C9.9 39.6 16.4 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.2 4.3-4.1 5.7l6.5 5.3C40.9 36 44 30.5 44 24c0-1.3-.1-2.7-.4-3.5z"/></svg>
          Continue with Google
        </a>
        <div className="my-5 flex items-center gap-3 text-xs text-ink-soft">
          <div className="h-px flex-1 bg-border" />
          or
          <div className="h-px flex-1 bg-border" />
        </div>
      </>
    )}
    <form className={googleEnabled ? "space-y-4" : "mt-6 space-y-4"} onSubmit={onSubmit}>
      <label className="block text-sm">
        <span className="font-medium text-ink">Business email</span>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.in"
          className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
        />
      </label>
      <label className="block text-sm">
        <div className="flex items-center justify-between">
          <span className="font-medium text-ink">Password</span>
          <Link href="/forgot-password" className="text-xs font-medium text-blue hover:underline">
            Forgot password?
          </Link>
        </div>
        <div className="relative mt-1.5">
          <input
            type={showPassword ? "text" : "password"}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            className="w-full rounded-lg border border-border px-3.5 py-2.5 pr-10 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-soft hover:text-ink"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </label>
      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Log In <ArrowRight className="h-4 w-4" /></>}
      </Button>
    </form>
    </>
  );
}
