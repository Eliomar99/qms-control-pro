import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format";

interface KpiCardProps {
  label: string;
  icon: LucideIcon;
  value: number | null;
  suffix?: string;
  hint?: string;
  /** Indicador de um módulo que ainda não foi implantado: nunca exibe número. */
  unavailable?: string;
  highlight?: boolean;
}

export function KpiCard({ label, icon: Icon, value, suffix, hint, unavailable, highlight }: KpiCardProps) {
  return (
    <Card className={cn("relative overflow-hidden p-5", highlight && "border-brand-800 bg-brand-800 text-white")}>
      <div className="flex items-start justify-between gap-3">
        <p className={cn("text-xs font-medium uppercase tracking-wide", highlight ? "text-white/70" : "text-ink-muted")}>{label}</p>
        <span className={cn("flex size-8 items-center justify-center rounded-lg", highlight ? "bg-white/10 text-lime" : "bg-brand-50 text-brand-600")}>
          <Icon className="size-4" aria-hidden />
        </span>
      </div>
      {unavailable ? (
        <>
          <p className={cn("mt-3 text-2xl font-semibold", highlight ? "text-white/40" : "text-ink-subtle")} aria-label="Sem dados">—</p>
          <p className={cn("mt-1 text-xs", highlight ? "text-white/60" : "text-ink-subtle")}>{unavailable}</p>
        </>
      ) : value === null ? (
        <>
          <p className={cn("mt-3 text-2xl font-semibold", highlight ? "text-white/40" : "text-ink-subtle")}>—</p>
          <p className={cn("mt-1 text-xs", highlight ? "text-white/60" : "text-ink-subtle")}>{hint ?? "Sem registros"}</p>
        </>
      ) : (
        <>
          <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight">
            {formatNumber(value)}
            {suffix && <span className={cn("ml-0.5 text-lg font-medium", highlight ? "text-lime" : "text-ink-muted")}>{suffix}</span>}
          </p>
          {hint && <p className={cn("mt-1 text-xs", highlight ? "text-white/70" : "text-ink-muted")}>{hint}</p>}
        </>
      )}
    </Card>
  );
}
