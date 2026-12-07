import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

const styles = {
  error: { cls: "border-red-200 bg-red-50 text-red-800", Icon: AlertCircle },
  success: { cls: "border-brand-100 bg-brand-50 text-brand-800", Icon: CheckCircle2 },
  warning: { cls: "border-orange-200 bg-orange-50 text-orange-900", Icon: TriangleAlert },
  info: { cls: "border-line bg-white text-ink", Icon: Info },
};

export function Alert({ tone = "info", title, children, className }: { tone?: keyof typeof styles; title?: string; children?: ReactNode; className?: string }) {
  const { cls, Icon } = styles[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("flex gap-3 rounded-lg border p-3 text-sm", cls, className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="space-y-0.5">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className="text-[13px] leading-relaxed opacity-90">{children}</div>}
      </div>
    </div>
  );
}
