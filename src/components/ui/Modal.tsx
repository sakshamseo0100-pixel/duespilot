"use client";

import { X } from "lucide-react";
import { useEffect } from "react";

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    if (open) document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-navy/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-surface shadow-xl">
        {title ? (
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h3 className="font-semibold text-ink">{title}</h3>
            <button onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-md text-ink-soft hover:bg-bg">
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          // No title bar (e.g. a full-bleed hero header): float the close
          // button instead, so there's no empty white strip above the content.
          <button
            onClick={onClose}
            className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/80 text-ink-soft shadow-sm hover:bg-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
