import { cn } from "@/lib/utils";

export function Logo({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="8" fill={inverted ? "#D5F36A" : "#153D32"} />
        <path d="M9 16.5l4.5 4.5L23 11.5" fill="none" stroke={inverted ? "#153D32" : "#D5F36A"} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="leading-none">
        <p className={cn("text-[15px] font-bold tracking-tight", inverted ? "text-white" : "text-brand-800")}>QMS CONTROL</p>
        <p className={cn("mt-0.5 text-[10px] font-semibold tracking-[0.2em]", inverted ? "text-lime" : "text-accent-700")}>PRO</p>
      </div>
    </div>
  );
}
