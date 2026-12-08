"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FileUp, Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Modal } from "@/components/ui/modal";
import { Alert } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { formatBytes } from "@/lib/format";
import { DOCUMENT_FILE_ACCEPT, DOCUMENT_FILE_HINT, DOCUMENT_FILE_TYPES, fileExtension, MAX_DOCUMENT_FILE_BYTES, storageFileName } from "../file-types";
import { revisionLabel } from "../labels";
import { revisionFormSchema, type RevisionFormInput } from "../schemas";
import { createRevisionAction } from "../actions";

export function NewRevisionDialog({ orgId, documentId, nextNumber }: { orgId: string; documentId: string; nextNumber: number }) {
  const router = useRouter();
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string>();
  const [error, setError] = useState<string>();
  const [step, setStep] = useState<"idle" | "uploading" | "saving">("idle");
  const [, startTransition] = useTransition();
  const { register, handleSubmit, reset, formState: { errors } } = useForm<RevisionFormInput>({
    resolver: zodResolver(revisionFormSchema),
    defaultValues: { changeSummary: nextNumber === 0 ? "Emissão inicial" : "" },
  });

  const close = () => {
    if (step !== "idle") return;
    setOpen(false); setFile(null); setFileError(undefined); setError(undefined); reset();
  };

  const pick = (f: File | undefined) => {
    setFileError(undefined);
    if (!f) return setFile(null);
    if (!fileExtension(f.name)) { setFile(null); return setFileError("Tipo de arquivo não permitido."); }
    if (f.size === 0) { setFile(null); return setFileError("O arquivo está vazio."); }
    if (f.size > MAX_DOCUMENT_FILE_BYTES) { setFile(null); return setFileError("O arquivo deve ter no máximo 50 MB."); }
    setFile(f);
  };

  const onSubmit = handleSubmit(({ changeSummary }) => {
    if (!file) return setFileError("Selecione o arquivo da revisão.");
    const ext = fileExtension(file.name)!;
    setError(undefined);
    startTransition(async () => {
      // 1) Upload direto ao Storage; a política exige pasta de documento existente da empresa.
      setStep("uploading");
      const path = `${orgId}/${documentId}/${crypto.randomUUID()}/${storageFileName(file.name)}`;
      const { error: upError } = await createClient().storage.from("documents").upload(path, file, {
        contentType: DOCUMENT_FILE_TYPES[ext],
        upsert: false,
      });
      if (upError) { setStep("idle"); return setError("Não foi possível enviar o arquivo. Verifique sua permissão e tente novamente."); }
      // 2) O servidor verifica conteúdo e checksum; o banco confirma dono, pasta, tipo e tamanho.
      setStep("saving");
      const res = await createRevisionAction({ documentId, changeSummary, storagePath: path, fileName: file.name });
      setStep("idle");
      if (!res.ok) return setError(res.error);
      toast("success", `${revisionLabel(res.data.revisionNumber)} registrada como rascunho.`);
      setOpen(false); setFile(null); reset({ changeSummary: "" });
      router.refresh();
    });
  });

  const busy = step !== "idle";

  return (
    <>
      <Button onClick={() => setOpen(true)}><FileUp className="size-4" /> Nova revisão</Button>
      <Modal open={open} onClose={close} title={`Nova revisão · ${revisionLabel(nextNumber)}`}
        description="A revisão é criada como rascunho. Envie-a para análise quando estiver pronta."
        footer={<>
          <Button variant="secondary" onClick={close} disabled={busy}>Cancelar</Button>
          <Button type="submit" form="revision-form" loading={busy}>{step === "uploading" ? "Enviando arquivo…" : step === "saving" ? "Verificando…" : "Registrar revisão"}</Button>
        </>}
      >
        <form id="revision-form" onSubmit={onSubmit} className="space-y-4" noValidate>
          {error && <Alert tone="error">{error}</Alert>}
          <FormField label="Arquivo" htmlFor="revision-file" error={fileError} hint={DOCUMENT_FILE_HINT} required>
            <div className="flex items-center gap-3">
              <input ref={fileInput} id="revision-file" type="file" accept={DOCUMENT_FILE_ACCEPT} className="sr-only"
                onChange={(e) => pick(e.target.files?.[0])} disabled={busy} />
              <Button type="button" variant="secondary" onClick={() => fileInput.current?.click()} disabled={busy}><Paperclip className="size-4" /> Selecionar arquivo</Button>
              <span className="min-w-0 truncate text-sm text-ink-muted">{file ? `${file.name} · ${formatBytes(file.size)}` : "Nenhum arquivo selecionado"}</span>
            </div>
          </FormField>
          <FormField label="Descrição da alteração" htmlFor="revision-summary" error={errors.changeSummary?.message} required>
            <Textarea id="revision-summary" rows={3} invalid={!!errors.changeSummary} disabled={busy} {...register("changeSummary")} />
          </FormField>
        </form>
      </Modal>
    </>
  );
}
