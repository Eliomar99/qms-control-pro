"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Alert } from "@/components/ui/alert";
import { deleteProjectAction } from "../actions";

export function DeleteProjectButton({ projectId, projectName, documentCount }: { projectId: string; projectName: string; documentCount: number }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const blocked = documentCount > 0;

  return (
    <>
      <Button variant="ghost" onClick={() => setOpen(true)} className="text-red-700 hover:bg-red-50 hover:text-red-800"><Trash2 className="size-4" /> Excluir</Button>
      <Modal open={open} onClose={() => { setOpen(false); setError(undefined); }} title="Excluir obra"
        footer={<>
          <Button variant="secondary" onClick={() => setOpen(false)}>{blocked ? "Fechar" : "Cancelar"}</Button>
          {!blocked && (
            <Button variant="danger" loading={pending} onClick={() => startTransition(async () => {
              const res = await deleteProjectAction(projectId);
              if (res && !res.ok) setError(res.error);
            })}>Excluir definitivamente</Button>
          )}
        </>}
      >
        <div className="space-y-3 text-sm">
          {error && <Alert tone="error">{error}</Alert>}
          {blocked ? (
            <Alert tone="warning" title="Exclusão bloqueada">
              A obra possui {documentCount} documento(s) vinculado(s). Para preservar o histórico da qualidade, altere a situação para Concluída ou Cancelada.
            </Alert>
          ) : (
            <p>A obra <strong>{projectName}</strong> será excluída. A operação fica registrada na trilha de auditoria e não pode ser desfeita.</p>
          )}
        </div>
      </Modal>
    </>
  );
}
