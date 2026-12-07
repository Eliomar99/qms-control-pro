"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Building2, Check, ChevronsUpDown, Loader2, Plus } from "lucide-react";
import { selectOrganizationAction } from "@/features/organizations/actions";
import { useToast } from "@/components/ui/toast";

export function OrgSwitcher({ current, orgs }: { current: { id: string; name: string }; orgs: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex max-w-[14rem] items-center gap-2 rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm hover:bg-brand-50">
        <span className="flex size-6 items-center justify-center rounded bg-brand-800 text-lime"><Building2 className="size-3.5" /></span>
        <span className="truncate font-medium">{current.name}</span>
        {pending ? <Loader2 className="size-4 animate-spin text-ink-subtle" /> : <ChevronsUpDown className="size-4 text-ink-subtle" />}
      </button>
      {open && (
        <div className="absolute left-0 top-11 z-50 w-64 overflow-hidden rounded-xl border border-line bg-white py-1 shadow-xl animate-fade-in">
          <p className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">Suas empresas</p>
          {orgs.map((o) => (
            <button
              key={o.id}
              disabled={pending}
              onClick={() => {
                setOpen(false);
                if (o.id === current.id) return;
                startTransition(async () => {
                  const res = await selectOrganizationAction(o.id);
                  if (res && !res.ok) toast("error", res.error);
                });
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-brand-50"
            >
              <span className="flex-1 truncate">{o.name}</span>
              {o.id === current.id && <Check className="size-4 text-brand-600" />}
            </button>
          ))}
          <div className="mt-1 border-t border-line pt-1">
            <Link href="/onboarding" className="flex items-center gap-2 px-3 py-2 text-sm text-brand-600 hover:bg-brand-50"><Plus className="size-4" /> Nova empresa</Link>
          </div>
        </div>
      )}
    </div>
  );
}
