"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FilePlus2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Modal } from "@/components/ui/modal";
import { Alert } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";
import { DOCUMENT_TYPES, DOCUMENT_TYPE_LABELS } from "../labels";
import { documentSchema, type DocumentInput, type DocumentValues } from "../schemas";
import { createDocumentAction, updateDocumentAction } from "../actions";

export interface ProjectOption { id: string; code: string; name: string }

export function DocumentFormDialog({ projects, document, defaultProjectId, label }: {
  projects: ProjectOption[];
  document?: { id: string } & DocumentInput;
  defaultProjectId?: string;
  label?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const editing = !!document;
  const initial: DocumentInput = {
    code: document?.code ?? "",
    title: document?.title ?? "",
    description: document?.description ?? "",
    document_type: document?.document_type ?? "procedure",
    project_id: document?.project_id ?? defaultProjectId ?? "",
  };
  const { register, handleSubmit, reset, setError: setFieldError, formState: { errors } } = useForm<DocumentInput, unknown, DocumentValues>({
    resolver: zodResolver(documentSchema),
    defaultValues: initial,
  });

  const close = () => { setOpen(false); setError(undefined); reset(initial); };

  const onSubmit = handleSubmit((values) => {
    setError(undefined);
    startTransition(async () => {
      const res = editing ? await updateDocumentAction(document.id, values) : await createDocumentAction(values);
      if (!res.ok) {
        setError(res.error);
        for (const [k, v] of Object.entries(res.fieldErrors ?? {})) if (v?.[0]) setFieldError(k as keyof DocumentInput, { message: v[0] });
        return;
      }
      toast("success", res.message ?? "Salvo.");
      setOpen(false);
      if (!editing && res.data && typeof res.data === "object" && "id" in res.data) router.push(`/documents/${res.data.id}`);
      else router.refresh();
    });
  });

  const field = (name: keyof DocumentInput) => ({ id: `document-${name}`, invalid: !!errors[name], ...register(name) });

  return (
    <>
      {editing ? (
        <Button variant="secondary" onClick={() => setOpen(true)}><Pencil className="size-4" /> Editar dados</Button>
      ) : (
        <Button onClick={() => setOpen(true)}><FilePlus2 className="size-4" /> {label ?? "Novo documento"}</Button>
      )}
      <Modal open={open} onClose={close} size="lg" title={editing ? "Editar documento" : "Novo documento"}
        description={editing ? "Alterações cadastrais não modificam as revisões já registradas." : "Após o cadastro, envie o arquivo da primeira revisão (Rev. 00)."}
        footer={<><Button variant="secondary" onClick={close}>Cancelar</Button><Button type="submit" form="document-form" loading={pending}>{editing ? "Salvar alterações" : "Cadastrar documento"}</Button></>}
      >
        <form id="document-form" onSubmit={onSubmit} className="space-y-4" noValidate>
          {error && <Alert tone="error">{error}</Alert>}
          <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
            <FormField label="Código" htmlFor="document-code" error={errors.code?.message} required><Input {...field("code")} placeholder="PQ-001" className="uppercase" /></FormField>
            <FormField label="Título" htmlFor="document-title" error={errors.title?.message} required><Input {...field("title")} /></FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Tipo" htmlFor="document-document_type" error={errors.document_type?.message} required>
              <Select {...field("document_type")}>{DOCUMENT_TYPES.map((t) => <option key={t} value={t}>{DOCUMENT_TYPE_LABELS[t]}</option>)}</Select>
            </FormField>
            <FormField label="Obra" htmlFor="document-project_id" error={errors.project_id?.message} hint="Deixe em branco para documentos corporativos.">
              <Select {...field("project_id")}>
                <option value="">Documento corporativo (sem obra)</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
              </Select>
            </FormField>
          </div>
          <FormField label="Descrição" htmlFor="document-description" error={errors.description?.message}><Textarea rows={3} {...field("description")} /></FormField>
        </form>
      </Modal>
    </>
  );
}
