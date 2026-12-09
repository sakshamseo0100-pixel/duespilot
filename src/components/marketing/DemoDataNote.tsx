export function DemoDataNote({ className }: { className?: string }) {
  return (
    <p className={`text-[11px] font-medium uppercase tracking-wide text-ink-soft/70 ${className ?? ""}`}>
      Illustrative demo data — for product preview only
    </p>
  );
}
