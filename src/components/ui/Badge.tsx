import { cn } from "@/lib/utils";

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

export type InvoiceEffectiveStatus =
  | "UNPAID"
  | "PARTIALLY_PAID"
  | "PAID"
  | "OVERDUE"
  | "DISPUTED"
  | "CANCELLED";

const statusTone: Record<InvoiceEffectiveStatus, keyof typeof toneMap> = {
  PAID: "success",
  OVERDUE: "error",
  UNPAID: "warning",
  PARTIALLY_PAID: "blue",
  DISPUTED: "teal",
  CANCELLED: "neutral",
};

export const statusLabel: Record<InvoiceEffectiveStatus, string> = {
  PAID: "Paid",
  OVERDUE: "Overdue",
  UNPAID: "Unpaid",
  PARTIALLY_PAID: "Partially Paid",
  DISPUTED: "Disputed",
  CANCELLED: "Cancelled",
};

export function InvoiceStatusBadge({ status }: { status: InvoiceEffectiveStatus }) {
  return <Badge tone={statusTone[status]}>{statusLabel[status]}</Badge>;
}
