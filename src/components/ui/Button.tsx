import Link from "next/link";
import { cn } from "@/lib/utils";
import type { ComponentPropsWithoutRef } from "react";

// disabled:opacity-70 (not the more typical 50%) — against the dashboard's
// dark-mode surfaces, 50%-opacity near-white text loses almost all contrast
// against a dark background (the same percentage reads fine as muted gray
// text on a light background, but crushes much harder on a dark one). 70%
// still reads clearly as "disabled" in light mode while staying legible in
// dark mode.
const base =
  "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue focus-visible:ring-offset-2 disabled:opacity-70 disabled:pointer-events-none disabled:cursor-not-allowed whitespace-nowrap";

const variants = {
  primary: "bg-blue text-white hover:bg-[#1d4ed8] shadow-sm shadow-blue/20",
  navy: "bg-navy text-white hover:bg-navy-dark",
  teal: "bg-teal text-white hover:bg-[#0c8574]",
  outline: "border border-border bg-surface text-ink hover:border-navy/30 hover:bg-bg",
  ghost: "text-ink hover:bg-bg",
  link: "text-blue hover:text-[#1d4ed8] underline-offset-4 hover:underline p-0",
};

const sizes = {
  sm: "text-sm px-3.5 py-1.5",
  md: "text-sm px-5 py-2.5",
  lg: "text-base px-6 py-3.5",
};

type Variant = keyof typeof variants;
type Size = keyof typeof sizes;

export function Button({
  className,
  variant = "primary",
  size = "md",
  href,
  ...props
}: {
  variant?: Variant;
  size?: Size;
  href?: string;
} & ComponentPropsWithoutRef<"button">) {
  const classes = cn(base, variants[variant], variant !== "link" && sizes[size], className);
  if (href) {
    return (
      <Link href={href} className={classes}>
        {props.children as React.ReactNode}
      </Link>
    );
  }
  return <button className={classes} {...props} />;
}
