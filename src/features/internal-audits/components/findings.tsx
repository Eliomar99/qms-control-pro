"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FileSearch, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Alert } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";
import { EvidenceGallery, type EvidenceView } from "@/features/evidences/components/evidence-gallery";
import type { AuditFinding } from "@/server/repositories/internal-audits";
import { FINDING_TYPES, FINDING_TYPE_LABELS, FINDING_TYPE_TONES, type AuditStatus } from "../labels";
import { findingSchema, type FindingInput, type FindingValues } from "../schemas";
import { addFindingAction, deleteFindingAction } from "../actions";

function AddFindingDialog({ auditId }: { auditId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const initial: FindingInput = { finding_type: "minor_nc", clause: "", description: "", evidence: "" };
  const { register, handleSubmit, reset, formState: { errors } } = useForm<FindingInput, unknown, FindingValues>({ resolver: zodResolver(findingSchema), defaultValues: initial });
  const close = () => { setOpen(false); setError(undefined); reset(initial); };
  const onSubmit = handleSubmit((values) => startTransition(async () => {
    const res = await addFindingAction(auditId, values);
    if (!res.ok) return setError(res.error);
    toast("success", res.message ?? "Registrada.");
    close();
    router.refresh();
  }));
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}><Plus className="size-4" /> Registrar constatação</Button>
      <Modal open={open} onClose={close} size="lg" title="Registrar constatação" description="Não conformidades viram RNCs automaticamente na conclusão da auditoria."
        footer={<><Button variant="secondary" onClick={close}>Cancelar</Button><Button type="submit" form="finding-form" loading={pending}>Registrar</Button></>}>
        <form id="finding-form" onSubmit={onSubmit} className="space-y-4" noValidate>
          {error && <Alert tone="error">{error}</Alert>}
          <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
            <FormField label="Tipo" htmlFor="fd-type" error={errors.finding_type?.message} required>
              <Select id="fd-type" {...register("finding_type")}>{FINDING_TYPES.map((t) => <option key={t} value={t}>{FINDING_TYPE_LABELS[t]}</option>)}</Select>
            </FormField>
            <FormField label="Cláusula" htmlFor="fd-clause" error={errors.clause?.message}><Input id="fd-clause" placeholder="8.5.1" {...register("clause")} /></FormField>
          </div>
          <FormField label="Descrição" htmlFor="fd-description" error={errors.description?.message} required><Textarea id="fd-description" rows={3} invalid={!!errors.description} {...register("description")} /></FormField>
          <FormField label="Evidência objetiva" htmlFor="fd-evidence" error={errors.evidence?.message}><Textarea id="fd-evidence" rows={2} {...register("evidence")} /></FormField>
        </form>
      </Modal>
    </>
  );
}

export function Findings({ auditId, orgId, status, findings, evidences, canManage }: {
  auditId: string; orgId: string; status: AuditStatus; findings: AuditFinding[];
  evidences: Record<string, EvidenceView[]>; canManage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const editable = status === "in_progress" && canManage;

  return (
    <div>
      {editable && <div className="flex justify-end border-b border-line px-5 py-3"><AddFindingDialog auditId={auditId} /></div>}
      {findings.length === 0 ? (
        <EmptyState icon={FileSearch} title="Nenhuma constatação registrada"
          description={status === "planned" ? "Inicie a auditoria para registrar as constatações." : editable ? "Registre não conformidades, observações e oportunidades de melhoria." : "A auditoria não registrou constatações."} />
      ) : (
        <ol className="divide-y divide-line" aria-label="Constatações">
          {findings.map((f) => (
            <li key={f.id} className="flex flex-col gap-2 px-5 py-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={FINDING_TYPE_TONES[f.finding_type]}>{FINDING_TYPE_LABELS[f.finding_type]}</Badge>
                  {f.clause && <span className="font-mono text-xs text-ink-muted">Cláusula {f.clause}</span>}
                  {f.nc && <Link href={`/non-conformities/${f.nc.id}`} className="text-xs font-medium text-red-700 hover:underline">{f.nc.code} gerada</Link>}
                </div>
                <p className="whitespace-pre-line text-sm text-ink">{f.description}</p>
                {f.evidence && <p className="whitespace-pre-line text-xs text-ink-muted">Evidência: {f.evidence}</p>}
                {(editable || (evidences[f.id]?.length ?? 0) > 0) && (
                  <div className="pt-1">
                    <EvidenceGallery kind="audit-finding" parentId={f.id} orgId={orgId} items={evidences[f.id] ?? []} canEdit={editable} size="sm" />
                  </div>
                )}
              </div>
              {editable && (
                <Button size="sm" variant="ghost" aria-label="Remover constatação" disabled={pending}
                  onClick={() => startTransition(async () => {
                    const res = await deleteFindingAction(f.id);
                    if (!res.ok) toast("error", res.error); else router.refresh();
                  })}><Trash2 className="size-4" /></Button>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
