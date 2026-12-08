"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarCheck, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Modal } from "@/components/ui/modal";
import { Alert } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";
import { AUDIT_TYPES, AUDIT_TYPE_LABELS } from "../labels";
import { auditSchema, type AuditInput, type AuditValues } from "../schemas";
import { createAuditAction, updateAuditAction } from "../actions";

interface Option { id: string; label: string }

export function AuditFormDialog({ projects, members, today, audit }: { projects: Option[]; members: Option[]; today: string; audit?: { id: string } & AuditInput }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const editing = !!audit;
  const initial: AuditInput = {
    title: audit?.title ?? "", audit_type: audit?.audit_type ?? "internal", standard: audit?.standard ?? "ISO 9001:2015",
    scope: audit?.scope ?? "", project_id: audit?.project_id ?? "", lead_auditor_id: audit?.lead_auditor_id ?? "",
    planned_date: audit?.planned_date ?? today,
  };
  const { register, handleSubmit, reset, setError: setFieldError, formState: { errors } } = useForm<AuditInput, unknown, AuditValues>({
    resolver: zodResolver(auditSchema), defaultValues: initial,
  });
  const close = () => { setOpen(false); setError(undefined); reset(initial); };

  const onSubmit = handleSubmit((values) => startTransition(async () => {
    setError(undefined);
    const res = editing ? await updateAuditAction(audit.id, values) : await createAuditAction(values);
    if (!res.ok) {
      setError(res.error);
      for (const [k, v] of Object.entries(res.fieldErrors ?? {})) if (v?.[0]) setFieldError(k as keyof AuditInput, { message: v[0] });
      return;
    }
    toast("success", res.message ?? "Salvo.");
    setOpen(false);
    if (!editing && res.data && typeof res.data === "object" && "id" in res.data) router.push(`/internal-audits/${res.data.id}`);
    else router.refresh();
  }));

  const f = (name: keyof AuditInput) => ({ id: `aud-${name}`, invalid: !!errors[name], ...register(name) });

  return (
    <>
      {editing
        ? <Button variant="secondary" onClick={() => setOpen(true)}><Pencil className="size-4" /> Editar</Button>
        : <Button onClick={() => setOpen(true)}><CalendarCheck className="size-4" /> Planejar auditoria</Button>}
      <Modal open={open} onClose={close} size="lg" title={editing ? "Editar auditoria" : "Planejar auditoria interna"}
        footer={<><Button variant="secondary" onClick={close}>Cancelar</Button><Button type="submit" form="audit-form" loading={pending}>{editing ? "Salvar" : "Planejar"}</Button></>}>
        <form id="audit-form" onSubmit={onSubmit} className="space-y-4" noValidate>
          {error && <Alert tone="error">{error}</Alert>}
          <FormField label="Título" htmlFor="aud-title" error={errors.title?.message} required><Input {...f("title")} placeholder="Auditoria interna do SGQ — 1º semestre" /></FormField>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Tipo" htmlFor="aud-audit_type" error={errors.audit_type?.message} required>
              <Select {...f("audit_type")}>{AUDIT_TYPES.map((t) => <option key={t} value={t}>{AUDIT_TYPE_LABELS[t]}</option>)}</Select>
            </FormField>
            <FormField label="Norma de referência" htmlFor="aud-standard" error={errors.standard?.message}><Input {...f("standard")} /></FormField>
            <FormField label="Data planejada" htmlFor="aud-planned_date" error={errors.planned_date?.message} required><Input type="date" {...f("planned_date")} /></FormField>
          </div>
          <FormField label="Escopo" htmlFor="aud-scope" error={errors.scope?.message} required hint="Processos, áreas e requisitos que serão auditados."><Textarea rows={3} {...f("scope")} /></FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Auditor líder" htmlFor="aud-lead_auditor_id" error={errors.lead_auditor_id?.message}>
              <Select {...f("lead_auditor_id")}><option value="">A definir</option>{members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</Select>
            </FormField>
            <FormField label="Obra auditada" htmlFor="aud-project_id" error={errors.project_id?.message} hint="Opcional: deixe em branco para auditorias corporativas.">
              <Select {...f("project_id")}><option value="">Corporativa (sem obra)</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</Select>
            </FormField>
          </div>
        </form>
      </Modal>
    </>
  );
}
