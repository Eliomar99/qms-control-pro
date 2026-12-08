"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, CheckCircle2, Download, Send, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import type { RevisionStatus } from "../labels";
import { cancelRevisionAction, downloadRevisionAction, reviewRevisionAction, submitRevisionAction } from "../actions";
import { ReasonDialog } from "@/components/ui/reason-dialog";

export interface RevisionActionsProps {
  revisionId: string;
  status: RevisionStatus;
  hasFile: boolean;
  isAuthor: boolean;
  canUpdate: boolean;
  canApprove: boolean;
  documentObsolete: boolean;
}

/**
 * Botões exibidos conforme permissão e estado. É apenas conveniência de interface:
 * as Server Actions e as funções do banco validam tudo novamente.
 */
export function RevisionActions(p: RevisionActionsProps) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const open = p.status === "draft" || p.status === "in_review";
  const refresh = () => router.refresh();

  const download = () => startTransition(async () => {
    const res = await downloadRevisionAction(p.revisionId);
    if (!res.ok) return toast("error", res.error);
    window.location.assign(res.data.url);
  });

  const submit = () => startTransition(async () => {
    const res = await submitRevisionAction(p.revisionId);
    toast(res.ok ? "success" : "error", res.ok ? res.message ?? "Enviada." : res.error);
    if (res.ok) refresh();
  });

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {p.hasFile && (
        <Button size="sm" variant="ghost" onClick={download} disabled={pending} aria-label="Baixar arquivo"><Download className="size-4" /> Baixar</Button>
      )}
      {!p.documentObsolete && p.status === "draft" && p.canUpdate && p.hasFile && (
        <Button size="sm" onClick={submit} loading={pending}><Send className="size-4" /> Enviar para análise</Button>
      )}
      {!p.documentObsolete && p.status === "in_review" && p.canApprove && !p.isAuthor && (
        <>
          <ReasonDialog trigger={<><CheckCircle2 className="size-4" /> Aprovar</>} triggerVariant="primary" title="Aprovar revisão"
            description="A revisão passará a ser a vigente; a anterior aprovada ficará como substituída."
            label="Parecer (opcional)" optional confirmLabel="Aprovar revisão"
            onConfirm={(notes) => reviewRevisionAction({ revisionId: p.revisionId, approve: true, notes: notes || undefined })} onDone={refresh} />
          <ReasonDialog trigger={<><XCircle className="size-4" /> Reprovar</>} title="Reprovar revisão"
            description="O autor será notificado com o seu parecer."
            label="Motivo da reprovação" confirmLabel="Reprovar revisão" confirmVariant="danger"
            onConfirm={(notes) => reviewRevisionAction({ revisionId: p.revisionId, approve: false, notes })} onDone={refresh} />
        </>
      )}
      {!p.documentObsolete && open && ((p.isAuthor && p.canUpdate) || p.canApprove) && (
        <ReasonDialog trigger={<><Ban className="size-4" /> Cancelar</>} triggerVariant="ghost" title="Cancelar revisão"
          description="A revisão deixa de tramitar, mas permanece registrada no histórico."
          label="Motivo do cancelamento" confirmLabel="Cancelar revisão" confirmVariant="danger"
          onConfirm={(reason) => cancelRevisionAction(p.revisionId, reason)} onDone={refresh} />
      )}
    </div>
  );
}
