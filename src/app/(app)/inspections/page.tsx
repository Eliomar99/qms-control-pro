import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { z } from "zod";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { ListFilters } from "@/components/ui/list-filters";
import { InspectionFormDialog } from "@/features/inspections/components/inspection-form-dialog";
import {
  INSPECTION_RESULT_LABELS, INSPECTION_RESULT_TONES, INSPECTION_STATUSES, INSPECTION_STATUS_LABELS, INSPECTION_STATUS_TONES,
  INSPECTION_TYPES, INSPECTION_TYPE_LABELS, type InspectionType,
} from "@/features/inspections/labels";
import { createClient } from "@/lib/supabase/server";
import { formatDateOnly, todayIso } from "@/lib/format";
import { can, requirePagePermission } from "@/server/auth/session";
import { INSPECTIONS_PAGE_SIZE, listInspections } from "@/server/repositories/inspections";
import { memberOptions, projectOptions } from "@/server/options";

export const metadata: Metadata = { title: "Inspeções" };

const filtersSchema = z.object({
  q: z.string().trim().max(80).optional().catch(undefined),
  status: z.enum(INSPECTION_STATUSES).optional().catch(undefined),
  type: z.enum(INSPECTION_TYPES).optional().catch(undefined),
  project: z.uuid().optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});

export default async function InspectionsPage({ searchParams }: PageProps<"/inspections">) {
  const ctx = await requirePagePermission("inspections.read");
  const f = filtersSchema.parse(await searchParams);
  const supabase = await createClient();
  const canManage = can(ctx, "inspections.manage");
  const [{ items, total }, projects, members] = await Promise.all([
    listInspections(supabase, ctx.organization.id, { ...f, q: f.q || undefined }),
    can(ctx, "projects.read") ? projectOptions(supabase, ctx.organization.id) : Promise.resolve([]),
    canManage ? memberOptions(supabase, ctx.organization.id) : Promise.resolve([]),
  ]);
  const filtered = !!(f.q || f.status || f.type || f.project);
  const href = (p: number) => {
    const params = new URLSearchParams();
    for (const k of ["q", "status", "type", "project"] as const) if (f[k]) params.set(k, f[k]!);
    params.set("page", String(p));
    return `/inspections?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Inspeções" description="Inspeções de serviços e materiais com checklist e geração automática de RNC."
        actions={canManage ? <InspectionFormDialog projects={projects} members={members} today={todayIso(ctx.organization.timezone)} /> : undefined} />
      <Card>
        <ListFilters basePath="/inspections" fields={[
          { name: "q", type: "search", label: "Buscar inspeções", placeholder: "Buscar por código ou título" },
          { name: "status", type: "select", label: "Status", allLabel: "Todos os status", options: INSPECTION_STATUSES.map((s) => ({ value: s, label: INSPECTION_STATUS_LABELS[s] })) },
          { name: "type", type: "select", label: "Tipo", allLabel: "Todos os tipos", options: INSPECTION_TYPES.map((t) => ({ value: t, label: INSPECTION_TYPE_LABELS[t] })) },
          { name: "project", type: "select", label: "Obra", allLabel: "Todas as obras", options: projects.map((p) => ({ value: p.id, label: p.label })) },
        ]} />
        {items.length === 0 ? (
          <EmptyState icon={ClipboardCheck} title={filtered ? "Nenhuma inspeção encontrada" : "Nenhuma inspeção programada"}
            description={filtered ? "Ajuste os filtros para ver outros resultados." : projects.length || !canManage ? "Programe inspeções para verificar serviços e materiais nas obras." : "Cadastre uma obra antes de programar inspeções."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-surface/70 text-left text-xs uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Inspeção</th>
                  <th className="px-4 py-2.5 font-medium">Tipo</th>
                  <th className="px-4 py-2.5 font-medium">Obra</th>
                  <th className="px-4 py-2.5 font-medium">Inspetor</th>
                  <th className="px-4 py-2.5 font-medium">Data</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((i) => (
                  <tr key={i.id} className="hover:bg-surface/50">
                    <td className="px-4 py-3">
                      <Link href={`/inspections/${i.id}`} className="font-medium text-ink hover:text-brand-700 hover:underline">{i.title}</Link>
                      <p className="font-mono text-xs text-ink-subtle">{i.code}</p>
                    </td>
                    <td className="px-4 py-3 text-ink-muted">{INSPECTION_TYPE_LABELS[i.inspection_type as InspectionType] ?? i.inspection_type}</td>
                    <td className="px-4 py-3 text-ink-muted">{i.project ? <span title={i.project.name}>{i.project.code}</span> : "—"}</td>
                    <td className="px-4 py-3 text-ink-muted">{i.inspector ? i.inspector.full_name || i.inspector.email : "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-ink-muted">{formatDateOnly(i.scheduled_date)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        <Badge tone={INSPECTION_STATUS_TONES[i.status]}>{INSPECTION_STATUS_LABELS[i.status]}</Badge>
                        {i.result && <Badge tone={INSPECTION_RESULT_TONES[i.result]}>{INSPECTION_RESULT_LABELS[i.result]}</Badge>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination total={total} page={f.page} pageSize={INSPECTIONS_PAGE_SIZE} href={href} noun="inspeção(ões)" />
      </Card>
    </div>
  );
}
