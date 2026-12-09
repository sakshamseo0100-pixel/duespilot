"use client";

import { createContext, useContext } from "react";
import type { SessionUser } from "@/lib/auth";

const SessionCtx = createContext<SessionUser | null>(null);

export function SessionProvider({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  return <SessionCtx.Provider value={user}>{children}</SessionCtx.Provider>;
}

export function useSession(): SessionUser {
  const ctx = useContext(SessionCtx);
  if (!ctx) throw new Error("useSession must be used within SessionProvider");
  return ctx;
}

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export const ROLE_LABELS: Record<SessionUser["role"], string> = {
  OWNER: "Organisation Owner",
  ADMIN: "Admin",
  FINANCE_MANAGER: "Finance Manager",
  ACCOUNTS_EXECUTIVE: "Accounts Executive",
  READ_ONLY: "Read-only User",
};
