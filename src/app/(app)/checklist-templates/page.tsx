import type { Metadata } from "next";
import Link from "next/link";
import { ListChecks } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { TemplateFormDialog } from "@/features/checklist-templates/components/template-form-dialog";
import { ImportSuggestedButton } from "@/features/checklist-templates/components/template-buttons";
import { INSPECTION_TYPE_LABELS, type InspectionType } from "@/features/inspections/labels";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/format";
import { can, requirePagePermission } from "@/server/auth/session";
import { listTemplates } from "@/server/repositories/checklist-templates";

export const metadata: Metadata = { title: "Modelos de checklist" };

export default async function ChecklistTemplatesPage() {
  const ctx = await requirePagePermission("inspections.read");
  const supabase = await createClient();
  const templates = await listTemplates(supabase, ctx.organization.id);
  const canManage = can(ctx, "checklists.manage");

  return (
    <div className="space-y-6">
      <PageHeader title="Modelos de checklist" description="Checklists padronizados da empresa, aplicados às inspeções com um clique."
        actions={canManage ? <div className="flex flex-wrap gap-2"><ImportSuggestedButton /><TemplateFormDialog /></div> : undefined} />
      <Card>
        {templates.length === 0 ? (
          <EmptyState icon={ListChecks} title="Nenhum modelo cadastrado"
            description={canManage ? "Crie seus próprios modelos ou importe os checklists sugeridos para editá-los." : "Os gestores da qualidade ainda não cadastraram modelos."}
            action={canManage ? <ImportSuggestedButton variant="primary" /> : undefined} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-surface/70 text-left text-xs uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Modelo</th>
                  <th className="px-4 py-2.5 font-medium">Tipo de inspeção</th>
                  <th className="px-4 py-2.5 font-medium">Itens</th>
                  <th className="px-4 py-2.5 font-medium">Atualizado em</th>
                  <th className="px-4 py-2.5 font-medium">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {templates.map((t) => (
                  <tr key={t.id} className="hover:bg-surface/50">
                    <td className="px-4 py-3">
                      <Link href={`/checklist-templates/${t.id}`} className="font-medium text-ink hover:text-brand-700 hover:underline">{t.name}</Link>
                      {t.description && <p className="line-clamp-1 text-xs text-ink-subtle">{t.description}</p>}
                    </td>
                    <td className="px-4 py-3 text-ink-muted">{t.inspection_type ? INSPECTION_TYPE_LABELS[t.inspection_type as InspectionType] ?? t.inspection_type : "Qualquer tipo"}</td>
                    <td className="px-4 py-3 tabular-nums text-ink-muted">{t.itemCount}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-ink-muted">{formatDateTime(t.updated_at)}</td>
                    <td className="px-4 py-3"><Badge tone={t.is_active ? "brand" : "neutral"}>{t.is_active ? "Ativo" : "Inativo"}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
