"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, CheckCircle2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReasonDialog } from "@/components/ui/reason-dialog";
import { useToast } from "@/components/ui/toast";
import type { AuditStatus } from "../labels";
import { cancelAuditAction, completeAuditAction, startAuditAction } from "../actions";

export function AuditWorkflow({ id, status, ncFindings }: { id: string; status: AuditStatus; ncFindings: number }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const refresh = () => router.refresh();
  if (status === "completed" || status === "canceled") return null;
  return (
    <div className="flex flex-wrap gap-2">
      {status === "planned" && (
        <Button loading={pending} onClick={() => startTransition(async () => {
          const res = await startAuditAction(id);
          toast(res.ok ? "success" : "error", res.ok ? res.message ?? "Iniciada." : res.error);
          if (res.ok) refresh();
        })}><Play className="size-4" /> Iniciar auditoria</Button>
      )}
      {status === "in_progress" && (
        <ReasonDialog triggerSize="md" triggerVariant="primary" trigger={<><CheckCircle2 className="size-4" /> Concluir auditoria</>}
          title="Concluir auditoria"
          description={ncFindings ? `${ncFindings} não conformidade(s) gerarão RNCs automaticamente. A auditoria ficará somente leitura.` : "A auditoria ficará somente leitura."}
          label="Resumo e conclusão da auditoria" confirmLabel="Concluir auditoria"
          onConfirm={(text) => completeAuditAction(id, text)} onDone={refresh} />
      )}
      <ReasonDialog triggerSize="md" triggerVariant="ghost" trigger={<><Ban className="size-4" /> Cancelar</>}
        title="Cancelar auditoria" description="A auditoria permanece registrada, mas não poderá mais ser executada."
        label="Motivo do cancelamento" confirmLabel="Cancelar auditoria" confirmVariant="danger"
        onConfirm={(text) => cancelAuditAction(id, text)} onDone={refresh} />
    </div>
  );
}
