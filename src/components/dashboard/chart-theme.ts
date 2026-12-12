"use client";

import { useTheme } from "@/components/dashboard/ThemeProvider";

// Recharts takes literal colours as SVG attributes, so CSS variables don't
// reach it. This hook hands charts the right palette for the current
// appearance; series colours (blue/amber/red/teal) read fine on both and are
// left as-is in the chart markup.
export function useChartTheme() {
  const { theme } = useTheme();
  const dark = theme === "dark";
  return {
    grid: dark ? "#2a3a55" : "#e3e8f0",
    axis: dark ? "#99a7c0" : "#52627a",
    ink: dark ? "#e7edf6" : "#10243a",
    tooltip: {
      contentStyle: {
        background: dark ? "#182536" : "#ffffff",
        border: `1px solid ${dark ? "#35496a" : "#e3e8f0"}`,
        borderRadius: 8,
        color: dark ? "#e7edf6" : "#182230",
        fontSize: 12,
      },
      labelStyle: { color: dark ? "#99a7c0" : "#52627a", fontWeight: 600 },
      itemStyle: { color: dark ? "#e7edf6" : "#182230" },
      cursor: { fill: dark ? "rgba(255,255,255,0.06)" : "rgba(16,36,58,0.06)" },
    },
    legend: { fontSize: 12, color: dark ? "#c5cfdf" : "#52627a" },
  };
}
