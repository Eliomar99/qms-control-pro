import { Skeleton } from "@/components/ui/skeleton";
import { Logo } from "./logo";

export function AppShellSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando">
      <aside className="fixed inset-y-0 left-0 hidden w-64 bg-brand-800 lg:block">
        <div className="flex h-16 items-center px-5"><Logo inverted /></div>
        <div className="space-y-2 px-4 py-4">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-8 animate-pulse rounded-lg bg-white/5" />)}</div>
      </aside>
      <div className="lg:pl-64">
        <div className="flex h-16 items-center gap-3 border-b border-line bg-white px-6"><Skeleton className="h-8 w-40" /><Skeleton className="mx-auto h-9 w-full max-w-md" /><Skeleton className="size-8 rounded-full" /></div>
        <div className="mx-auto max-w-7xl space-y-6 px-6 py-8">
          <Skeleton className="h-8 w-64" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div>
        </div>
      </div>
    </div>
  );
}
