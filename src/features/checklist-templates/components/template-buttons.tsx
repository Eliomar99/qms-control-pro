"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { deleteTemplateAction, importSuggestedTemplatesAction } from "../actions";

export function ImportSuggestedButton({ variant = "secondary" }: { variant?: "primary" | "secondary" }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  return (
    <Button variant={variant} loading={pending} onClick={() => startTransition(async () => {
      const res = await importSuggestedTemplatesAction();
      toast(res.ok ? "success" : "error", res.ok ? res.message ?? "Importados." : res.error);
      if (res.ok) router.refresh();
    })}><Sparkles className="size-4" /> Importar modelos sugeridos</Button>
  );
}

export function DeleteTemplateButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <>
      <Button variant="ghost" onClick={() => setOpen(true)}><Trash2 className="size-4" /> Excluir</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Excluir modelo"
        description={`“${name}” deixará de estar disponível. Inspeções que já usaram o modelo mantêm seus itens.`}
        footer={<>
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>Cancelar</Button>
          <Button variant="danger" loading={pending} onClick={() => startTransition(async () => {
            const res = await deleteTemplateAction(id);
            toast(res.ok ? "success" : "error", res.ok ? res.message ?? "Excluído." : res.error);
            if (res.ok) router.push("/checklist-templates");
          })}>Excluir modelo</Button>
        </>}>
        <p className="text-sm text-ink-muted">Para apenas ocultar o modelo, edite-o e desmarque “Modelo ativo”.</p>
      </Modal>
    </>
  );
}
