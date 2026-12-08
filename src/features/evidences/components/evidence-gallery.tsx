"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Download, FileText, Paperclip, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { storageFileName } from "@/features/documents/file-types";
import { createClient } from "@/lib/supabase/client";
import { formatBytes, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { deleteEvidenceAction, registerEvidenceAction } from "../actions";
import {
  EVIDENCE_ACCEPT, EVIDENCE_FILE_TYPES, EVIDENCE_HINT, evidenceExtension, isImageMime,
  MAX_EVIDENCE_BYTES, MAX_EVIDENCES_PER_RECORD, type EvidenceKind,
} from "../file-types";

/** Dados serializáveis de uma evidência (gerados no servidor com URL assinada). */
export interface EvidenceView {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  caption: string | null;
  createdAt: string;
  uploadedBy: string | null;
  url: string | null;
  downloadUrl: string | null;
}

function Thumb({ e, size, onOpen }: { e: EvidenceView; size: "sm" | "md"; onOpen: () => void }) {
  const box = size === "sm" ? "size-14" : "size-24";
  return (
    <button type="button" onClick={onOpen} aria-label={`Ver evidência: ${e.caption ?? e.fileName}`}
      className={cn(box, "group relative shrink-0 overflow-hidden rounded-lg border border-line bg-surface focus:outline-none focus:ring-2 focus:ring-brand-600/40")}>
      {isImageMime(e.mimeType) && e.url ? (
        // URL assinada do Storage privado: não passa pelo otimizador de imagens.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={e.url} alt="" loading="lazy" className="size-full object-cover transition-transform group-hover:scale-105" />
      ) : (
        <span className="flex size-full flex-col items-center justify-center gap-1 px-1 text-ink-muted">
          <FileText className={size === "sm" ? "size-5" : "size-7"} />
          {size === "md" && <span className="w-full truncate text-[10px]">{e.fileName}</span>}
        </span>
      )}
    </button>
  );
}

function Viewer({ e, canEdit, onClose }: { e: EvidenceView; canEdit: boolean; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  const remove = () => startTransition(async () => {
    const res = await deleteEvidenceAction(e.id);
    toast(res.ok ? "success" : "error", res.ok ? res.message ?? "Removida." : res.error);
    if (res.ok) { onClose(); router.refresh(); }
  });

  return (
    <Modal open onClose={onClose} size="xl" title={e.caption ?? e.fileName}
      description={`${e.uploadedBy ?? "Usuário removido"} · ${formatDateTime(e.createdAt)} · ${formatBytes(e.sizeBytes)}`}
      footer={confirming ? (
        <>
          <span className="mr-auto text-sm text-ink-muted">Remover esta evidência do registro?</span>
          <Button variant="secondary" onClick={() => setConfirming(false)} disabled={pending}>Voltar</Button>
          <Button variant="danger" onClick={remove} loading={pending}>Remover evidência</Button>
        </>
      ) : (
        <>
          {canEdit && <Button variant="ghost" className="mr-auto" onClick={() => setConfirming(true)}><Trash2 className="size-4" /> Remover</Button>}
          {e.downloadUrl && <a href={e.downloadUrl} className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink hover:bg-surface"><Download className="size-4" /> Baixar</a>}
          <Button onClick={onClose}>Fechar</Button>
        </>
      )}>
      {isImageMime(e.mimeType) && e.url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={e.url} alt={e.caption ?? e.fileName} className="mx-auto max-h-[65vh] w-auto rounded-lg object-contain" />
      ) : e.url ? (
        <iframe src={e.url} title={e.fileName} className="h-[65vh] w-full rounded-lg border border-line" />
      ) : (
        <Alert tone="warning">Não foi possível gerar o link do arquivo. Recarregue a página.</Alert>
      )}
      {e.caption && <p className="mt-3 text-xs text-ink-muted">Arquivo: {e.fileName}</p>}
    </Modal>
  );
}

function UploadDialog({ kind, parentId, orgId, remaining, onClose }: {
  kind: EvidenceKind; parentId: string; orgId: string; remaining: number; onClose: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [caption, setCaption] = useState("");
  const [error, setError] = useState<string>();
  const [progress, setProgress] = useState<string>();
  const [pending, startTransition] = useTransition();

  const pick = (list: FileList | null) => {
    setError(undefined);
    const chosen = Array.from(list ?? []);
    const bad = chosen.find((f) => !evidenceExtension(f.name) || f.size === 0 || f.size > MAX_EVIDENCE_BYTES);
    if (bad) { setFiles([]); return setError(`${bad.name}: ${!evidenceExtension(bad.name) ? "tipo não permitido" : bad.size === 0 ? "arquivo vazio" : "maior que 15 MB"}.`); }
    if (chosen.length > remaining) { setFiles([]); return setError(`Você pode anexar mais ${remaining} arquivo(s) neste registro.`); }
    setFiles(chosen);
  };

  const submit = () => startTransition(async () => {
    if (!files.length) return setError("Selecione ao menos um arquivo.");
    if (caption.length > 300) return setError("A legenda deve ter no máximo 300 caracteres.");
    const storage = createClient().storage.from("evidences");
    const failures: string[] = [];
    for (const [i, file] of files.entries()) {
      setProgress(`Enviando ${i + 1} de ${files.length}…`);
      const ext = evidenceExtension(file.name)!;
      // 1) Upload direto ao Storage; a política exige registro aberto da empresa.
      const path = `${orgId}/${kind}/${parentId}/${crypto.randomUUID()}/${storageFileName(file.name)}`;
      const { error: upError } = await storage.upload(path, file, { contentType: EVIDENCE_FILE_TYPES[ext], upsert: false });
      if (upError) { failures.push(`${file.name}: envio recusado (registro encerrado ou sem permissão).`); continue; }
      // 2) Servidor confere conteúdo e checksum; banco confere pasta, autoria, tipo e cota.
      const res = await registerEvidenceAction({ kind, parentId, storagePath: path, fileName: file.name, caption });
      if (!res.ok) failures.push(`${file.name}: ${res.error}`);
    }
    setProgress(undefined);
    const sent = files.length - failures.length;
    if (sent) { toast("success", sent === 1 ? "Evidência anexada." : `${sent} evidências anexadas.`); router.refresh(); }
    if (failures.length) return setError(failures.join(" "));
    onClose();
  });

  return (
    <Modal open onClose={() => !pending && onClose()} title="Anexar evidências"
      description="Fotos do local ou documentos em PDF. O arquivo original é preservado no histórico."
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={pending}>Cancelar</Button>
        <Button onClick={submit} loading={pending}>{progress ?? "Anexar"}</Button>
      </>}>
      <div className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <FormField label="Arquivos" htmlFor={`ev-files-${parentId}`} hint={EVIDENCE_HINT} required>
          <div className="flex items-center gap-3">
            <input ref={input} id={`ev-files-${parentId}`} type="file" multiple accept={EVIDENCE_ACCEPT} className="sr-only"
              onChange={(e) => pick(e.target.files)} disabled={pending} />
            <Button type="button" variant="secondary" onClick={() => input.current?.click()} disabled={pending}><Paperclip className="size-4" /> Selecionar arquivos</Button>
            <span className="min-w-0 truncate text-sm text-ink-muted">
              {files.length === 0 ? "Nenhum arquivo selecionado" : files.length === 1 ? `${files[0].name} · ${formatBytes(files[0].size)}` : `${files.length} arquivos · ${formatBytes(files.reduce((a, f) => a + f.size, 0))}`}
            </span>
          </div>
        </FormField>
        <FormField label="Legenda (opcional)" htmlFor={`ev-caption-${parentId}`} hint="Ex.: Pilar P12, face norte, após desforma.">
          <Input id={`ev-caption-${parentId}`} value={caption} maxLength={300} onChange={(e) => setCaption(e.target.value)} disabled={pending} />
        </FormField>
      </div>
    </Modal>
  );
}

/**
 * Galeria de evidências de um registro (RNC, item de inspeção ou constatação).
 * Somente conveniência de interface: Storage e banco decidem quem envia e quando.
 */
export function EvidenceGallery({ kind, parentId, orgId, items, canEdit, size = "md", emptyText }: {
  kind: EvidenceKind; parentId: string; orgId: string; items: EvidenceView[]; canEdit: boolean;
  size?: "sm" | "md"; emptyText?: string;
}) {
  const [viewing, setViewing] = useState<EvidenceView | null>(null);
  const [uploading, setUploading] = useState(false);
  const remaining = MAX_EVIDENCES_PER_RECORD - items.length;

  if (!items.length && !canEdit) return emptyText ? <p className="text-sm text-ink-muted">{emptyText}</p> : null;

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Evidências" role="group">
      {items.map((e) => <Thumb key={e.id} e={e} size={size} onOpen={() => setViewing(e)} />)}
      {canEdit && remaining > 0 && (
        size === "sm" ? (
          <Button size="sm" variant="ghost" onClick={() => setUploading(true)}><Camera className="size-4" /> {items.length ? "Mais" : "Anexar evidência"}</Button>
        ) : (
          <button type="button" onClick={() => setUploading(true)}
            className="flex size-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line-strong text-xs font-medium text-ink-muted hover:border-brand-600 hover:text-brand-700">
            <Camera className="size-5" /> Anexar evidência
          </button>
        )
      )}
      {viewing && <Viewer e={viewing} canEdit={canEdit} onClose={() => setViewing(null)} />}
      {uploading && <UploadDialog kind={kind} parentId={parentId} orgId={orgId} remaining={remaining} onClose={() => setUploading(false)} />}
    </div>
  );
}
