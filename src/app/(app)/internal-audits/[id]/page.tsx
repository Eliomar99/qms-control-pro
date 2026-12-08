import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { ReportLink } from "@/components/ui/report-link";
import { DetailItem, DetailList } from "@/components/ui/detail-list";
import { AuditFormDialog } from "@/features/internal-audits/components/audit-form-dialog";
import { AuditWorkflow } from "@/features/internal-audits/components/audit-workflow";
import { Findings } from "@/features/internal-audits/components/findings";
import { listEvidences } from "@/server/repositories/evidences";
import { AUDIT_STATUS_LABELS, AUDIT_STATUS_TONES, AUDIT_TYPE_LABELS } from "@/features/internal-audits/labels";
import { createClient } from "@/lib/supabase/server";
import { formatDateOnly, formatDateTime, todayIso } from "@/lib/format";
import { can, requirePagePermission } from "@/server/auth/session";
import { getAudit } from "@/server/repositories/internal-audits";
import { memberOptions, projectOptions } from "@/server/options";

export const metadata: Metadata = { title: "Auditoria interna" };

export default async function AuditPage({ params }: PageProps<"/internal-audits/[id]">) {
  const ctx = await requirePagePermission("quality_audits.read");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const audit = await getAudit(supabase, ctx.organization.id, id);
  if (!audit) notFound();

  const canManage = can(ctx, "quality_audits.manage");
  const evidences = Object.fromEntries(await listEvidences(supabase, ctx.organization.id, "audit-finding", audit.findings.map((f) => f.id)));
  const editable = canManage && audit.status === "planned";
  const [projects, members] = editable
    ? await Promise.all([can(ctx, "projects.read") ? projectOptions(supabase, ctx.organization.id) : Promise.resolve([]), memberOptions(supabase, ctx.organization.id)])
    : [[], []];
  const ncFindings = audit.findings.filter((f) => f.finding_type === "major_nc" || f.finding_type === "minor_nc").length;
  const person = (p: typeof audit.lead) => (p ? p.full_name || p.email : null);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/internal-audits" className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"><ArrowLeft className="size-3.5" /> Auditorias internas</Link>
        <div className="mt-2 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{audit.title}</h1>
              <Badge tone={AUDIT_STATUS_TONES[audit.status]}>{AUDIT_STATUS_LABELS[audit.status]}</Badge>
            </div>
            <p className="mt-1 text-xs text-ink-subtle"><span className="font-mono">{audit.code}</span> · {AUDIT_TYPE_LABELS[audit.audit_type]}{audit.standard && ` · ${audit.standard}`}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canManage  && (
              <>
              <AuditWorkflow id={audit.id} status={audit.status} ncFindings={ncFindings} />
              {editable && (
                <AuditFormDialog projects={projects} members={members} today={todayIso(ctx.organization.timezone)} audit={{
                  id: audit.id, title: audit.title, audit_type: audit.audit_type, standard: audit.standard, scope: audit.scope,
                  project_id: audit.project_id, lead_auditor_id: audit.lead_auditor_id, planned_date: audit.planned_date,
                }} />
              )}
              </>
            )}
            <ReportLink href={`/api/reports/internal-audits/${audit.id}`} />
          </div>
        </div>
      </div>

      {audit.status === "completed" && (
        <Alert tone="success" title={`Auditoria concluída em ${formatDateTime(audit.completed_at!)}`}>
          {audit.summary}{ncFindings > 0 && ` · ${ncFindings} RNC(s) gerada(s).`}
        </Alert>
      )}
      {audit.status === "canceled" && <Alert tone="warning" title="Auditoria cancelada">{audit.summary}</Alert>}

      <Card>
        <CardHeader title="Planejamento" />
        <CardBody>
          <DetailList>
            <DetailItem label="Data planejada">{formatDateOnly(audit.planned_date)}</DetailItem>
            <DetailItem label="Auditor líder">{person(audit.lead)}</DetailItem>
            <DetailItem label="Obra">{audit.project ? <Link href={`/projects/${audit.project.id}`} className="text-brand-700 hover:underline">{audit.project.code} · {audit.project.name}</Link> : "Corporativa"}</DetailItem>
            <DetailItem label="Execução">{audit.started_at ? `Iniciada em ${formatDateTime(audit.started_at)}` : null}</DetailItem>
          </DetailList>
          <div className="mt-5 border-t border-line pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">Escopo</h3>
            <p className="mt-1 whitespace-pre-line text-sm text-ink">{audit.scope}</p>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Constatações" description={`${audit.findings.length} registrada(s) · ${ncFindings} não conformidade(s)`} />
        <Findings auditId={audit.id} orgId={ctx.organization.id} status={audit.status} findings={audit.findings} evidences={evidences} canManage={canManage} />
      </Card>
    </div>
  );
}
