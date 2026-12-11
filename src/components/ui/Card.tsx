import { cn } from "@/lib/utils";
import type { ComponentPropsWithoutRef } from "react";

export function Card({ className, children, ...rest }: ComponentPropsWithoutRef<"div">) {
  return (
    <div className={cn("rounded-2xl border border-border bg-surface shadow-sm shadow-navy/[0.03]", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({ className, children, ...rest }: ComponentPropsWithoutRef<"div">) {
  return (
    <div className={cn("border-b border-border px-5 py-4", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardBody({ className, children, ...rest }: ComponentPropsWithoutRef<"div">) {
  return (
    <div className={cn("px-5 py-4", className)} {...rest}>
      {children}
    </div>
  );
}
