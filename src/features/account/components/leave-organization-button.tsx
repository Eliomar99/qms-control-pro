"use client";

import { useState, useTransition } from "react";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { leaveOrganizationAction } from "@/features/members/actions";

export function LeaveOrganizationButton({ orgId, orgName }: { orgId: string; orgName: string }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  return (
    <>
      <Button variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" onClick={() => setOpen(true)}><LogOut className="size-4" /> Sair</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Sair de ${orgName}?`} description="Você perderá o acesso imediatamente e precisará de um novo convite para voltar."
        footer={<>
          <Button variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button variant="danger" loading={pending} onClick={() => startTransition(async () => {
            const res = await leaveOrganizationAction(orgId);
            if (res && !res.ok) { toast("error", res.error); setOpen(false); }
          })}>Sair da empresa</Button>
        </>}
      >
        <p className="text-sm text-ink-muted">Proprietários só podem sair após transferir a propriedade para outro usuário.</p>
      </Modal>
    </>
  );
}
