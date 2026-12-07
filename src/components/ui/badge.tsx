import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const tones = {
  neutral: "bg-surface text-ink-muted border-line",
  brand: "bg-brand-50 text-brand-700 border-brand-100",
  lime: "bg-lime/40 text-brand-800 border-lime",
  accent: "bg-orange-50 text-accent-700 border-orange-200",
  danger: "bg-red-50 text-red-700 border-red-200",
} as const;

export function Badge({ tone = "neutral", children, className }: { tone?: keyof typeof tones; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium", tones[tone], className)}>
      {children}
    </span>
  );
}
