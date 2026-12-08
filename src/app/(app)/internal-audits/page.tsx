import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck } from "lucide-react";
import { z } from "zod";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { ListFilters } from "@/components/ui/list-filters";
import { AuditFormDialog } from "@/features/internal-audits/components/audit-form-dialog";
import { AUDIT_STATUSES, AUDIT_STATUS_LABELS, AUDIT_STATUS_TONES, AUDIT_TYPES, AUDIT_TYPE_LABELS } from "@/features/internal-audits/labels";
import { createClient } from "@/lib/supabase/server";
import { formatDateOnly, todayIso } from "@/lib/format";
import { can, requirePagePermission } from "@/server/auth/session";
import { AUDITS_PAGE_SIZE, listAudits } from "@/server/repositories/internal-audits";
import { memberOptions, projectOptions } from "@/server/options";

export const metadata: Metadata = { title: "Auditorias internas" };

const filtersSchema = z.object({
  q: z.string().trim().max(80).optional().catch(undefined),
  status: z.enum(AUDIT_STATUSES).optional().catch(undefined),
  type: z.enum(AUDIT_TYPES).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});

export default async function AuditsPage({ searchParams }: PageProps<"/internal-audits">) {
  const ctx = await requirePagePermission("quality_audits.read");
  const f = filtersSchema.parse(await searchParams);
  const supabase = await createClient();
  const canManage = can(ctx, "quality_audits.manage");
  const [{ items, total }, projects, members] = await Promise.all([
    listAudits(supabase, ctx.organization.id, { ...f, q: f.q || undefined }),
    canManage && can(ctx, "projects.read") ? projectOptions(supabase, ctx.organization.id) : Promise.resolve([]),
    canManage ? memberOptions(supabase, ctx.organization.id) : Promise.resolve([]),
  ]);
  const filtered = !!(f.q || f.status || f.type);
  const href = (p: number) => {
    const params = new URLSearchParams();
    for (const k of ["q", "status", "type"] as const) if (f[k]) params.set(k, f[k]!);
    params.set("page", String(p));
    return `/internal-audits?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Auditorias internas" description="Planejamento, execução e constatações das auditorias do sistema de gestão da qualidade."
        actions={canManage ? <AuditFormDialog projects={projects} members={members} today={todayIso(ctx.organization.timezone)} /> : undefined} />
      <Card>
        <ListFilters basePath="/internal-audits" fields={[
          { name: "q", type: "search", label: "Buscar auditorias", placeholder: "Buscar por código, título ou norma" },
          { name: "status", type: "select", label: "Status", allLabel: "Todos os status", options: AUDIT_STATUSES.map((s) => ({ value: s, label: AUDIT_STATUS_LABELS[s] })) },
          { name: "type", type: "select", label: "Tipo", allLabel: "Todos os tipos", options: AUDIT_TYPES.map((t) => ({ value: t, label: AUDIT_TYPE_LABELS[t] })) },
        ]} />
        {items.length === 0 ? (
          <EmptyState icon={CalendarCheck} title={filtered ? "Nenhuma auditoria encontrada" : "Nenhuma auditoria planejada"}
            description={filtered ? "Ajuste os filtros para ver outros resultados." : "Planeje o programa de auditorias internas do sistema de gestão."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-surface/70 text-left text-xs uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Auditoria</th>
                  <th className="px-4 py-2.5 font-medium">Tipo</th>
                  <th className="px-4 py-2.5 font-medium">Norma</th>
                  <th className="px-4 py-2.5 font-medium">Auditor líder</th>
                  <th className="px-4 py-2.5 font-medium">Data</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((a) => (
                  <tr key={a.id} className="hover:bg-surface/50">
                    <td className="px-4 py-3">
                      <Link href={`/internal-audits/${a.id}`} className="font-medium text-ink hover:text-brand-700 hover:underline">{a.title}</Link>
                      <p className="font-mono text-xs text-ink-subtle">{a.code}{a.project && ` · ${a.project.code}`}</p>
                    </td>
                    <td className="px-4 py-3 text-ink-muted">{AUDIT_TYPE_LABELS[a.audit_type]}</td>
                    <td className="px-4 py-3 text-ink-muted">{a.standard ?? "—"}</td>
                    <td className="px-4 py-3 text-ink-muted">{a.lead ? a.lead.full_name || a.lead.email : "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-ink-muted">{formatDateOnly(a.planned_date)}</td>
                    <td className="px-4 py-3"><Badge tone={AUDIT_STATUS_TONES[a.status]}>{AUDIT_STATUS_LABELS[a.status]}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination total={total} page={f.page} pageSize={AUDITS_PAGE_SIZE} href={href} noun="auditoria(s)" />
      </Card>
    </div>
  );
}
