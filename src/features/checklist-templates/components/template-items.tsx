"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ListChecks, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import type { TemplateItem } from "@/server/repositories/checklist-templates";
import { addTemplateItemAction, deleteTemplateItemAction, moveTemplateItemAction } from "../actions";

export function TemplateItems({ templateId, items, canManage }: { templateId: string; items: TemplateItem[]; canManage: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [description, setDescription] = useState("");
  const [criterion, setCriterion] = useState("");

  const run = (fn: () => Promise<{ ok: boolean; error?: string; fieldErrors?: Record<string, string[] | undefined> }>, after?: () => void) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) return toast("error", res.fieldErrors?.description?.[0] ?? res.error ?? "Erro.");
      after?.();
      router.refresh();
    });

  return (
    <div>
      {items.length === 0 ? (
        <EmptyState icon={ListChecks} title="Modelo sem itens"
          description={canManage ? "Adicione os itens a verificar e os critérios de aceitação." : "Nenhum item cadastrado."} />
      ) : (
        <ol className="divide-y divide-line" aria-label="Itens do modelo">
          {items.map((item, i) => (
            <li key={item.id} className="flex items-start justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink"><span className="mr-2 tabular-nums text-ink-subtle">{i + 1}.</span>{item.description}</p>
                {item.criterion && <p className="mt-0.5 text-xs text-ink-muted">Critério: {item.criterion}</p>}
              </div>
              {canManage && (
                <div className="flex shrink-0 gap-1">
                  <Button size="sm" variant="ghost" aria-label={`Mover item ${i + 1} para cima`} disabled={pending || i === 0}
                    onClick={() => run(() => moveTemplateItemAction({ itemId: item.id, direction: "up" }))}><ArrowUp className="size-4" /></Button>
                  <Button size="sm" variant="ghost" aria-label={`Mover item ${i + 1} para baixo`} disabled={pending || i === items.length - 1}
                    onClick={() => run(() => moveTemplateItemAction({ itemId: item.id, direction: "down" }))}><ArrowDown className="size-4" /></Button>
                  <Button size="sm" variant="ghost" aria-label={`Remover item ${i + 1}`} disabled={pending}
                    onClick={() => run(() => deleteTemplateItemAction(item.id))}><Trash2 className="size-4" /></Button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      {canManage && (
        <form onSubmit={(e) => { e.preventDefault(); run(() => addTemplateItemAction(templateId, { description, criterion }), () => { setDescription(""); setCriterion(""); }); }}
          className="flex flex-col gap-2 border-t border-line bg-surface/50 px-5 py-4 lg:flex-row">
          <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Novo item a verificar" aria-label="Descrição do novo item" maxLength={500} className="lg:flex-1" />
          <Input value={criterion} onChange={(e) => setCriterion(e.target.value)} placeholder="Critério de aceitação (opcional)" aria-label="Critério de aceitação" maxLength={500} className="lg:w-72" />
          <Button type="submit" variant="secondary" loading={pending}><Plus className="size-4" /> Adicionar item</Button>
        </form>
      )}
    </div>
  );
}
