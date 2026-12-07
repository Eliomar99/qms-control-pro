"use client";

import { useState, useTransition } from "react";
import { Building2, ChevronRight, Loader2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ROLE_LABELS, SEGMENT_LABELS, type OrgRole } from "@/lib/roles";
import { selectOrganizationAction } from "../actions";

interface Item {
  id: string;
  name: string;
  segment: keyof typeof SEGMENT_LABELS;
  role: OrgRole;
  suspended: boolean;
}

export function OrganizationPicker({ items, activeId }: { items: Item[]; activeId?: string }) {
  const [pendingId, setPendingId] = useState<string>();
  const [error, setError] = useState<string>();
  const [, startTransition] = useTransition();

  const choose = (id: string) => {
    setPendingId(id);
    setError(undefined);
    startTransition(async () => {
      const res = await selectOrganizationAction(id);
      if (res && !res.ok) {
        setError(res.error);
        setPendingId(undefined);
      }
    });
  };

  return (
    <div className="space-y-3">
      {error && <Alert tone="error">{error}</Alert>}
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
        {items.map((o) => (
          <li key={o.id}>
            <button
              type="button"
              disabled={o.suspended || !!pendingId}
              onClick={() => choose(o.id)}
              className="flex w-full items-center gap-4 px-4 py-3.5 text-left transition-colors hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span className="flex size-10 items-center justify-center rounded-lg bg-brand-800 text-lime"><Building2 className="size-5" /></span>
              <span className="flex-1">
                <span className="block text-sm font-medium text-ink">{o.name}</span>
                <span className="mt-0.5 block text-xs text-ink-muted">{SEGMENT_LABELS[o.segment]} · {ROLE_LABELS[o.role]}</span>
              </span>
              {o.suspended ? <Badge tone="danger">Acesso suspenso</Badge> : o.id === activeId ? <Badge tone="lime">Atual</Badge> : null}
              {pendingId === o.id ? <Loader2 className="size-4 animate-spin text-ink-subtle" /> : <ChevronRight className="size-4 text-ink-subtle" />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
