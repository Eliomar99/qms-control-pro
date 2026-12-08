"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Modal } from "@/components/ui/modal";
import { Alert } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";
import { UFS } from "@/features/organizations/schemas";
import { PROJECT_STATUSES, PROJECT_STATUS_LABELS } from "../labels";
import { projectSchema, type ProjectInput, type ProjectValues } from "../schemas";
import { createProjectAction, updateProjectAction } from "../actions";

export interface ManagerOption { id: string; label: string }

const EMPTY: ProjectInput = {
  code: "", name: "", description: "", client_name: "", location: "", city: "", state: "",
  status: "planning", start_date: "", end_date: "", manager_id: "",
};

export function ProjectFormDialog({ managers, project }: { managers: ManagerOption[]; project?: { id: string } & ProjectInput }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const editing = !!project;
  const initial = project ? Object.fromEntries(Object.entries({ ...EMPTY, ...project }).map(([k, v]) => [k, v ?? ""])) as ProjectInput : EMPTY;
  const { register, handleSubmit, reset, setError: setFieldError, formState: { errors } } = useForm<ProjectInput, unknown, ProjectValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: initial,
  });

  const close = () => { setOpen(false); setError(undefined); reset(initial); };

  const onSubmit = handleSubmit((values) => {
    setError(undefined);
    startTransition(async () => {
      const res = editing ? await updateProjectAction(project.id, values) : await createProjectAction(values);
      if (!res.ok) {
        setError(res.error);
        for (const [k, v] of Object.entries(res.fieldErrors ?? {})) if (v?.[0]) setFieldError(k as keyof ProjectInput, { message: v[0] });
        return;
      }
      toast("success", res.message ?? "Salvo.");
      setOpen(false);
      if (!editing && res.data && typeof res.data === "object" && "id" in res.data) router.push(`/projects/${res.data.id}`);
      else router.refresh();
    });
  });

  const field = (name: keyof ProjectInput) => ({ id: `project-${name}`, invalid: !!errors[name], ...register(name) });

  return (
    <>
      {editing ? (
        <Button variant="secondary" onClick={() => setOpen(true)}><Pencil className="size-4" /> Editar</Button>
      ) : (
        <Button onClick={() => setOpen(true)}><Plus className="size-4" /> Nova obra</Button>
      )}
      <Modal open={open} onClose={close} size="lg" title={editing ? "Editar obra" : "Nova obra"}
        description="Dados cadastrais do empreendimento."
        footer={<><Button variant="secondary" onClick={close}>Cancelar</Button><Button type="submit" form="project-form" loading={pending}>{editing ? "Salvar alterações" : "Cadastrar obra"}</Button></>}
      >
        <form id="project-form" onSubmit={onSubmit} className="space-y-4" noValidate>
          {error && <Alert tone="error">{error}</Alert>}
          <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
            <FormField label="Código" htmlFor="project-code" error={errors.code?.message} required><Input {...field("code")} placeholder="OB-001" className="uppercase" /></FormField>
            <FormField label="Nome da obra" htmlFor="project-name" error={errors.name?.message} required><Input {...field("name")} /></FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Cliente" htmlFor="project-client_name" error={errors.client_name?.message}><Input {...field("client_name")} /></FormField>
            <FormField label="Situação" htmlFor="project-status" error={errors.status?.message} required>
              <Select {...field("status")}>{PROJECT_STATUSES.map((s) => <option key={s} value={s}>{PROJECT_STATUS_LABELS[s]}</option>)}</Select>
            </FormField>
            <FormField label="Responsável" htmlFor="project-manager_id" error={errors.manager_id?.message} hint="Membro ativo da empresa.">
              <Select {...field("manager_id")}>
                <option value="">Sem responsável definido</option>
                {managers.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </Select>
            </FormField>
            <FormField label="Endereço / local" htmlFor="project-location" error={errors.location?.message}><Input {...field("location")} /></FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_6rem]">
            <FormField label="Município" htmlFor="project-city" error={errors.city?.message}><Input {...field("city")} /></FormField>
            <FormField label="UF" htmlFor="project-state" error={errors.state?.message}>
              <Select {...field("state")}><option value="">—</option>{UFS.map((uf) => <option key={uf} value={uf}>{uf}</option>)}</Select>
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Início" htmlFor="project-start_date" error={errors.start_date?.message}><Input type="date" {...field("start_date")} /></FormField>
            <FormField label="Previsão de término" htmlFor="project-end_date" error={errors.end_date?.message}><Input type="date" {...field("end_date")} /></FormField>
          </div>
          <FormField label="Descrição" htmlFor="project-description" error={errors.description?.message}><Textarea rows={3} {...field("description")} /></FormField>
        </form>
      </Modal>
    </>
  );
}
