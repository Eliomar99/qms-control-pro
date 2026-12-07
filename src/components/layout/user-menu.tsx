"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LogOut, UserCog, Building2 } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { signOutAction } from "@/features/auth/actions";

export function UserMenu({ name, email, roleLabel }: { name: string; email: string; roleLabel: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Menu do usuário" className="flex items-center gap-2 rounded-lg p-1 hover:bg-brand-50">
        <Avatar name={name} email={email} />
        <span className="hidden text-left leading-tight md:block">
          <span className="block max-w-[10rem] truncate text-sm font-medium">{name || email}</span>
          <span className="block text-[11px] text-ink-muted">{roleLabel}</span>
        </span>
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-60 overflow-hidden rounded-xl border border-line bg-white py-1 shadow-xl animate-fade-in">
          <div className="border-b border-line px-3 py-2.5">
            <p className="truncate text-sm font-medium">{name || "Sem nome"}</p>
            <p className="truncate text-xs text-ink-muted">{email}</p>
          </div>
          <Link href="/account" onClick={() => setOpen(false)} className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-brand-50"><UserCog className="size-4 text-ink-muted" /> Minha conta</Link>
          <Link href="/select-organization" onClick={() => setOpen(false)} className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-brand-50"><Building2 className="size-4 text-ink-muted" /> Trocar empresa</Link>
          <form action={signOutAction} className="border-t border-line">
            <button className="flex w-full items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50"><LogOut className="size-4" /> Sair</button>
          </form>
        </div>
      )}
    </div>
  );
}
