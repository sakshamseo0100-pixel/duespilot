import { FileText, Wallet, PhoneCall, ShieldAlert, StickyNote, Phone } from "lucide-react";
import { formatDate } from "@/lib/utils";
import type { TimelineEvent, TimelineEventType } from "@/lib/customer-timeline";

const ICONS: Record<TimelineEventType, React.ComponentType<{ className?: string }>> = {
  invoice: FileText,
  payment: Wallet,
  followup: PhoneCall,
  dispute: ShieldAlert,
  note: StickyNote,
  call: Phone,
};

const TONE_CLASSES: Record<TimelineEventType, string> = {
  invoice: "bg-blue-light text-blue",
  payment: "bg-green-50 text-success",
  followup: "bg-amber-50 text-warning",
  dispute: "bg-red-50 text-error",
  note: "bg-bg text-ink-soft",
  call: "bg-teal-light text-teal",
};

export function ActivityTimeline({ events, emptyMessage }: { events: TimelineEvent[]; emptyMessage?: string }) {
  if (events.length === 0) {
    return <p className="text-sm text-ink-soft">{emptyMessage ?? "No activity yet."}</p>;
  }

  return (
    <div className="space-y-0">
      {events.map((e, idx) => {
        const Icon = ICONS[e.type];
        return (
          <div key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
            {idx < events.length - 1 && (
              <span className="absolute left-4 top-9 h-[calc(100%-2rem)] w-px bg-border" aria-hidden />
            )}
            <span className={`z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${TONE_CLASSES[e.type]}`}>
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                <p className="text-sm font-medium text-ink">{e.title}</p>
                <span className="shrink-0 text-xs text-ink-soft">{formatDate(e.date)}</span>
              </div>
              {e.description && <p className="mt-0.5 break-words text-sm text-ink-soft">{e.description}</p>}
              {e.author && <p className="mt-0.5 text-xs text-ink-soft">by {e.author}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
