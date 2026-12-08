import type { Metadata } from "next";
import Link from "next/link";
import { HardHat } from "lucide-react";
import { z } from "zod";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { ProjectFilters } from "@/features/projects/components/project-filters";
import { ProjectFormDialog } from "@/features/projects/components/project-form-dialog";
import { PROJECT_STATUSES, PROJECT_STATUS_LABELS, PROJECT_STATUS_TONES } from "@/features/projects/labels";
import { managerOptions } from "@/features/projects/manager-options";
import { createClient } from "@/lib/supabase/server";
import { formatDateOnly } from "@/lib/format";
import { can, requirePagePermission } from "@/server/auth/session";
import { listProjects, PROJECTS_PAGE_SIZE } from "@/server/repositories/projects";

export const metadata: Metadata = { title: "Obras" };

const filtersSchema = z.object({
  q: z.string().trim().max(80).optional().catch(undefined),
  status: z.enum(PROJECT_STATUSES).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
  deleted: z.string().optional().catch(undefined),
});

export default async function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  const ctx = await requirePagePermission("projects.read");
  const f = filtersSchema.parse(await searchParams);
  const supabase = await createClient();
  const canCreate = can(ctx, "projects.create");
  const [{ items, total }, managers] = await Promise.all([
    listProjects(supabase, ctx.organization.id, { q: f.q || undefined, status: f.status, page: f.page }),
    canCreate ? managerOptions(supabase, ctx.organization.id) : Promise.resolve([]),
  ]);
  const filtered = !!(f.q || f.status);
  const href = (p: number) => {
    const params = new URLSearchParams();
    if (f.q) params.set("q", f.q);
    if (f.status) params.set("status", f.status);
    params.set("page", String(p));
    return `/projects?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Obras" description="Empreendimentos e frentes de trabalho da empresa."
        actions={canCreate ? <ProjectFormDialog managers={managers} /> : undefined} />
      {f.deleted && <Alert tone="success">Obra excluída.</Alert>}
      <Card>
        <ProjectFilters />
        {items.length === 0 ? (
          <EmptyState icon={HardHat}
            title={filtered ? "Nenhuma obra encontrada" : "Nenhuma obra cadastrada"}
            description={filtered ? "Ajuste os filtros para ver outros resultados." : canCreate ? "Cadastre a primeira obra para organizar documentos por empreendimento." : "As obras cadastradas pela sua empresa aparecerão aqui."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-surface/70 text-left text-xs uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Obra</th>
                  <th className="px-4 py-2.5 font-medium">Cliente</th>
                  <th className="px-4 py-2.5 font-medium">Local</th>
                  <th className="px-4 py-2.5 font-medium">Responsável</th>
                  <th className="px-4 py-2.5 font-medium">Período</th>
                  <th className="px-4 py-2.5 font-medium">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((p) => (
                  <tr key={p.id} className="hover:bg-surface/50">
                    <td className="px-4 py-3">
                      <Link href={`/projects/${p.id}`} className="font-medium text-ink hover:text-brand-700 hover:underline">{p.name}</Link>
                      <p className="font-mono text-xs text-ink-subtle">{p.code}</p>
                    </td>
                    <td className="px-4 py-3 text-ink-muted">{p.client_name ?? "—"}</td>
                    <td className="px-4 py-3 text-ink-muted">{[p.city, p.state].filter(Boolean).join(" / ") || "—"}</td>
                    <td className="px-4 py-3 text-ink-muted">{p.manager ? p.manager.full_name || p.manager.email : "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-ink-muted">
                      {p.start_date ? formatDateOnly(p.start_date) : "—"} → {p.end_date ? formatDateOnly(p.end_date) : "—"}
                    </td>
                    <td className="px-4 py-3"><Badge tone={PROJECT_STATUS_TONES[p.status]}>{PROJECT_STATUS_LABELS[p.status]}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination total={total} page={f.page} pageSize={PROJECTS_PAGE_SIZE} href={href} noun="obra(s)" />
      </Card>
    </div>
  );
}
