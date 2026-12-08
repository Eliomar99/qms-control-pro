import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TemplateFormDialog } from "@/features/checklist-templates/components/template-form-dialog";
import { TemplateItems } from "@/features/checklist-templates/components/template-items";
import { DeleteTemplateButton } from "@/features/checklist-templates/components/template-buttons";
import { INSPECTION_TYPE_LABELS, type InspectionType } from "@/features/inspections/labels";
import { createClient } from "@/lib/supabase/server";
import { can, requirePagePermission } from "@/server/auth/session";
import { getTemplate } from "@/server/repositories/checklist-templates";

export const metadata: Metadata = { title: "Modelo de checklist" };

export default async function ChecklistTemplatePage({ params }: PageProps<"/checklist-templates/[id]">) {
  const ctx = await requirePagePermission("inspections.read");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const tpl = await getTemplate(supabase, ctx.organization.id, id);
  if (!tpl) notFound();
  const canManage = can(ctx, "checklists.manage");
  const type = tpl.inspection_type as InspectionType | null;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/checklist-templates" className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"><ArrowLeft className="size-3.5" /> Modelos de checklist</Link>
        <div className="mt-2 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{tpl.name}</h1>
              <Badge tone={tpl.is_active ? "brand" : "neutral"}>{tpl.is_active ? "Ativo" : "Inativo"}</Badge>
            </div>
            <p className="mt-1 text-xs text-ink-subtle">{type ? INSPECTION_TYPE_LABELS[type] ?? type : "Qualquer tipo de inspeção"} · {tpl.items.length} item(ns)</p>
            {tpl.description && <p className="mt-2 max-w-2xl text-sm text-ink-muted">{tpl.description}</p>}
          </div>
          {canManage && (
            <div className="flex flex-wrap gap-2">
              <TemplateFormDialog template={{ id: tpl.id, name: tpl.name, inspection_type: type ?? "", description: tpl.description, is_active: tpl.is_active }} />
              <DeleteTemplateButton id={tpl.id} name={tpl.name} />
            </div>
          )}
        </div>
      </div>
      <Card>
        <CardHeader title="Itens do checklist" description="Ao aplicar o modelo, estes itens são copiados para a inspeção, na ordem abaixo." />
        <TemplateItems templateId={tpl.id} items={tpl.items} canManage={canManage} />
      </Card>
    </div>
  );
}
