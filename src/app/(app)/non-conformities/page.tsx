import type { Metadata } from "next";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { z } from "zod";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { ListFilters } from "@/components/ui/list-filters";
import { NcCreateDialog } from "@/features/non-conformities/components/nc-form-dialog";
import {
  NC_ORIGINS, NC_ORIGIN_LABELS, NC_SEVERITIES, NC_SEVERITY_LABELS, NC_SEVERITY_TONES, NC_STATUSES, NC_STATUS_LABELS, NC_STATUS_TONES,
} from "@/features/non-conformities/labels";
import { createClient } from "@/lib/supabase/server";
import { formatDateOnly, todayIso } from "@/lib/format";
import { cn } from "@/lib/utils";
import { can, requirePagePermission } from "@/server/auth/session";
import { listNcs, NCS_PAGE_SIZE } from "@/server/repositories/non-conformities";
import { memberOptions, projectOptions } from "@/server/options";

export const metadata: Metadata = { title: "Não conformidades" };

const filtersSchema = z.object({
  q: z.string().trim().max(80).optional().catch(undefined),
  status: z.enum([...NC_STATUSES, "pending"]).optional().catch(undefined),
  severity: z.enum(NC_SEVERITIES).optional().catch(undefined),
  origin: z.enum(NC_ORIGINS).optional().catch(undefined),
  project: z.uuid().optional().catch(undefined),
  responsible: z.union([z.uuid(), z.literal("me")]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});

export default async function NonConformitiesPage({ searchParams }: PageProps<"/non-conformities">) {
  const ctx = await requirePagePermission("ncs.read");
  const f = filtersSchema.parse(await searchParams);
  const supabase = await createClient();
  const canCreate = can(ctx, "ncs.create");
  const [{ items, total }, projects, members] = await Promise.all([
    listNcs(supabase, ctx.organization.id, { ...f, q: f.q || undefined, responsible: f.responsible === "me" ? ctx.userId : f.responsible }),
    can(ctx, "projects.read") ? projectOptions(supabase, ctx.organization.id) : Promise.resolve([]),
    memberOptions(supabase, ctx.organization.id),
  ]);
  const today = todayIso(ctx.organization.timezone);
  const filtered = Object.entries(f).some(([k, v]) => k !== "page" && v);
  const href = (p: number) => {
    const params = new URLSearchParams();
    for (const k of ["q", "status", "severity", "origin", "project", "responsible"] as const) if (f[k]) params.set(k, f[k]!);
    params.set("page", String(p));
    return `/non-conformities?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Não conformidades (RNC)" description="Registro, análise de causa, plano de ação e verificação de eficácia."
        actions={canCreate ? <NcCreateDialog projects={projects} members={members} today={today} /> : undefined} />
      <Card>
        <ListFilters basePath="/non-conformities" fields={[
          { name: "q", type: "search", label: "Buscar RNC", placeholder: "Buscar por código ou título" },
          { name: "status", type: "select", label: "Status", allLabel: "Todos os status",
            options: [{ value: "pending", label: "Em aberto (não encerradas)" }, ...NC_STATUSES.map((s) => ({ value: s, label: NC_STATUS_LABELS[s] }))] },
          { name: "severity", type: "select", label: "Gravidade", allLabel: "Todas as gravidades", options: NC_SEVERITIES.map((s) => ({ value: s, label: NC_SEVERITY_LABELS[s] })) },
          { name: "origin", type: "select", label: "Origem", allLabel: "Todas as origens", options: NC_ORIGINS.map((o) => ({ value: o, label: NC_ORIGIN_LABELS[o] })) },
          { name: "responsible", type: "select", label: "Responsável", allLabel: "Todos os responsáveis",
            options: [{ value: "me", label: "Atribuídas a mim" }, ...members.map((m) => ({ value: m.id, label: m.label }))] },
        ]} />
        {items.length === 0 ? (
          <EmptyState icon={TriangleAlert} title={filtered ? "Nenhuma RNC encontrada" : "Nenhuma não conformidade registrada"}
            description={filtered ? "Ajuste os filtros para ver outros resultados." : "RNCs registradas manualmente ou geradas por inspeções e auditorias aparecerão aqui."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="bg-surface/70 text-left text-xs uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">RNC</th>
                  <th className="px-4 py-2.5 font-medium">Origem</th>
                  <th className="px-4 py-2.5 font-medium">Gravidade</th>
                  <th className="px-4 py-2.5 font-medium">Obra</th>
                  <th className="px-4 py-2.5 font-medium">Responsável</th>
                  <th className="px-4 py-2.5 font-medium">Prazo</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((n) => {
                  const overdue = !!n.due_date && n.due_date < today && n.status !== "closed" && n.status !== "canceled";
                  return (
                    <tr key={n.id} className="hover:bg-surface/50">
                      <td className="max-w-xs px-4 py-3">
                        <Link href={`/non-conformities/${n.id}`} className="line-clamp-2 font-medium text-ink hover:text-brand-700 hover:underline">{n.title}</Link>
                        <p className="font-mono text-xs text-ink-subtle">{n.code}</p>
                      </td>
                      <td className="px-4 py-3 text-ink-muted">{NC_ORIGIN_LABELS[n.origin]}</td>
                      <td className="px-4 py-3"><Badge tone={NC_SEVERITY_TONES[n.severity]}>{NC_SEVERITY_LABELS[n.severity]}</Badge></td>
                      <td className="px-4 py-3 text-ink-muted">{n.project ? <span title={n.project.name}>{n.project.code}</span> : "—"}</td>
                      <td className="px-4 py-3 text-ink-muted">{n.responsible ? n.responsible.full_name || n.responsible.email : <span className="text-ink-subtle">A definir</span>}</td>
                      <td className={cn("whitespace-nowrap px-4 py-3 text-xs tabular-nums", overdue ? "font-semibold text-red-700" : "text-ink-muted")}>
                        {n.due_date ? formatDateOnly(n.due_date) : "—"}{overdue && " · vencida"}
                      </td>
                      <td className="px-4 py-3"><Badge tone={NC_STATUS_TONES[n.status]}>{NC_STATUS_LABELS[n.status]}</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination total={total} page={f.page} pageSize={NCS_PAGE_SIZE} href={href} noun="RNC(s)" />
      </Card>
    </div>
  );
}
