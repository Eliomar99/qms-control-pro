import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { NC_FLOW, NC_STATUS_LABELS, type NcStatus } from "../labels";

export function NcStepper({ status }: { status: NcStatus }) {
  if (status === "canceled") return null;
  const current = NC_FLOW.indexOf(status);
  return (
    <ol className="grid grid-cols-5 gap-2" aria-label="Etapas da RNC">
      {NC_FLOW.map((s, i) => {
        const done = i < current || status === "closed";
        const active = i === current && status !== "closed";
        return (
          <li key={s} className="flex flex-col gap-1.5" aria-current={active ? "step" : undefined}>
            <span className={cn("h-1.5 rounded-full", done ? "bg-brand-600" : active ? "bg-accent" : "bg-line")} />
            <span className={cn("flex items-center gap-1 text-[11px] leading-tight", active ? "font-semibold text-ink" : done ? "text-brand-700" : "text-ink-subtle")}>
              {done && <Check className="size-3" aria-hidden />}{NC_STATUS_LABELS[s]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
