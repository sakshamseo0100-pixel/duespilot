import type { ComponentType } from "react";
import { Card } from "@/components/ui/Card";

export type StatTone = "navy" | "error" | "warning" | "success";

const toneClasses: Record<StatTone, string> = {
  navy: "bg-blue-light text-blue",
  error: "bg-red-50 text-error",
  warning: "bg-amber-50 text-warning",
  success: "bg-green-50 text-success",
};

export function StatCard({
  icon: Icon,
  label,
  value,
  tone,
  sub,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
  tone: StatTone;
  sub?: string;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">{label}</p>
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${toneClasses[tone]}`}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-2 text-2xl font-bold text-ink">{value}</p>
      {sub && <p className="mt-1 text-xs text-ink-soft">{sub}</p>}
    </Card>
  );
}
