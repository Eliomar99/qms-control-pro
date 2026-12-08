import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { ReportLink } from "@/components/ui/report-link";
import { DetailItem } from "@/components/ui/detail-list";
import { NcEditDialog } from "@/features/non-conformities/components/nc-form-dialog";
import { NcStepper } from "@/features/non-conformities/components/nc-stepper";
import { NcWorkflowActions } from "@/features/non-conformities/components/nc-workflow-actions";
import {
  NC_ORIGIN_LABELS, NC_SEVERITY_LABELS, NC_SEVERITY_TONES, NC_STATUS_LABELS, NC_STATUS_TONES,
} from "@/features/non-conformities/labels";
import { createClient } from "@/lib/supabase/server";
import { formatDateOnly, formatDateTime, todayIso } from "@/lib/format";
import { can, requirePagePermission } from "@/server/auth/session";
import { getNc, type NcDetail } from "@/server/repositories/non-conformities";
import { memberOptions, projectOptions } from "@/server/options";
import { listEvidences, listNcOriginEvidences } from "@/server/repositories/evidences";
import { EvidenceGallery } from "@/features/evidences/components/evidence-gallery";

export const metadata: Metadata = { title: "RNC" };

const person = (p: NcDetail["creator"]) => (p ? p.full_name || p.email : null);

function Section({ title, children, empty }: { title: string; children: string | null; empty: string }) {
  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-subtle">{title}</h3>
      <p className={children ? "mt-1 whitespace-pre-line text-sm text-ink" : "mt-1 text-sm italic text-ink-subtle"}>{children ?? empty}</p>
    </div>
  );
}

const HINTS: Record<string, string> = {
  open: "Inicie a análise para investigar a causa raiz.",
  analysis: "Registre a análise de causa raiz em “Editar tratamento” e defina o plano de ação.",
  action_plan: "Registre e execute a ação corretiva; depois envie para verificação de eficácia.",
  verification: "Um usuário com permissão de encerramento, diferente do responsável, verifica a eficácia da ação.",
};

export default async function NcPage({ params }: PageProps<"/non-conformities/[id]">) {
  const ctx = await requirePagePermission("ncs.read");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const nc = await getNc(supabase, ctx.organization.id, id);
  if (!nc) notFound();

  const canUpdate = can(ctx, "ncs.update");
  const canClose = can(ctx, "ncs.close");
  const finished = nc.status === "closed" || nc.status === "canceled";
  const [projects, members] = canUpdate && !finished
    ? await Promise.all([can(ctx, "projects.read") ? projectOptions(supabase, ctx.organization.id) : Promise.resolve([]), memberOptions(supabase, ctx.organization.id)])
    : [[], []];
  const overdue = !finished && !!nc.due_date && nc.due_date < todayIso(ctx.organization.timezone);
  const isResponsible = nc.responsible_id === ctx.userId;
  const [evidences, originEvidences] = await Promise.all([
    listEvidences(supabase, ctx.organization.id, "nc", [nc.id]).then((m) => m.get(nc.id) ?? []),
    nc.origin === "inspection" || nc.origin === "audit" ? listNcOriginEvidences(supabase, ctx.organization.id, nc.id) : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/non-conformities" className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"><ArrowLeft className="size-3.5" /> Não conformidades</Link>
        <div className="mt-2 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{nc.title}</h1>
              <Badge tone={NC_STATUS_TONES[nc.status]}>{NC_STATUS_LABELS[nc.status]}</Badge>
              <Badge tone={NC_SEVERITY_TONES[nc.severity]}>Gravidade {NC_SEVERITY_LABELS[nc.severity].toLowerCase()}</Badge>
            </div>
            <p className="mt-1 text-xs text-ink-subtle"><span className="font-mono">{nc.code}</span> · origem: {NC_ORIGIN_LABELS[nc.origin]}</p>
          </div>
          <div className="flex flex-wrap gap-2">
          <ReportLink href={`/api/reports/non-conformities/${nc.id}`} />
          {canUpdate && !finished && (
            <NcEditDialog projects={projects} members={members} nc={{
              id: nc.id, title: nc.title, description: nc.description, severity: nc.severity, project_id: nc.project_id,
              due_date: nc.due_date, responsible_id: nc.responsible_id, immediate_action: nc.immediate_action,
              root_cause: nc.root_cause, corrective_action: nc.corrective_action,
            }} />
          )}
          </div>
        </div>
      </div>

      <Card>
        <CardBody className="space-y-4">
          <NcStepper status={nc.status} />
          {!finished && (
            <div className="flex flex-col gap-3 border-t border-line pt-4 lg:flex-row lg:items-center lg:justify-between">
              <p className="text-sm text-ink-muted">{HINTS[nc.status]}</p>
              <NcWorkflowActions id={nc.id} status={nc.status} canUpdate={canUpdate} canClose={canClose} isResponsible={isResponsible} />
            </div>
          )}
          {nc.status === "verification" && canClose && isResponsible && (
            <Alert tone="info">Você é o responsável pela ação: a verificação de eficácia deve ser feita por outro usuário (segregação de funções).</Alert>
          )}
          {nc.status === "closed" && <Alert tone="success" title="RNC encerrada">Ação considerada eficaz por {person(nc.closer) ?? "usuário removido"} em {formatDateTime(nc.closed_at!)}.</Alert>}
          {nc.status === "canceled" && <Alert tone="warning" title="RNC cancelada">Cancelada por {person(nc.closer) ?? "usuário removido"} em {formatDateTime(nc.closed_at!)}. O registro permanece no histórico.</Alert>}
          {overdue && <Alert tone="error" title="Prazo vencido">O prazo de tratamento venceu em {formatDateOnly(nc.due_date!)}.</Alert>}
        </CardBody>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Descrição e tratamento" />
          <CardBody className="space-y-5">
            <Section title="Descrição" empty="—">{nc.description}</Section>
            <Section title="Ação imediata (disposição)" empty="Não registrada.">{nc.immediate_action}</Section>
            <Section title="Análise de causa raiz" empty="Não registrada.">{nc.root_cause}</Section>
            <Section title="Ação corretiva" empty="Não registrada.">{nc.corrective_action}</Section>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Dados" />
          <CardBody>
            <dl className="space-y-4">
              <DetailItem label="Responsável">{person(nc.responsible) ?? <span className="text-ink-subtle">A definir</span>}</DetailItem>
              <DetailItem label="Detectada em">{formatDateOnly(nc.detected_at)}</DetailItem>
              <DetailItem label="Prazo">{nc.due_date ? formatDateOnly(nc.due_date) : null}</DetailItem>
              <DetailItem label="Obra">{nc.project && <Link href={`/projects/${nc.project.id}`} className="text-brand-700 hover:underline">{nc.project.code} · {nc.project.name}</Link>}</DetailItem>
              {nc.inspection && <DetailItem label="Gerada pela inspeção"><Link href={`/inspections/${nc.inspection.id}`} className="text-brand-700 hover:underline">{nc.inspection.code} · {nc.inspection.title}</Link></DetailItem>}
              {nc.audit && <DetailItem label="Gerada pela auditoria"><Link href={`/internal-audits/${nc.audit.id}`} className="text-brand-700 hover:underline">{nc.audit.code} · {nc.audit.title}</Link></DetailItem>}
              <DetailItem label="Registrada por">{`${person(nc.creator) ?? "Sistema"} em ${formatDateTime(nc.created_at)}`}</DetailItem>
            </dl>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Evidências" description={finished
          ? "Registro encerrado: as evidências estão preservadas e não podem ser alteradas."
          : "Fotos da não conformidade, da disposição e da eficácia da ação corretiva."} />
        <CardBody className="space-y-4">
          <EvidenceGallery kind="nc" parentId={nc.id} orgId={ctx.organization.id} items={evidences}
            canEdit={canUpdate && !finished} emptyText="Nenhuma evidência anexada." />
          {originEvidences.length > 0 && (
            <div className="border-t border-line pt-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-subtle">
                Evidências da {nc.origin === "inspection" ? "inspeção" : "auditoria"} de origem
              </h3>
              <EvidenceGallery kind={nc.origin === "inspection" ? "inspection-item" : "audit-finding"} parentId={nc.id}
                orgId={ctx.organization.id} items={originEvidences} canEdit={false} />
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Linha do tempo" description="Registro imutável de cada etapa do tratamento." />
        <ol className="divide-y divide-line" aria-label="Linha do tempo da RNC">
          {nc.events.map((e) => (
            <li key={e.id} className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-start sm:gap-4">
              <span className="w-36 shrink-0 text-xs tabular-nums text-ink-subtle">{formatDateTime(e.created_at)}</span>
              <div className="min-w-0 text-sm">
                <p>
                  {e.from_status ? <>{NC_STATUS_LABELS[e.from_status]} → <strong>{NC_STATUS_LABELS[e.to_status]}</strong></> : <strong>RNC registrada</strong>}
                  <span className="text-ink-muted"> · {person(e.actor) ?? "Sistema"}</span>
                </p>
                {e.notes && <p className="mt-0.5 whitespace-pre-line text-ink-muted">“{e.notes}”</p>}
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
