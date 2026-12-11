"use client";

import { useEffect, useState } from "react";
import confetti from "canvas-confetti";
import { Sparkles } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useSession } from "@/components/dashboard/SessionContext";
import { useOnboarding } from "@/components/dashboard/onboarding/OnboardingContext";

// Two party-popper bursts aimed inward from the bottom corners, like
// crackers going off on either side of the screen.
function fireWelcomeConfetti() {
  const colors = ["#2563eb", "#0f9d8a", "#d97706", "#10243a", "#ffffff"];
  const common: confetti.Options = { colors, startVelocity: 45, gravity: 0.9, ticks: 200, scalar: 1 };

  confetti({ ...common, particleCount: 70, angle: 60, spread: 55, origin: { x: 0, y: 0.75 } });
  confetti({ ...common, particleCount: 70, angle: 120, spread: 55, origin: { x: 1, y: 0.75 } });

  // A slightly delayed second volley so it reads as a little celebration
  // rather than a single flat burst.
  window.setTimeout(() => {
    confetti({ ...common, particleCount: 45, angle: 65, spread: 65, origin: { x: 0.05, y: 0.7 } });
    confetti({ ...common, particleCount: 45, angle: 115, spread: 65, origin: { x: 0.95, y: 0.7 } });
  }, 200);
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

// Original, in-house lines — not quotes from any real person or published
// work. One is picked per calendar day, so it reads as a deliberate "thought
// for today" rather than random noise.
const THOUGHTS = [
  "Small, steady steps build bigger businesses than big, rare leaps.",
  "A calm mind makes clearer decisions than a rushed one ever could.",
  "Every invoice you send is proof that you built something worth paying for.",
  "Progress rarely feels dramatic while it's happening — look back and you'll see how far you've come.",
  "The best time to tidy things up is before they pile up, not after.",
  "Consistency is a quiet kind of discipline, and it compounds.",
  "Today doesn't have to be perfect — it just has to move things forward.",
  "Good systems do the remembering so you don't have to.",
  "A business runs smoother when its numbers are honest with it.",
  "Clarity today saves cleanup tomorrow.",
  "You don't need a perfect plan — you need a good enough one you'll actually follow.",
  "Momentum is built one finished task at a time.",
  "Take care of the details, and the bigger picture tends to take care of itself.",
  "A short pause to plan is rarely wasted time.",
  "The work you do quietly and consistently is usually the work that matters most.",
];

// Bump this whenever the popup's content/design changes meaningfully, so
// everyone sees the new version once even within an already-open session.
const POPUP_VERSION = "4";

function thoughtOfTheDay(): string {
  const dayOfYear = Math.floor(
    (Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86400000
  );
  return THOUGHTS[dayOfYear % THOUGHTS.length];
}

// Shown once per browser session (not on every dashboard page nav, and not
// again until the next fresh login) — a warm greeting, not a nag.
export function WelcomePopup() {
  const session = useSession();
  const { loading: onboardingLoading, welcomeOpen, tourOpen } = useOnboarding();
  const [open, setOpen] = useState(false);
  const [thought, setThought] = useState("");

  useEffect(() => {
    // Wait for the onboarding state to resolve first, and don't double-
    // prompt a first-time user with this daily greeting on top of their
    // onboarding welcome/tour — it'll fire later in the same session once
    // that finishes (sessionStorage key below is only set once it actually
    // shows).
    if (onboardingLoading || welcomeOpen || tourOpen) return;
    const key = `duespilot_welcome_shown_v${POPUP_VERSION}_${session.id}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    setThought(thoughtOfTheDay());
    setOpen(true);
    fireWelcomeConfetti();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onboardingLoading, welcomeOpen, tourOpen]);

  const firstName = session.name.split(" ")[0];

  return (
    <Modal open={open} onClose={() => setOpen(false)} title="">
      <div className="-m-5 overflow-hidden rounded-2xl">
        <div className="bg-gradient-to-br from-blue to-indigo-600 px-6 pb-8 pt-7 text-center text-white">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/15">
            <Sparkles className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-xl font-semibold">
            {greeting()}, {firstName}
          </h3>
          <p className="mt-1 text-sm text-white/80">Great to see you at {session.organizationName}.</p>
        </div>

        <div className="space-y-5 px-6 py-6">
          <div className="rounded-xl bg-bg p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">Thought for today</p>
            <p className="mt-2 text-sm italic leading-relaxed text-ink">&ldquo;{thought}&rdquo;</p>
          </div>

          <Button className="w-full" onClick={() => setOpen(false)}>
            Let&rsquo;s make today count
          </Button>
        </div>
      </div>
    </Modal>
  );
}
