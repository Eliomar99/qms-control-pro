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
import { Checklist } from "@/features/inspections/components/checklist";
import { InspectionFormDialog } from "@/features/inspections/components/inspection-form-dialog";
import { InspectionWorkflow } from "@/features/inspections/components/inspection-workflow";
import {
  CHECKLIST_TEMPLATES, INSPECTION_RESULT_LABELS, INSPECTION_RESULT_TONES, INSPECTION_STATUS_LABELS, INSPECTION_STATUS_TONES,
  INSPECTION_TYPE_LABELS, type InspectionType,
} from "@/features/inspections/labels";
import { createClient } from "@/lib/supabase/server";
import { formatDateOnly, formatDateTime, todayIso } from "@/lib/format";
import { can, requirePagePermission } from "@/server/auth/session";
import { getInspection } from "@/server/repositories/inspections";
import { memberOptions } from "@/server/options";
import { listEvidences } from "@/server/repositories/evidences";
import { listTemplates } from "@/server/repositories/checklist-templates";

export const metadata: Metadata = { title: "Inspeção" };

export default async function InspectionPage({ params }: PageProps<"/inspections/[id]">) {
  const ctx = await requirePagePermission("inspections.read");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const ins = await getInspection(supabase, ctx.organization.id, id);
  if (!ins) notFound();

  const canManage = can(ctx, "inspections.manage");
  const open = ins.status === "scheduled" || ins.status === "in_progress";
  const [members, evidenceMap, templateList] = await Promise.all([
    canManage && open ? memberOptions(supabase, ctx.organization.id) : Promise.resolve([]),
    listEvidences(supabase, ctx.organization.id, "inspection-item", ins.items.map((i) => i.id)),
    canManage && open ? listTemplates(supabase, ctx.organization.id, { activeOnly: true }) : Promise.resolve([]),
  ]);
  // Modelos do mesmo tipo da inspeção primeiro; modelos vazios não são oferecidos.
  const templates = templateList
    .filter((t) => t.itemCount > 0)
    .sort((a, b) => Number(b.inspection_type === ins.inspection_type) - Number(a.inspection_type === ins.inspection_type))
    .map((t) => ({ id: t.id, label: `${t.name} (${t.itemCount} ite${t.itemCount === 1 ? "m" : "ns"})` }));
  const evidences = Object.fromEntries(evidenceMap);
  const type = ins.inspection_type as InspectionType;
  const pendingItems = ins.items.filter((i) => i.result === "pending").length;
  const ncs = ins.items.filter((i) => i.nc).length;
  const person = (p: typeof ins.inspector) => (p ? p.full_name || p.email : null);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/inspections" className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"><ArrowLeft className="size-3.5" /> Inspeções</Link>
        <div className="mt-2 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{ins.title}</h1>
              <Badge tone={INSPECTION_STATUS_TONES[ins.status]}>{INSPECTION_STATUS_LABELS[ins.status]}</Badge>
              {ins.result && <Badge tone={INSPECTION_RESULT_TONES[ins.result]}>{INSPECTION_RESULT_LABELS[ins.result]}</Badge>}
            </div>
            <p className="mt-1 text-xs text-ink-subtle"><span className="font-mono">{ins.code}</span> · {INSPECTION_TYPE_LABELS[type] ?? ins.inspection_type}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canManage && open  && (
              <>
              <InspectionWorkflow id={ins.id} status={ins.status} pendingItems={pendingItems} totalItems={ins.items.length} />
              {ins.status === "scheduled" && (
                <InspectionFormDialog projects={ins.project ? [{ id: ins.project.id, label: `${ins.project.code} · ${ins.project.name}` }] : []}
                  members={members} today={todayIso(ctx.organization.timezone)} inspection={{
                    id: ins.id, project_id: ins.project?.id ?? "", title: ins.title, inspection_type: type,
                    scheduled_date: ins.scheduled_date, inspector_id: ins.inspector_id, notes: ins.notes,
                  }} />
              )}
              </>
            )}
            <ReportLink href={`/api/reports/inspections/${ins.id}`} />
          </div>
        </div>
      </div>

      {ins.status === "completed" && (
        <Alert tone={ins.result === "approved" ? "success" : "warning"} title={`Inspeção ${ins.result === "approved" ? "aprovada" : "reprovada"} em ${formatDateTime(ins.completed_at!)}`}>
          {ncs > 0 ? `${ncs} não conformidade(s) gerada(s) automaticamente — veja os links no checklist.` : "Nenhuma não conformidade encontrada."}
          {ins.conclusion && <> Conclusão: “{ins.conclusion}”</>}
        </Alert>
      )}
      {ins.status === "canceled" && <Alert tone="warning" title="Inspeção cancelada">{ins.conclusion}</Alert>}
      {ins.status === "in_progress" && canManage && <Alert tone="info">Registre o resultado de cada item. Para itens não conformes, descreva o problema: a descrição será a base da RNC gerada na conclusão.</Alert>}

      <Card>
        <CardHeader title="Dados da inspeção" />
        <CardBody>
          <DetailList>
            <DetailItem label="Obra">{ins.project && <Link href={`/projects/${ins.project.id}`} className="text-brand-700 hover:underline">{ins.project.code} · {ins.project.name}</Link>}</DetailItem>
            <DetailItem label="Data programada">{formatDateOnly(ins.scheduled_date)}</DetailItem>
            <DetailItem label="Inspetor">{person(ins.inspector)}</DetailItem>
            <DetailItem label="Execução">{ins.started_at ? `Iniciada em ${formatDateTime(ins.started_at)}` : null}</DetailItem>
          </DetailList>
          {ins.notes && <p className="mt-5 whitespace-pre-line border-t border-line pt-4 text-sm text-ink-muted">{ins.notes}</p>}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Checklist" description={open ? "Itens a verificar e critérios de aceitação." : "Registro final da inspeção (somente leitura)."} />
        <Checklist inspectionId={ins.id} orgId={ctx.organization.id} status={ins.status} items={ins.items} evidences={evidences} templates={templates}
          canManage={canManage} hasTemplate={!!CHECKLIST_TEMPLATES[type]?.length} />
      </Card>
      {ncs > 0 && (
        <p className="text-xs"><Link href={`/non-conformities?q=${encodeURIComponent(ins.code)}`} className="text-brand-700 hover:underline">Ver RNCs geradas por esta inspeção</Link></p>
      )}
    </div>
  );
}
