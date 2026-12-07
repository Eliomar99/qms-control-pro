"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-line bg-white px-6 py-16 text-center">
      <AlertTriangle className="mb-3 size-10 text-accent" />
      <h2 className="text-lg font-semibold">Não foi possível carregar esta página</h2>
      <p className="mt-1 max-w-md text-sm text-ink-muted">Ocorreu um erro inesperado. Tente novamente; se o problema persistir, contate o suporte.</p>
      <Button className="mt-5" onClick={reset}>Tentar novamente</Button>
    </div>
  );
}
