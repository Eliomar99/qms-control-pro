"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ListPlus, Pencil } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { INSPECTION_TYPES, INSPECTION_TYPE_LABELS } from "@/features/inspections/labels";
import { templateSchema, type TemplateInput, type TemplateValues } from "../schemas";
import { createTemplateAction, updateTemplateAction } from "../actions";

export function TemplateFormDialog({ template }: { template?: { id: string } & TemplateInput }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const editing = !!template;
  const initial: TemplateInput = {
    name: template?.name ?? "", inspection_type: template?.inspection_type ?? "", description: template?.description ?? "",
    is_active: template?.is_active ?? true,
  };
  const { register, handleSubmit, reset, setError: setFieldError, formState: { errors } } = useForm<TemplateInput, unknown, TemplateValues>({
    resolver: zodResolver(templateSchema), defaultValues: initial,
  });
  const close = () => { setOpen(false); setError(undefined); reset(initial); };

  const onSubmit = handleSubmit((values) => startTransition(async () => {
    setError(undefined);
    const res = editing ? await updateTemplateAction(template.id, values) : await createTemplateAction(values);
    if (!res.ok) {
      setError(res.error);
      for (const [k, v] of Object.entries(res.fieldErrors ?? {})) if (v?.[0]) setFieldError(k as keyof TemplateInput, { message: v[0] });
      return;
    }
    toast("success", res.message ?? "Salvo.");
    setOpen(false);
    if (!editing && res.data && typeof res.data === "object" && "id" in res.data) router.push(`/checklist-templates/${res.data.id}`);
    else router.refresh();
  }));

  return (
    <>
      {editing
        ? <Button variant="secondary" onClick={() => setOpen(true)}><Pencil className="size-4" /> Editar</Button>
        : <Button onClick={() => setOpen(true)}><ListPlus className="size-4" /> Novo modelo</Button>}
      <Modal open={open} onClose={close} title={editing ? "Editar modelo" : "Novo modelo de checklist"}
        description="Os itens do modelo são copiados para a inspeção quando ele é aplicado."
        footer={<><Button variant="secondary" onClick={close}>Cancelar</Button><Button type="submit" form="template-form" loading={pending}>{editing ? "Salvar" : "Criar modelo"}</Button></>}>
        <form id="template-form" onSubmit={onSubmit} className="space-y-4" noValidate>
          {error && <Alert tone="error">{error}</Alert>}
          <FormField label="Nome" htmlFor="tpl-name" error={errors.name?.message} required>
            <Input id="tpl-name" invalid={!!errors.name} {...register("name")} placeholder="Ex.: Recebimento de blocos cerâmicos" />
          </FormField>
          <FormField label="Tipo de inspeção" htmlFor="tpl-type" error={errors.inspection_type?.message} hint="O modelo é sugerido primeiro para inspeções deste tipo.">
            <Select id="tpl-type" {...register("inspection_type")}>
              <option value="">Qualquer tipo</option>
              {INSPECTION_TYPES.map((t) => <option key={t} value={t}>{INSPECTION_TYPE_LABELS[t]}</option>)}
            </Select>
          </FormField>
          <FormField label="Descrição" htmlFor="tpl-description" error={errors.description?.message}>
            <Textarea id="tpl-description" rows={2} {...register("description")} />
          </FormField>
          {editing && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-brand-700" {...register("is_active")} />
              Modelo ativo (disponível para aplicar em inspeções)
            </label>
          )}
        </form>
      </Modal>
    </>
  );
}
