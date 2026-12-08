import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText } from "lucide-react";
import { z } from "zod";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { DocumentFormDialog } from "@/features/documents/components/document-form-dialog";
import { DocumentsTable } from "@/features/documents/components/documents-table";
import { DeleteProjectButton } from "@/features/projects/components/delete-project-button";
import { ProjectFormDialog } from "@/features/projects/components/project-form-dialog";
import { PROJECT_STATUS_LABELS, PROJECT_STATUS_TONES } from "@/features/projects/labels";
import { managerOptions } from "@/features/projects/manager-options";
import { createClient } from "@/lib/supabase/server";
import { formatDateOnly, formatDateTime } from "@/lib/format";
import { can, requirePagePermission } from "@/server/auth/session";
import { countProjectDocuments, listDocuments } from "@/server/repositories/documents";
import { getProject } from "@/server/repositories/projects";

export const metadata: Metadata = { title: "Obra" };

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-ink-subtle">{label}</dt>
      <dd className="mt-0.5 text-sm text-ink">{children || "—"}</dd>
    </div>
  );
}

export default async function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  const ctx = await requirePagePermission("projects.read");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const project = await getProject(supabase, ctx.organization.id, id);
  if (!project) notFound();

  const canReadDocs = can(ctx, "documents.read");
  const canEdit = can(ctx, "projects.update");
  const canDelete = can(ctx, "projects.delete");
  const [docs, docCount, managers] = await Promise.all([
    canReadDocs ? listDocuments(supabase, ctx.organization.id, { project: id, page: 1 }) : Promise.resolve({ items: [], total: 0 }),
    canDelete ? countProjectDocuments(supabase, ctx.organization.id, id) : Promise.resolve(0),
    canEdit ? managerOptions(supabase, ctx.organization.id) : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/projects" className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"><ArrowLeft className="size-3.5" /> Obras</Link>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{project.name}</h1>
              <Badge tone={PROJECT_STATUS_TONES[project.status]}>{PROJECT_STATUS_LABELS[project.status]}</Badge>
            </div>
            <p className="mt-1 font-mono text-xs text-ink-subtle">{project.code}</p>
          </div>
          <div className="flex gap-2">
            {canEdit && (
              <ProjectFormDialog managers={managers} project={{
                id: project.id, code: project.code, name: project.name, description: project.description,
                client_name: project.client_name, location: project.location, city: project.city, state: project.state,
                status: project.status, start_date: project.start_date, end_date: project.end_date, manager_id: project.manager_id,
              }} />
            )}
            {canDelete && <DeleteProjectButton projectId={project.id} projectName={project.name} documentCount={docCount} />}
          </div>
        </div>
      </div>

      <Card>
        <CardHeader title="Dados da obra" />
        <CardBody>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Info label="Cliente">{project.client_name}</Info>
            <Info label="Responsável">{project.manager ? project.manager.full_name || project.manager.email : null}</Info>
            <Info label="Local">{[project.location, [project.city, project.state].filter(Boolean).join(" / ")].filter(Boolean).join(" · ")}</Info>
            <Info label="Período">
              {project.start_date || project.end_date
                ? `${project.start_date ? formatDateOnly(project.start_date) : "—"} → ${project.end_date ? formatDateOnly(project.end_date) : "—"}`
                : null}
            </Info>
            <Info label="Cadastrada em">{`${formatDateTime(project.created_at)}${project.creator ? ` por ${project.creator.full_name || project.creator.email}` : ""}`}</Info>
            <Info label="Última alteração">{formatDateTime(project.updated_at)}</Info>
          </dl>
          {project.description && <p className="mt-5 whitespace-pre-line border-t border-line pt-4 text-sm text-ink-muted">{project.description}</p>}
        </CardBody>
      </Card>

      {canReadDocs && (
        <Card>
          <CardHeader title="Documentos da obra" description={`${docs.total} documento(s) vinculado(s)`}
            action={can(ctx, "documents.create") ? <DocumentFormDialog projects={[{ id: project.id, code: project.code, name: project.name }]} defaultProjectId={project.id} /> : undefined} />
          {docs.items.length ? (
            <>
              <DocumentsTable items={docs.items} showProject={false} />
              {docs.total > docs.items.length && (
                <div className="border-t border-line px-4 py-3 text-xs">
                  <Link href={`/documents?project=${project.id}`} className="text-brand-700 hover:underline">Ver todos os {docs.total} documentos</Link>
                </div>
              )}
            </>
          ) : (
            <EmptyState icon={FileText} title="Nenhum documento vinculado" description="Documentos cadastrados para esta obra aparecerão aqui." />
          )}
        </Card>
      )}
    </div>
  );
}
