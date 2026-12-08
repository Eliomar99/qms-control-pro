"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ClipboardList, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Modal } from "@/components/ui/modal";
import { Alert } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";
import { INSPECTION_TYPES, INSPECTION_TYPE_LABELS } from "../labels";
import { inspectionSchema, type InspectionInput, type InspectionValues } from "../schemas";
import { createInspectionAction, updateInspectionAction } from "../actions";

interface Option { id: string; label: string }

export function InspectionFormDialog({ projects, members, today, inspection, defaultProjectId }: {
  projects: Option[];
  members: Option[];
  today: string;
  inspection?: { id: string } & InspectionInput;
  defaultProjectId?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const editing = !!inspection;
  const initial: InspectionInput = {
    project_id: inspection?.project_id ?? defaultProjectId ?? projects[0]?.id ?? "",
    title: inspection?.title ?? "",
    inspection_type: inspection?.inspection_type ?? "concrete",
    scheduled_date: inspection?.scheduled_date ?? today,
    inspector_id: inspection?.inspector_id ?? "",
    notes: inspection?.notes ?? "",
  };
  const { register, handleSubmit, reset, setError: setFieldError, formState: { errors } } = useForm<InspectionInput, unknown, InspectionValues>({
    resolver: zodResolver(inspectionSchema), defaultValues: initial,
  });
  const close = () => { setOpen(false); setError(undefined); reset(initial); };

  const onSubmit = handleSubmit((values) => startTransition(async () => {
    setError(undefined);
    const res = editing ? await updateInspectionAction(inspection.id, values) : await createInspectionAction(values);
    if (!res.ok) {
      setError(res.error);
      for (const [k, v] of Object.entries(res.fieldErrors ?? {})) if (v?.[0]) setFieldError(k as keyof InspectionInput, { message: v[0] });
      return;
    }
    toast("success", res.message ?? "Salvo.");
    setOpen(false);
    if (!editing && res.data && typeof res.data === "object" && "id" in res.data) router.push(`/inspections/${res.data.id}`);
    else router.refresh();
  }));

  const f = (name: keyof InspectionInput) => ({ id: `ins-${name}`, invalid: !!errors[name], ...register(name) });

  return (
    <>
      {editing
        ? <Button variant="secondary" onClick={() => setOpen(true)}><Pencil className="size-4" /> Editar</Button>
        : <Button onClick={() => setOpen(true)} disabled={!projects.length} title={projects.length ? undefined : "Cadastre uma obra primeiro"}><ClipboardList className="size-4" /> Programar inspeção</Button>}
      <Modal open={open} onClose={close} size="lg" title={editing ? "Editar inspeção" : "Programar inspeção"}
        description={editing ? "A obra não pode ser alterada após a programação." : "Depois de programar, monte o checklist e inicie a execução."}
        footer={<><Button variant="secondary" onClick={close}>Cancelar</Button><Button type="submit" form="inspection-form" loading={pending}>{editing ? "Salvar" : "Programar"}</Button></>}>
        <form id="inspection-form" onSubmit={onSubmit} className="space-y-4" noValidate>
          {error && <Alert tone="error">{error}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Obra" htmlFor="ins-project_id" error={errors.project_id?.message} required>
              <Select {...f("project_id")} disabled={editing}>{projects.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</Select>
            </FormField>
            <FormField label="Tipo" htmlFor="ins-inspection_type" error={errors.inspection_type?.message} required>
              <Select {...f("inspection_type")}>{INSPECTION_TYPES.map((t) => <option key={t} value={t}>{INSPECTION_TYPE_LABELS[t]}</option>)}</Select>
            </FormField>
          </div>
          <FormField label="Título" htmlFor="ins-title" error={errors.title?.message} required hint="Ex.: Concretagem da laje do 3º pavimento"><Input {...f("title")} /></FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Data programada" htmlFor="ins-scheduled_date" error={errors.scheduled_date?.message} required><Input type="date" {...f("scheduled_date")} /></FormField>
            <FormField label="Inspetor" htmlFor="ins-inspector_id" error={errors.inspector_id?.message}>
              <Select {...f("inspector_id")}><option value="">A definir</option>{members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</Select>
            </FormField>
          </div>
          <FormField label="Observações" htmlFor="ins-notes" error={errors.notes?.message}><Textarea rows={2} {...f("notes")} /></FormField>
        </form>
      </Modal>
    </>
  );
}
