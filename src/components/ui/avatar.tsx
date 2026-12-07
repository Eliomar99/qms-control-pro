import { cn, initials } from "@/lib/utils";

export function Avatar({ name, email, className }: { name?: string | null; email?: string | null; className?: string }) {
  return (
    <span aria-hidden className={cn("inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-800", className)}>
      {initials(name, email)}
    </span>
  );
}
