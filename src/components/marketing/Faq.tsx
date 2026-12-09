"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export function Faq({ items }: { items: { q: string; a: string }[] }) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  return (
    <div className="divide-y divide-border rounded-2xl border border-border bg-white">
      {items.map((item, idx) => {
        const open = openIdx === idx;
        return (
          <div key={item.q}>
            <button
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
              onClick={() => setOpenIdx(open ? null : idx)}
            >
              <span className="text-sm font-semibold text-ink sm:text-base">{item.q}</span>
              <ChevronDown className={cn("h-4 w-4 shrink-0 text-ink-soft transition-transform", open && "rotate-180")} />
            </button>
            {open && <p className="px-5 pb-4 text-sm leading-relaxed text-ink-soft">{item.a}</p>}
          </div>
        );
      })}
    </div>
  );
}
