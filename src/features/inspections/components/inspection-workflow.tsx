"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, CheckCircle2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReasonDialog } from "@/components/ui/reason-dialog";
import { useToast } from "@/components/ui/toast";
import type { InspectionStatus } from "../labels";
import { cancelInspectionAction, completeInspectionAction, startInspectionAction } from "../actions";

export function InspectionWorkflow({ id, status, pendingItems, totalItems }: { id: string; status: InspectionStatus; pendingItems: number; totalItems: number }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const refresh = () => router.refresh();

  if (status === "completed" || status === "canceled") return null;
  return (
    <div className="flex flex-wrap gap-2">
      {status === "scheduled" && (
        <Button loading={pending} disabled={totalItems === 0} title={totalItems === 0 ? "Adicione itens ao checklist" : undefined}
          onClick={() => startTransition(async () => {
            const res = await startInspectionAction(id);
            toast(res.ok ? "success" : "error", res.ok ? res.message ?? "Iniciada." : res.error);
            if (res.ok) refresh();
          })}><Play className="size-4" /> Iniciar inspeção</Button>
      )}
      {status === "in_progress" && (
        pendingItems > 0
          ? <Button disabled title="Avalie todos os itens"><CheckCircle2 className="size-4" /> Concluir ({pendingItems} pendente{pendingItems > 1 ? "s" : ""})</Button>
          : <ReasonDialog triggerSize="md" triggerVariant="primary" trigger={<><CheckCircle2 className="size-4" /> Concluir inspeção</>}
              title="Concluir inspeção" description="Itens não conformes gerarão RNCs automaticamente, atribuídas ao responsável pela obra. A inspeção ficará somente leitura."
              label="Conclusão (opcional)" optional confirmLabel="Concluir inspeção"
              onConfirm={(text) => completeInspectionAction(id, text)} onDone={refresh} />
      )}
      <ReasonDialog triggerSize="md" triggerVariant="ghost" trigger={<><Ban className="size-4" /> Cancelar</>}
        title="Cancelar inspeção" description="A inspeção permanece registrada, mas não poderá mais ser executada."
        label="Motivo do cancelamento" confirmLabel="Cancelar inspeção" confirmVariant="danger"
        onConfirm={(text) => cancelInspectionAction(id, text)} onDone={refresh} />
    </div>
  );
}
