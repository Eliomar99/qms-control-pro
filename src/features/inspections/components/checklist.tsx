"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ListChecks, ListPlus, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { applyTemplateAction } from "@/features/checklist-templates/actions";
import { EvidenceGallery, type EvidenceView } from "@/features/evidences/components/evidence-gallery";
import { cn } from "@/lib/utils";
import type { InspectionItem } from "@/server/repositories/inspections";
import { ITEM_RESULTS, ITEM_RESULT_LABELS, ITEM_RESULT_TONES, type InspectionStatus, type ItemResult } from "../labels";
import { addItemAction, addTemplateItemsAction, deleteItemAction, setItemResultAction } from "../actions";

const RESULT_STYLES: Record<Exclude<ItemResult, "pending">, string> = {
  conforming: "border-brand-600 bg-brand-50 text-brand-800",
  nonconforming: "border-red-500 bg-red-50 text-red-800",
  not_applicable: "border-ink-subtle bg-surface text-ink",
};

function ItemRow({ item, status, canManage, index, orgId, evidences }: {
  item: InspectionItem; status: InspectionStatus; canManage: boolean; index: number; orgId: string; evidences: EvidenceView[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [choice, setChoice] = useState<ItemResult>(item.result);
  const [notes, setNotes] = useState(item.notes ?? "");
  const executing = status === "in_progress" && canManage;
  const editable = (status === "scheduled" || status === "in_progress") && canManage;

  const save = (result: ItemResult, text = notes) => {
    if (result === "pending") return;
    setChoice(result);
    if (result === "nonconforming" && text.trim().length < 3) return; // aguarda a descrição
    startTransition(async () => {
      const res = await setItemResultAction({ itemId: item.id, result, notes: text });
      if (!res.ok) { toast("error", res.error); setChoice(item.result); return; }
      router.refresh();
    });
  };

  return (
    <li className="space-y-2 px-5 py-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink"><span className="mr-2 tabular-nums text-ink-subtle">{index + 1}.</span>{item.description}</p>
          {item.criterion && <p className="mt-0.5 text-xs text-ink-muted">Critério: {item.criterion}</p>}
          {!executing && item.notes && <p className="mt-1 text-xs text-ink-muted">Observação: {item.notes}</p>}
          {item.nc && <p className="mt-1 text-xs"><Link href={`/non-conformities/${item.nc.id}`} className="font-medium text-red-700 hover:underline">{item.nc.code} gerada</Link></p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {executing ? (
            <div role="radiogroup" aria-label={`Resultado: ${item.description}`} className="flex gap-1">
              {ITEM_RESULTS.map((r) => (
                <button key={r} type="button" role="radio" aria-checked={choice === r} disabled={pending} onClick={() => save(r)}
                  className={cn("h-8 rounded-md border px-2.5 text-xs font-medium transition-colors disabled:opacity-60",
                    choice === r ? RESULT_STYLES[r] : "border-line bg-white text-ink-muted hover:bg-surface")}>
                  {ITEM_RESULT_LABELS[r]}
                </button>
              ))}
            </div>
          ) : (
            <Badge tone={ITEM_RESULT_TONES[item.result]}>{ITEM_RESULT_LABELS[item.result]}</Badge>
          )}
          {editable && (
            <Button size="sm" variant="ghost" aria-label={`Remover item ${index + 1}`} disabled={pending}
              onClick={() => startTransition(async () => {
                const res = await deleteItemAction(item.id);
                if (!res.ok) toast("error", res.error); else router.refresh();
              })}><Trash2 className="size-4" /></Button>
          )}
        </div>
      </div>
      {(editable || evidences.length > 0) && (
        <EvidenceGallery kind="inspection-item" parentId={item.id} orgId={orgId} items={evidences} canEdit={editable} size="sm" />
      )}
      {executing && (choice === "nonconforming" || item.notes) && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000}
            aria-label={`Observação do item ${index + 1}`}
            placeholder={choice === "nonconforming" ? "Descreva a não conformidade encontrada (obrigatório)" : "Observação"} />
          <Button size="sm" variant="secondary" loading={pending} onClick={() => save(choice, notes)}>Salvar observação</Button>
        </div>
      )}
    </li>
  );
}

export interface TemplateOption { id: string; label: string }

function ApplyTemplate({ inspectionId, templates }: { inspectionId: string; templates: TemplateOption[] }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? "");
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <Select value={templateId} onChange={(e) => setTemplateId(e.target.value)} aria-label="Modelo de checklist" className="sm:w-80">
        {templates.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
      </Select>
      <Button variant="secondary" loading={pending} disabled={!templateId} onClick={() => startTransition(async () => {
        const res = await applyTemplateAction(inspectionId, templateId);
        toast(res.ok ? "success" : "error", res.ok ? res.message ?? "Aplicado." : res.error);
        if (res.ok) router.refresh();
      })}><ListPlus className="size-4" /> Aplicar modelo</Button>
    </div>
  );
}

export function Checklist({ inspectionId, orgId, status, items, evidences, templates, canManage, hasTemplate }: {
  inspectionId: string; orgId: string; status: InspectionStatus; items: InspectionItem[];
  evidences: Record<string, EvidenceView[]>; templates: TemplateOption[]; canManage: boolean; hasTemplate: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [description, setDescription] = useState("");
  const [criterion, setCriterion] = useState("");
  const editable = (status === "scheduled" || status === "in_progress") && canManage;

  const add = () => startTransition(async () => {
    const res = await addItemAction(inspectionId, { description, criterion });
    if (!res.ok) return toast("error", res.fieldErrors?.description?.[0] ?? res.error);
    setDescription(""); setCriterion("");
    router.refresh();
  });

  const evaluated = items.filter((i) => i.result !== "pending").length;

  return (
    <div>
      {items.length > 0 && (
        <p className="border-b border-line px-5 py-2 text-xs text-ink-muted">{evaluated} de {items.length} itens avaliados</p>
      )}
      {items.length === 0 ? (
        <EmptyState icon={ListChecks} title="Checklist vazio"
          description={editable ? "Adicione os itens a verificar ou use o checklist sugerido para o tipo de inspeção." : "Nenhum item registrado."}
          action={editable && templates.length ? <ApplyTemplate inspectionId={inspectionId} templates={templates} /> : editable && hasTemplate ? (
            <Button variant="secondary" loading={pending} onClick={() => startTransition(async () => {
              const res = await addTemplateItemsAction(inspectionId);
              toast(res.ok ? "success" : "error", res.ok ? res.message ?? "Itens adicionados." : res.error);
              if (res.ok) router.refresh();
            })}>Usar checklist sugerido</Button>
          ) : undefined} />
      ) : (
        <ol className="divide-y divide-line" aria-label="Itens do checklist">
          {items.map((item, i) => <ItemRow key={`${item.id}-${item.result}-${item.notes ?? ""}`} item={item} status={status} canManage={canManage} index={i}
              orgId={orgId} evidences={evidences[item.id] ?? []} />)}
        </ol>
      )}
      {editable && items.length > 0 && templates.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-line px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-ink-muted">Acrescentar os itens de um modelo da empresa ao fim do checklist:</p>
          <ApplyTemplate inspectionId={inspectionId} templates={templates} />
        </div>
      )}
      {editable && (
        <form onSubmit={(e) => { e.preventDefault(); add(); }} className="flex flex-col gap-2 border-t border-line bg-surface/50 px-5 py-4 lg:flex-row">
          <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Novo item a verificar" aria-label="Descrição do novo item" maxLength={500} className="lg:flex-1" />
          <Input value={criterion} onChange={(e) => setCriterion(e.target.value)} placeholder="Critério de aceitação (opcional)" aria-label="Critério de aceitação" maxLength={500} className="lg:w-72" />
          <Button type="submit" variant="secondary" loading={pending}><Plus className="size-4" /> Adicionar item</Button>
        </form>
      )}
    </div>
  );
}
