import type { Metadata } from "next";
import Link from "next/link";
import { Building2, ClipboardCheck, FileCheck2, FileClock, FileText, Gauge, SearchCheck, TriangleAlert, Users, BarChart3 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Alert } from "@/components/ui/alert";
import { KpiCard } from "@/features/dashboard/components/kpi-card";
import { DocumentsTrendChart } from "@/features/dashboard/components/documents-trend-chart";
import { NcTrendChart } from "@/features/dashboard/components/nc-trend-chart";
import { StatusBarChart } from "@/features/dashboard/components/status-bar-chart";
import { DOCUMENT_STATUS_LABELS, NC_SEVERITY_LABELS, PROJECT_STATUS_LABELS } from "@/features/dashboard/labels";
import { createClient } from "@/lib/supabase/server";
import { formatDateOnly, formatDateTime, formatNumber } from "@/lib/format";
import { can, requireOrgContext } from "@/server/auth/session";
import { getDashboardMetrics } from "@/server/repositories/dashboard";

export const metadata: Metadata = { title: "Dashboard executivo" };


function ModuleLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="inline-flex h-8 items-center rounded-lg border border-line bg-white px-3 text-xs font-medium text-ink hover:bg-brand-50">{children}</Link>;
}

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const ctx = await requireOrgContext();
  const sp = await searchParams;
  const m = await getDashboardMetrics(await createClient(), ctx.organization.id);
  const hasDocActivity = m.documents_monthly.some((d) => d.created > 0 || d.approved > 0);
  const hasNcActivity = m.ncs_monthly.some((d) => d.opened > 0 || d.closed > 0);
  const qc = m.quality_components;
  const qualityParts = [
    qc.documents !== null && `documentos ${formatNumber(qc.documents)}%`,
    qc.inspections !== null && `inspeções ${formatNumber(qc.inspections)}%`,
    qc.non_conformities !== null && `RNCs encerradas ${formatNumber(qc.non_conformities)}%`,
  ].filter(Boolean).join(" · ");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard executivo"
        description={`${ctx.organization.name} · atualizado em ${formatDateTime(m.generated_at)}`}
      />

      {sp.welcome && <Alert tone="success" title="Empresa criada com sucesso!">Seu período de teste começou. Convide sua equipe em Usuários.</Alert>}
      {sp.joined && <Alert tone="success" title="Convite aceito">Você agora faz parte de {ctx.organization.name}.</Alert>}
      {sp.denied && <Alert tone="warning" title="Acesso negado">Seu perfil não tem permissão para acessar a página solicitada.</Alert>}
      {sp.password && <Alert tone="success">Senha alterada com sucesso.</Alert>}

      <section aria-label="Indicadores" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Indicador geral de qualidade" icon={Gauge} value={m.quality_index} suffix="%" highlight
          hint={m.quality_index === null ? "Sem registros suficientes para calcular" : `Média de: ${qualityParts}`} />
        <KpiCard label="Total de obras" icon={Building2} value={m.projects_total} hint={m.projects_total ? `${m.projects_active} em execução` : "Nenhuma obra cadastrada"} />
        <KpiCard label="Documentos cadastrados" icon={FileText} value={m.documents_total} hint={m.documents_total ? undefined : "Nenhum documento cadastrado"} />
        <KpiCard label="Documentos pendentes" icon={FileClock} value={m.documents_pending} hint="Rascunho ou em análise" />
        <KpiCard label="Documentos aprovados" icon={FileCheck2} value={m.documents_approved} hint="Revisão vigente aprovada" />
        <KpiCard label="RNCs abertas" icon={TriangleAlert} value={m.ncs_open}
          hint={m.ncs_total === 0 ? "Nenhuma RNC registrada" : m.ncs_overdue ? `${m.ncs_overdue} com prazo vencido` : "Nenhuma com prazo vencido"} />
        <KpiCard label="Inspeções realizadas" icon={SearchCheck} value={m.inspections_completed}
          hint={m.inspections_approval_rate === null ? `${m.inspections_scheduled} programada(s)` : `${formatNumber(m.inspections_approval_rate)}% aprovadas · ${m.inspections_scheduled} programada(s)`} />
        <KpiCard label="Auditorias programadas" icon={ClipboardCheck} value={m.audits_scheduled}
          hint={m.audits_next_date ? `Próxima em ${formatDateOnly(m.audits_next_date)}` : `${m.audits_completed} concluída(s)`} />
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Evolução de documentos" description="Cadastrados x aprovados nos últimos 6 meses" />
          <CardBody>
            {hasDocActivity ? (
              <DocumentsTrendChart data={m.documents_monthly} />
            ) : (
              <EmptyState icon={BarChart3} title="Ainda não há movimentação de documentos"
                description="O gráfico será preenchido automaticamente à medida que documentos forem cadastrados e aprovados." />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Documentos por status" description="Distribuição atual" />
          <CardBody>
            {m.documents_by_status.length ? (
              <StatusBarChart ariaLabel="Quantidade de documentos por status"
                data={m.documents_by_status.map((s) => ({ label: DOCUMENT_STATUS_LABELS[s.status] ?? s.status, count: s.count }))} />
            ) : (
              <EmptyState icon={FileText} title="Sem documentos" description="Nenhum documento cadastrado nesta empresa."
                action={can(ctx, "documents.read") ? <ModuleLink href="/documents">Ir para Documentos</ModuleLink> : undefined} />
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Não conformidades" description="Abertas x encerradas nos últimos 6 meses" />
          <CardBody>
            {hasNcActivity ? (
              <NcTrendChart data={m.ncs_monthly} />
            ) : (
              <EmptyState icon={TriangleAlert} title="Nenhuma RNC registrada no período"
                description="O gráfico será preenchido com as RNCs registradas manualmente ou geradas por inspeções e auditorias."
                action={can(ctx, "ncs.read") ? <ModuleLink href="/non-conformities">Ir para Não conformidades</ModuleLink> : undefined} />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="RNCs em aberto por gravidade" description="Tratamento ainda não encerrado" />
          <CardBody>
            {m.ncs_open_by_severity.length ? (
              <StatusBarChart ariaLabel="Quantidade de RNCs em aberto por gravidade"
                data={m.ncs_open_by_severity.map((s) => ({ label: NC_SEVERITY_LABELS[s.severity] ?? s.severity, count: s.count }))} />
            ) : (
              <EmptyState icon={TriangleAlert} title="Nenhuma RNC em aberto" description="Todas as não conformidades estão encerradas ou não há registros." />
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Obras por status" description="Distribuição do portfólio" />
          <CardBody>
            {m.projects_by_status.length ? (
              <StatusBarChart ariaLabel="Quantidade de obras por status"
                data={m.projects_by_status.map((s) => ({ label: PROJECT_STATUS_LABELS[s.status] ?? s.status, count: s.count }))} />
            ) : (
              <EmptyState icon={Building2} title="Nenhuma obra cadastrada" description="As obras aparecerão aqui após o cadastro no módulo de Obras."
                action={can(ctx, "projects.read") ? <ModuleLink href="/projects">Ir para Obras</ModuleLink> : undefined} />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Equipe" description="Usuários ativos na empresa" />
          <CardBody className="flex items-center gap-4">
            <span className="flex size-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Users className="size-6" /></span>
            <div>
              <p className="text-3xl font-semibold tabular-nums">{m.members_total}</p>
              <p className="text-xs text-ink-muted">{m.members_total === 1 ? "usuário ativo" : "usuários ativos"}</p>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
