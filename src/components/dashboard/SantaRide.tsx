"use client";

// A small, flat-design Santa-on-a-bicycle illustration that rides across
// the welcome popup's header banner on a loop. Deliberately simple line-art
// (no photorealistic or 3D rendering, no sound, no screen-wide takeover) so
// it reads as a tasteful seasonal touch inside a B2B product rather than a
// children's-app animation. Used only during the Christmas window — see
// src/lib/festive.ts — and never shown on its own; it's one element inside
// WelcomePopup's existing banner.
export function SantaRide() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 bottom-2 h-14 overflow-hidden"
    >
      <div className="santa-ride-track absolute bottom-0">
        <SantaOnBicycle />
      </div>
      <style>{`
        /* Animating "left" rather than transform: translateX on purpose —
           a percentage in a transform resolves against the moving
           element's OWN box (so it'd barely move), while "left" resolves
           against the containing block's width, which is what actually
           scales correctly across the popup's responsive width. */
        .santa-ride-track {
          left: -110px;
          animation: santa-ride 7s linear infinite;
        }
        @keyframes santa-ride {
          from { left: -110px; }
          to { left: calc(100% + 10px); }
        }
        @media (prefers-reduced-motion: reduce) {
          .santa-ride-track { animation: none; left: 40%; }
        }
      `}</style>
    </div>
  );
}

function SantaOnBicycle() {
  return (
    <svg width="96" height="56" viewBox="0 0 96 56" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* wheels */}
      <circle cx="22" cy="42" r="12" stroke="white" strokeOpacity="0.85" strokeWidth="2.5" />
      <circle cx="74" cy="42" r="12" stroke="white" strokeOpacity="0.85" strokeWidth="2.5" />
      <circle cx="22" cy="42" r="2" fill="white" fillOpacity="0.85" />
      <circle cx="74" cy="42" r="2" fill="white" fillOpacity="0.85" />
      {/* frame */}
      <path
        d="M22 42 L42 20 L58 20 L74 42 M42 20 L48 42 M58 20 L48 42"
        stroke="white"
        strokeOpacity="0.85"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* handlebar + seat */}
      <path d="M58 20 L64 14" stroke="white" strokeOpacity="0.85" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M42 20 L38 17" stroke="white" strokeOpacity="0.85" strokeWidth="2.5" strokeLinecap="round" />
      {/* Santa: legs + boots */}
      <path d="M48 42 L40 32" stroke="#fde68a" strokeWidth="3" strokeLinecap="round" />
      <path d="M40 32 L36 36" stroke="#1b1b1b" strokeWidth="3.5" strokeLinecap="round" />
      {/* body (red coat) */}
      <path
        d="M38 17 C34 10, 44 4, 50 9 L54 20 L40 24 Z"
        fill="#c23b56"
      />
      {/* white coat trim */}
      <path d="M39 22 L55 19" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
      {/* arm to handlebar */}
      <path d="M48 12 L64 14" stroke="#c23b56" strokeWidth="4" strokeLinecap="round" />
      <circle cx="64" cy="14" r="2" fill="#fde68a" />
      {/* head */}
      <circle cx="48" cy="8" r="6" fill="#fde68a" />
      {/* beard */}
      <path d="M43 9 C45 15, 51 15, 53 9 C53 13, 48 16, 48 16 C48 16, 43 13, 43 9 Z" fill="white" />
      {/* hat */}
      <path d="M42 6 C44 0, 54 0, 54 7 L42 7 Z" fill="#c23b56" />
      <rect x="41" y="6" width="14" height="2.5" rx="1.25" fill="white" />
      <circle cx="55" cy="2.5" r="2" fill="white" />
      {/* sack on the back */}
      <circle cx="33" cy="19" r="5.5" fill="#1b4332" />
    </svg>
  );
}
