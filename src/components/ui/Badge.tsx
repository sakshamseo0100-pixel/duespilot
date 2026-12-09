import { cn } from "@/lib/utils";
import type { InvoiceStatus } from "@/lib/mock-data";

const toneMap: Record<string, string> = {
  neutral: "bg-bg text-ink-soft border-border",
  success: "bg-green-50 text-success border-green-200",
  warning: "bg-amber-50 text-warning border-amber-200",
  error: "bg-red-50 text-error border-red-200",
  blue: "bg-blue-light text-blue border-blue-light",
  teal: "bg-teal-light text-teal border-teal-light",
};

export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: keyof typeof toneMap;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium",
        toneMap[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

const statusTone: Record<InvoiceStatus, keyof typeof toneMap> = {
  Paid: "success",
  Overdue: "error",
  Unpaid: "warning",
  "Partially Paid": "blue",
  Disputed: "teal",
  Cancelled: "neutral",
};

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  return <Badge tone={statusTone[status]}>{status}</Badge>;
}
