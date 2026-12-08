"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/errors";

/** Diálogo que exige um texto (motivo/parecer) antes de executar a ação. */
export function ReasonDialog({ trigger, triggerVariant = "secondary", triggerSize = "sm", title, description, label, confirmLabel, confirmVariant = "primary", optional = false, onConfirm, onDone }: {
  trigger: ReactNode;
  triggerVariant?: ButtonProps["variant"];
  triggerSize?: ButtonProps["size"];
  title: string;
  description?: string;
  label: string;
  confirmLabel: string;
  confirmVariant?: ButtonProps["variant"];
  optional?: boolean;
  onConfirm: (text: string) => Promise<ActionResult>;
  onDone?: () => void;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const id = `reason-${title.replace(/\W+/g, "-").toLowerCase()}`;

  const close = () => { setOpen(false); setText(""); setError(undefined); };
  const confirm = () => {
    if (!optional && text.trim().length < 3) return setError("Informe ao menos 3 caracteres.");
    setError(undefined);
    startTransition(async () => {
      const res = await onConfirm(text.trim());
      if (!res.ok) return setError(res.error);
      toast("success", res.message ?? "Concluído.");
      close();
      onDone?.();
    });
  };

  return (
    <>
      <Button size={triggerSize} variant={triggerVariant} onClick={() => setOpen(true)}>{trigger}</Button>
      <Modal open={open} onClose={close} title={title} description={description}
        footer={<><Button variant="secondary" onClick={close}>Cancelar</Button><Button variant={confirmVariant} loading={pending} onClick={confirm}>{confirmLabel}</Button></>}
      >
        <div className="space-y-3">
          <FormField label={label} htmlFor={id} error={error} required={!optional}>
            <Textarea id={id} rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} invalid={!!error} />
          </FormField>
        </div>
      </Modal>
    </>
  );
}
