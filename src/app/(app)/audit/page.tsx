import type { Metadata } from "next";
import Link from "next/link";
import { ScrollText } from "lucide-react";
import { z } from "zod";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { AuditFilters } from "@/features/audit/components/audit-filters";
import { describeAction, FIELD_LABELS } from "@/features/audit/labels";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/format";
import { ROLE_LABELS, SEGMENT_LABELS } from "@/lib/roles";
import { DOCUMENT_STATUS_LABELS, DOCUMENT_TYPE_LABELS, REVISION_STATUS_LABELS } from "@/features/documents/labels";
import { PROJECT_STATUS_LABELS } from "@/features/projects/labels";
import { NC_SEVERITY_LABELS, NC_STATUS_LABELS } from "@/features/non-conformities/labels";
import { INSPECTION_RESULT_LABELS, INSPECTION_STATUS_LABELS, ITEM_RESULT_LABELS } from "@/features/inspections/labels";
import { AUDIT_STATUS_LABELS, FINDING_TYPE_LABELS } from "@/features/internal-audits/labels";
import { requirePagePermission } from "@/server/auth/session";
import { AUDIT_PAGE_SIZE, listAuditLogs } from "@/server/repositories/audit";
import { listOrgMembers } from "@/server/repositories/memberships";

export const metadata: Metadata = { title: "Auditoria" };

const filtersSchema = z.object({
  entity: z.string().regex(/^[a-z_]+$/).optional().catch(undefined),
  actor: z.uuid().optional().catch(undefined),
  from: z.iso.date().optional().catch(undefined),
  to: z.iso.date().optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});

const VALUE_LABELS: Record<string, Record<string, string>> = {
  role: ROLE_LABELS,
  segment: SEGMENT_LABELS,
  document_type: DOCUMENT_TYPE_LABELS,
  severity: NC_SEVERITY_LABELS,
  finding_type: FINDING_TYPE_LABELS,
  status: { active: "Ativo", suspended: "Suspenso", trialing: "Em teste", past_due: "Pagamento pendente", canceled: "Cancelada", incomplete: "Incompleta" },
};

// O mesmo campo "status" tem significados diferentes conforme a entidade.
const STATUS_BY_ENTITY: Record<string, Record<string, string>> = {
  projects: PROJECT_STATUS_LABELS,
  documents: DOCUMENT_STATUS_LABELS,
  document_revisions: REVISION_STATUS_LABELS,
  non_conformities: NC_STATUS_LABELS,
  inspections: INSPECTION_STATUS_LABELS,
  quality_audits: AUDIT_STATUS_LABELS,
};

// "result" também depende da entidade.
const RESULT_BY_ENTITY: Record<string, Record<string, string>> = {
  inspections: INSPECTION_RESULT_LABELS,
  inspection_items: ITEM_RESULT_LABELS,
};

const ID_FIELDS = new Set(["project_id", "current_revision_id", "manager_id", "reviewed_by", "responsible_id", "inspector_id", "lead_auditor_id", "closed_by", "non_conformity_id"]);
const TIMESTAMP_FIELDS = new Set(["submitted_at", "reviewed_at", "revoked_at", "accepted_at", "closed_at", "started_at", "completed_at"]);

function displayValue(key: string, value: unknown, entity: string): string {
  if (value === null || value === undefined || value === "") return "—";
  const v = String(value);
  if (ID_FIELDS.has(key)) return "alterado";
  if (TIMESTAMP_FIELDS.has(key)) return formatDateTime(v);
  if (key === "status" && STATUS_BY_ENTITY[entity]) return STATUS_BY_ENTITY[entity][v] ?? v;
  if (key === "result" && RESULT_BY_ENTITY[entity]) return RESULT_BY_ENTITY[entity][v] ?? v;
  return VALUE_LABELS[key]?.[v] ?? (v.length > 60 ? `${v.slice(0, 57)}…` : v);
}

function summarize(old: Record<string, unknown> | null, next: Record<string, unknown> | null, entity: string): string | null {
  if (!old || !next) return null;
  return Object.keys(next)
    .slice(0, 4)
    .map((k) => `${FIELD_LABELS[k] ?? k}: ${displayValue(k, old[k], entity)} → ${displayValue(k, next[k], entity)}`)
    .join(" · ");
}

function details(e: { old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null; metadata: Record<string, unknown> | null; entity_type: string }) {
  const diff = summarize(e.old_data, e.new_data, e.entity_type);
  if (diff) return diff;
  const row = e.new_data ?? e.old_data;
  if (e.entity_type === "evidence_files" && typeof row?.file_name === "string") {
    return `Arquivo: ${row.file_name}${typeof row.caption === "string" ? ` — ${row.caption}` : ""}`;
  }
  const m = e.metadata ?? {};
  if (typeof m.reason === "string") return `Motivo: ${m.reason}`;
  if (typeof m.file_name === "string") return `Arquivo: ${m.file_name}${typeof m.revision_number === "number" ? ` (Rev. ${String(m.revision_number).padStart(2, "0")})` : ""}`;
  return "—";
}

export default async function AuditPage({ searchParams }: PageProps<"/audit">) {
  const ctx = await requirePagePermission("audit.read");
  const f = filtersSchema.parse(await searchParams);
  const supabase = await createClient();
  const [{ entries, total }, members] = await Promise.all([
    listAuditLogs(supabase, ctx.organization.id, { ...f, page: f.page ?? 1 }),
    listOrgMembers(supabase, ctx.organization.id),
  ]);
  const page = f.page ?? 1;
  const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));
  const names = new Map(members.map((m) => [m.user.id, m.user.full_name || m.user.email]));
  const qs = (p: number) => {
    const params = new URLSearchParams();
    for (const k of ["entity", "actor", "from", "to"] as const) if (f[k]) params.set(k, f[k]!);
    params.set("page", String(p));
    return `/audit?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Trilha de auditoria" description="Registro imutável das operações críticas realizadas na empresa." />
      <Card>
        <AuditFilters actors={members.map((m) => ({ id: m.user.id, label: m.user.full_name || m.user.email }))} />
        {entries.length === 0 ? (
          <EmptyState icon={ScrollText} title="Nenhum registro encontrado" description="Não há eventos para os filtros selecionados." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-surface/70 text-left text-xs uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Data/hora</th>
                  <th className="px-4 py-2.5 font-medium">Evento</th>
                  <th className="px-4 py-2.5 font-medium">Usuário</th>
                  <th className="px-4 py-2.5 font-medium">Detalhes</th>
                  <th className="px-4 py-2.5 font-medium">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {entries.map((e) => (
                  <tr key={e.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums text-ink-muted">{formatDateTime(e.created_at)}</td>
                    <td className="px-4 py-3"><p className="font-medium">{describeAction(e.action, e.entity_type)}</p><code className="text-[11px] text-ink-subtle">{e.action}</code></td>
                    <td className="px-4 py-3">{(e.actor_id && names.get(e.actor_id)) || e.actor_email || <span className="text-ink-subtle">Sistema</span>}</td>
                    <td className="max-w-sm px-4 py-3 text-xs text-ink-muted">
                      {details(e)}
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-subtle">{e.ip_address ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-ink-muted">
          <span>{total} registro(s) · página {page} de {pages}</span>
          <div className="flex gap-2">
            {page > 1 && <Link href={qs(page - 1)} className="rounded-md border border-line px-3 py-1.5 hover:bg-brand-50">Anterior</Link>}
            {page < pages && <Link href={qs(page + 1)} className="rounded-md border border-line px-3 py-1.5 hover:bg-brand-50">Próxima</Link>}
          </div>
        </div>
      </Card>
    </div>
  );
}
