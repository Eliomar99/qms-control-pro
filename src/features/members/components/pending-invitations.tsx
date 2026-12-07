"use client";

import { useTransition, useState } from "react";
import { MailX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { ROLE_LABELS, type OrgRole } from "@/lib/roles";
import { formatDate } from "@/lib/format";
import { revokeInvitationAction } from "../actions";

export function PendingInvitations({ invitations }: { invitations: { id: string; email: string; role: OrgRole; expires_at: string }[] }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string>();
  const [, startTransition] = useTransition();
  return (
    <ul className="divide-y divide-line">
      {invitations.map((i) => {
        const expired = new Date(i.expires_at) <= new Date();
        return (
          <li key={i.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
            <span className="min-w-0 flex-1 truncate font-medium">{i.email}</span>
            <Badge tone="brand">{ROLE_LABELS[i.role]}</Badge>
            {expired ? <Badge tone="danger">Expirado</Badge> : <span className="text-xs text-ink-muted">até {formatDate(i.expires_at)}</span>}
            <Button variant="ghost" size="sm" loading={busy === i.id} onClick={() => {
              setBusy(i.id);
              startTransition(async () => {
                const res = await revokeInvitationAction(i.id);
                setBusy(undefined);
                if (res.ok) toast("success", res.message ?? "Convite revogado.");
                else toast("error", res.error);
              });
            }}><MailX className="size-4" /> Revogar</Button>
          </li>
        );
      })}
    </ul>
  );
}
