"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Modal } from "@/components/ui/modal";
import { Alert } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";
import { NC_MANUAL_ORIGINS, NC_ORIGIN_LABELS, NC_SEVERITIES, NC_SEVERITY_LABELS } from "../labels";
import { ncCreateSchema, ncUpdateSchema, type NcCreateInput, type NcCreateValues, type NcUpdateInput, type NcUpdateValues } from "../schemas";
import { createNcAction, updateNcAction } from "../actions";

export interface Option { id: string; label: string }

const blank = (v: string | null | undefined) => v ?? "";

/** Registro de nova RNC. */
export function NcCreateDialog({ projects, members, today, defaultProjectId }: { projects: Option[]; members: Option[]; today: string; defaultProjectId?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const initial: NcCreateInput = {
    title: "", description: "", origin: "internal", severity: "minor", project_id: defaultProjectId ?? "",
    due_date: "", responsible_id: "", immediate_action: "", detected_at: today,
  };
  const { register, handleSubmit, reset, setError: setFieldError, formState: { errors } } = useForm<NcCreateInput, unknown, NcCreateValues>({
    resolver: zodResolver(ncCreateSchema), defaultValues: initial,
  });
  const close = () => { setOpen(false); setError(undefined); reset(initial); };

  const onSubmit = handleSubmit((values) => startTransition(async () => {
    setError(undefined);
    const res = await createNcAction(values);
    if (!res.ok) {
      setError(res.error);
      for (const [k, v] of Object.entries(res.fieldErrors ?? {})) if (v?.[0]) setFieldError(k as keyof NcCreateInput, { message: v[0] });
      return;
    }
    toast("success", res.message ?? "RNC registrada.");
    setOpen(false);
    router.push(`/non-conformities/${res.data.id}`);
  }));

  const f = (name: keyof NcCreateInput) => ({ id: `nc-${name}`, invalid: !!errors[name], ...register(name) });

  return (
    <>
      <Button onClick={() => setOpen(true)}><TriangleAlert className="size-4" /> Registrar RNC</Button>
      <Modal open={open} onClose={close} size="lg" title="Registrar não conformidade" description="O código é gerado automaticamente e o tratamento segue o fluxo da RNC."
        footer={<><Button variant="secondary" onClick={close}>Cancelar</Button><Button type="submit" form="nc-create-form" loading={pending}>Registrar RNC</Button></>}>
        <form id="nc-create-form" onSubmit={onSubmit} className="space-y-4" noValidate>
          {error && <Alert tone="error">{error}</Alert>}
          <FormField label="Título" htmlFor="nc-title" error={errors.title?.message} required><Input {...f("title")} /></FormField>
          <FormField label="Descrição" htmlFor="nc-description" error={errors.description?.message} required hint="O que foi constatado, onde e qual requisito não foi atendido.">
            <Textarea rows={3} {...f("description")} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Origem" htmlFor="nc-origin" error={errors.origin?.message} required>
              <Select {...f("origin")}>{NC_MANUAL_ORIGINS.map((o) => <option key={o} value={o}>{NC_ORIGIN_LABELS[o]}</option>)}</Select>
            </FormField>
            <FormField label="Gravidade" htmlFor="nc-severity" error={errors.severity?.message} required>
              <Select {...f("severity")}>{NC_SEVERITIES.map((s) => <option key={s} value={s}>{NC_SEVERITY_LABELS[s]}</option>)}</Select>
            </FormField>
            <FormField label="Detectada em" htmlFor="nc-detected_at" error={errors.detected_at?.message} required><Input type="date" {...f("detected_at")} /></FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Obra" htmlFor="nc-project_id" error={errors.project_id?.message}>
              <Select {...f("project_id")}><option value="">Sem obra vinculada</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</Select>
            </FormField>
            <FormField label="Responsável" htmlFor="nc-responsible_id" error={errors.responsible_id?.message}>
              <Select {...f("responsible_id")}><option value="">A definir</option>{members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</Select>
            </FormField>
            <FormField label="Prazo" htmlFor="nc-due_date" error={errors.due_date?.message}><Input type="date" {...f("due_date")} /></FormField>
          </div>
          <FormField label="Ação imediata (disposição)" htmlFor="nc-immediate_action" error={errors.immediate_action?.message}><Textarea rows={2} {...f("immediate_action")} /></FormField>
        </form>
      </Modal>
    </>
  );
}

/** Edição e tratamento (causa raiz e ação corretiva). */
export function NcEditDialog({ nc, projects, members }: {
  nc: { id: string } & { [K in keyof NcUpdateInput]: string | null | undefined };
  projects: Option[];
  members: Option[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const initial = {
    title: blank(nc.title), description: blank(nc.description), severity: (nc.severity ?? "minor") as NcUpdateInput["severity"],
    project_id: blank(nc.project_id), due_date: blank(nc.due_date), responsible_id: blank(nc.responsible_id),
    immediate_action: blank(nc.immediate_action), root_cause: blank(nc.root_cause), corrective_action: blank(nc.corrective_action),
  } satisfies NcUpdateInput;
  const { register, handleSubmit, reset, formState: { errors } } = useForm<NcUpdateInput, unknown, NcUpdateValues>({
    resolver: zodResolver(ncUpdateSchema), defaultValues: initial,
  });
  const close = () => { setOpen(false); setError(undefined); reset(initial); };

  const onSubmit = handleSubmit((values) => startTransition(async () => {
    setError(undefined);
    const res = await updateNcAction(nc.id, values);
    if (!res.ok) return setError(res.error);
    toast("success", res.message ?? "Salvo.");
    setOpen(false);
    router.refresh();
  }));

  const f = (name: keyof NcUpdateInput) => ({ id: `nce-${name}`, invalid: !!errors[name], ...register(name) });

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}><Pencil className="size-4" /> Editar tratamento</Button>
      <Modal open={open} onClose={close} size="lg" title="Tratamento da RNC" description="Registre a análise de causa e a ação corretiva para avançar no fluxo."
        footer={<><Button variant="secondary" onClick={close}>Cancelar</Button><Button type="submit" form="nc-edit-form" loading={pending}>Salvar</Button></>}>
        <form id="nc-edit-form" onSubmit={onSubmit} className="space-y-4" noValidate>
          {error && <Alert tone="error">{error}</Alert>}
          <FormField label="Título" htmlFor="nce-title" error={errors.title?.message} required><Input {...f("title")} /></FormField>
          <FormField label="Descrição" htmlFor="nce-description" error={errors.description?.message} required><Textarea rows={3} {...f("description")} /></FormField>
          <div className="grid gap-4 sm:grid-cols-4">
            <FormField label="Gravidade" htmlFor="nce-severity" required>
              <Select {...f("severity")}>{NC_SEVERITIES.map((s) => <option key={s} value={s}>{NC_SEVERITY_LABELS[s]}</option>)}</Select>
            </FormField>
            <FormField label="Obra" htmlFor="nce-project_id">
              <Select {...f("project_id")}><option value="">Sem obra vinculada</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</Select>
            </FormField>
            <FormField label="Responsável" htmlFor="nce-responsible_id">
              <Select {...f("responsible_id")}><option value="">A definir</option>{members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</Select>
            </FormField>
            <FormField label="Prazo" htmlFor="nce-due_date" error={errors.due_date?.message}><Input type="date" {...f("due_date")} /></FormField>
          </div>
          <FormField label="Ação imediata (disposição)" htmlFor="nce-immediate_action"><Textarea rows={2} {...f("immediate_action")} /></FormField>
          <FormField label="Análise de causa raiz" htmlFor="nce-root_cause" error={errors.root_cause?.message} hint="Ex.: 5 porquês ou diagrama de Ishikawa."><Textarea rows={3} {...f("root_cause")} /></FormField>
          <FormField label="Ação corretiva" htmlFor="nce-corrective_action" error={errors.corrective_action?.message} hint="O que será feito para eliminar a causa e evitar a reincidência."><Textarea rows={3} {...f("corrective_action")} /></FormField>
        </form>
      </Modal>
    </>
  );
}
