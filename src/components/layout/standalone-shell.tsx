import type { ReactNode } from "react";
import { Logo } from "./logo";
import { signOutAction } from "@/features/auth/actions";

export function StandaloneShell({ children, width = "max-w-xl", email }: { children: ReactNode; width?: string; email?: string }) {
  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-line bg-white px-5 py-3 sm:px-8">
        <Logo />
        {email && (
          <form action={signOutAction} className="flex items-center gap-3 text-sm text-ink-muted">
            <span className="hidden sm:inline">{email}</span>
            <button className="font-medium text-brand-600 hover:underline">Sair</button>
          </form>
        )}
      </header>
      <main className={`mx-auto px-5 py-10 ${width}`}>{children}</main>
    </div>
  );
}
