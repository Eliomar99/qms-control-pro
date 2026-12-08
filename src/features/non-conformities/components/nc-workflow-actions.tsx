"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Ban, CheckCircle2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReasonDialog } from "@/components/ui/reason-dialog";
import { useToast } from "@/components/ui/toast";
import type { NcStatus } from "../labels";
import { transitionNcAction } from "../actions";

const NEXT: Partial<Record<NcStatus, { to: NcStatus; label: string }>> = {
  open: { to: "analysis", label: "Iniciar análise de causa" },
  analysis: { to: "action_plan", label: "Definir plano de ação" },
  action_plan: { to: "verification", label: "Enviar para verificação" },
};

/** Conveniência de interface: a função do banco valida etapa, permissão e segregação. */
export function NcWorkflowActions({ id, status, canUpdate, canClose, isResponsible }: {
  id: string; status: NcStatus; canUpdate: boolean; canClose: boolean; isResponsible: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const finished = status === "closed" || status === "canceled";
  const next = NEXT[status];
  const refresh = () => router.refresh();

  const advance = (to: NcStatus) => startTransition(async () => {
    const res = await transitionNcAction({ id, to });
    toast(res.ok ? "success" : "error", res.ok ? res.message ?? "Atualizado." : res.error);
    if (res.ok) refresh();
  });

  if (finished) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {next && canUpdate && <Button onClick={() => advance(next.to)} loading={pending}>{next.label} <ArrowRight className="size-4" /></Button>}
      {status === "verification" && canClose && !isResponsible && (
        <>
          <ReasonDialog triggerSize="md" triggerVariant="primary" trigger={<><CheckCircle2 className="size-4" /> Encerrar: ação eficaz</>}
            title="Encerrar RNC" description="Registre a evidência de que a ação corretiva eliminou a causa."
            label="Evidência da verificação de eficácia" confirmLabel="Encerrar RNC"
            onConfirm={(notes) => transitionNcAction({ id, to: "closed", notes })} onDone={refresh} />
          <ReasonDialog triggerSize="md" trigger={<><RotateCcw className="size-4" /> Ação ineficaz</>}
            title="Ação ineficaz" description="A RNC volta para o plano de ação, e o responsável é notificado."
            label="Por que a ação não foi eficaz?" confirmLabel="Devolver ao plano de ação" confirmVariant="danger"
            onConfirm={(notes) => transitionNcAction({ id, to: "action_plan", notes })} onDone={refresh} />
        </>
      )}
      {canClose && (
        <ReasonDialog triggerSize="md" triggerVariant="ghost" trigger={<><Ban className="size-4" /> Cancelar RNC</>}
          title="Cancelar RNC" description="Use para registros duplicados ou indevidos. A RNC permanece no histórico."
          label="Motivo do cancelamento" confirmLabel="Cancelar RNC" confirmVariant="danger"
          onConfirm={(notes) => transitionNcAction({ id, to: "canceled", notes })} onDone={refresh} />
      )}
    </div>
  );
}
