"use client";

// Light/dark appearance for the dashboard only (not the public site or the
// Super Admin panel — see the note in globals.css). The theme lives as a
// class ("dark") on a wrapper div inside this provider, never on <html>, so
// it can never leak into the marketing site in the same tab. Switching
// themes just toggles that class and re-renders — no navigation, no full
// page reload, consistent with the requirement.
//
// No-flash-of-wrong-theme: this component renders a tiny inline <script> as
// the wrapper div's first child (see NO_FLASH_THEME_SCRIPT below), which
// runs synchronously while the server-rendered HTML is still being parsed —
// before paint and before React hydrates — and adds the "dark" class
// directly via the DOM if that's what's stored. This component's own first
// render then reads the same localStorage key, so React's state and the
// class the script already applied agree from the very first frame.

import { createContext, useContext, useState } from "react";

export type Theme = "light" | "dark";
const STORAGE_KEY = "dp-theme";

const ThemeCtx = createContext<{ theme: Theme; setTheme: (t: Theme) => void; toggleTheme: () => void } | null>(null);

function readStoredTheme(): Theme {
  if (typeof window === "undefined") return "light";
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Lazily read from localStorage on first render (client only) so this
  // matches whatever the inline no-flash script already applied, instead of
  // starting at "light" and visibly flipping a moment later. This runs once
  // per mount, on the client, so there's no separate re-sync effect needed.
  const [theme, setThemeState] = useState<Theme>(() => readStoredTheme());

  function setTheme(t: Theme) {
    setThemeState(t);
    try {
      window.localStorage.setItem(STORAGE_KEY, t);
    } catch {
      // Private browsing / storage disabled — the toggle still works for
      // the rest of this session, it just won't be remembered next time.
    }
  }

  function toggleTheme() {
    setTheme(theme === "dark" ? "light" : "dark");
  }

  return (
    <ThemeCtx.Provider value={{ theme, setTheme, toggleTheme }}>
      <div id="dp-dashboard-root" className={theme === "dark" ? "dark" : undefined}>
        {/* Runs synchronously while the HTML is still being parsed, before
            the children below are added to the DOM — so by the time they
            exist, this div's class (and therefore every CSS variable they
            read) is already correct. This is what prevents a flash of the
            wrong theme on reload; see the file header comment. */}
        <script dangerouslySetInnerHTML={{ __html: NO_FLASH_THEME_SCRIPT }} />
        {children}
      </div>
    </ThemeCtx.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeCtx);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}

const NO_FLASH_THEME_SCRIPT = `
try {
  var t = window.localStorage.getItem('${STORAGE_KEY}');
  if (t === 'dark') {
    document.getElementById('dp-dashboard-root')?.classList.add('dark');
  }
} catch (e) {}
`;
