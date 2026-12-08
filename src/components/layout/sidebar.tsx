"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { NAV_SECTIONS } from "./nav-items";
import type { Permission } from "@/lib/roles";

export function Sidebar({ permissions, open, onClose, planLabel }: { permissions: Permission[]; open: boolean; onClose: () => void; planLabel: string }) {
  const pathname = usePathname();
  const perms = new Set(permissions);

  return (
    <>
      <div aria-hidden onClick={onClose} className={cn("fixed inset-0 z-30 bg-brand-900/40 lg:hidden", open ? "block" : "hidden")} />
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-brand-800 text-white transition-transform lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
        aria-label="Navegação principal"
      >
        <div className="flex h-16 items-center justify-between px-5">
          <Logo inverted />
          <button onClick={onClose} className="rounded p-1 text-white/70 hover:text-white lg:hidden" aria-label="Fechar menu"><X className="size-5" /></button>
        </div>
        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
          {NAV_SECTIONS.map((section) => {
            const items = section.items.filter((i) => !i.permission || perms.has(i.permission));
            if (!items.length) return null;
            return (
              <div key={section.title}>
                <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-white/40">{section.title}</p>
                <ul className="space-y-0.5">
                  {items.map(({ href, label, icon: Icon }) => {
                    const active = pathname === href || pathname.startsWith(`${href}/`);
                    return (
                      <li key={href}>
                        <Link
                          href={href}
                          onClick={onClose}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                            active ? "bg-white/10 font-medium text-white" : "text-white/70 hover:bg-white/5 hover:text-white",
                          )}
                        >
                          <Icon className={cn("size-4", active && "text-lime")} aria-hidden />
                          {label}
                          {active && <span className="ml-auto h-4 w-1 rounded-full bg-lime" aria-hidden />}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>
        <div className="m-3 rounded-lg bg-white/5 p-3 text-xs text-white/70">
          <p className="font-medium text-white">{planLabel}</p>
          <p className="mt-0.5">Etapa 03 · RNC, Inspeções e Auditorias</p>
        </div>
      </aside>
    </>
  );
}
