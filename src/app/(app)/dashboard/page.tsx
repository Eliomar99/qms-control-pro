import type { Metadata } from "next";
import Link from "next/link";
import { Building2, ClipboardCheck, FileCheck2, FileClock, FileText, Gauge, SearchCheck, TriangleAlert, Users, BarChart3 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Alert } from "@/components/ui/alert";
import { KpiCard } from "@/features/dashboard/components/kpi-card";
import { DocumentsTrendChart } from "@/features/dashboard/components/documents-trend-chart";
import { StatusBarChart } from "@/features/dashboard/components/status-bar-chart";
import { DOCUMENT_STATUS_LABELS, PROJECT_STATUS_LABELS } from "@/features/dashboard/labels";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/format";
import { can, requireOrgContext } from "@/server/auth/session";
import { getDashboardMetrics } from "@/server/repositories/dashboard";

export const metadata: Metadata = { title: "Dashboard executivo" };

const NEXT_MODULE = "Disponível com a implantação do módulo";

function ModuleLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="inline-flex h-8 items-center rounded-lg border border-line bg-white px-3 text-xs font-medium text-ink hover:bg-brand-50">{children}</Link>;
}

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const ctx = await requireOrgContext();
  const sp = await searchParams;
  const m = await getDashboardMetrics(await createClient(), ctx.organization.id);
  const hasDocActivity = m.documents_monthly.some((d) => d.created > 0 || d.approved > 0);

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
          hint={m.quality_index === null ? "Sem documentos vigentes para calcular" : "Documentos vigentes aprovados"} />
        <KpiCard label="Total de obras" icon={Building2} value={m.projects_total} hint={m.projects_total ? `${m.projects_active} em execução` : "Nenhuma obra cadastrada"} />
        <KpiCard label="Documentos cadastrados" icon={FileText} value={m.documents_total} hint={m.documents_total ? undefined : "Nenhum documento cadastrado"} />
        <KpiCard label="Documentos pendentes" icon={FileClock} value={m.documents_pending} hint="Rascunho ou em análise" />
        <KpiCard label="Documentos aprovados" icon={FileCheck2} value={m.documents_approved} hint="Revisão vigente aprovada" />
        <KpiCard label="RNCs abertas" icon={TriangleAlert} value={null} unavailable={`${NEXT_MODULE} de RNC`} />
        <KpiCard label="Inspeções realizadas" icon={SearchCheck} value={null} unavailable={`${NEXT_MODULE} de Inspeções`} />
        <KpiCard label="Auditorias programadas" icon={ClipboardCheck} value={null} unavailable={`${NEXT_MODULE} de Auditorias`} />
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
