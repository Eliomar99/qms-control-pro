import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileClock, History } from "lucide-react";
import { z } from "zod";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { DocumentFormDialog } from "@/features/documents/components/document-form-dialog";
import { NewRevisionDialog } from "@/features/documents/components/new-revision-dialog";
import { ObsoleteDocumentButton } from "@/features/documents/components/obsolete-document-button";
import { RevisionActions } from "@/features/documents/components/revision-actions";
import {
  DOCUMENT_STATUS_LABELS, DOCUMENT_STATUS_TONES, DOCUMENT_TYPE_LABELS, REVISION_STATUS_LABELS, REVISION_STATUS_TONES,
  revisionLabel, type DocumentType,
} from "@/features/documents/labels";
import { createClient } from "@/lib/supabase/server";
import { formatBytes, formatDateTime } from "@/lib/format";
import { can, requirePagePermission } from "@/server/auth/session";
import { getDocument, type RevisionItem } from "@/server/repositories/documents";
import { listProjectOptions } from "@/server/repositories/projects";

export const metadata: Metadata = { title: "Documento" };

const person = (p: RevisionItem["author"]) => (p ? p.full_name || p.email : "Usuário removido");

export default async function DocumentPage({ params }: PageProps<"/documents/[id]">) {
  const ctx = await requirePagePermission("documents.read");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const doc = await getDocument(supabase, ctx.organization.id, id);
  if (!doc) notFound();

  const canUpdate = can(ctx, "documents.update");
  const canApprove = can(ctx, "documents.approve");
  const obsolete = doc.status === "obsolete";
  const projects = canUpdate && can(ctx, "projects.read") ? await listProjectOptions(supabase, ctx.organization.id) : [];
  const current = doc.revisions.find((r) => r.id === doc.current_revision_id) ?? null;
  const openRevision = doc.revisions.find((r) => r.status === "draft" || r.status === "in_review") ?? null;
  const nextNumber = doc.revisions.length ? Math.max(...doc.revisions.map((r) => r.revision_number)) + 1 : 0;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/documents" className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"><ArrowLeft className="size-3.5" /> Documentos</Link>
        <div className="mt-2 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{doc.title}</h1>
              <Badge tone={DOCUMENT_STATUS_TONES[doc.status]}>{DOCUMENT_STATUS_LABELS[doc.status]}</Badge>
            </div>
            <p className="mt-1 text-xs text-ink-subtle">
              <span className="font-mono">{doc.code}</span> · {DOCUMENT_TYPE_LABELS[doc.document_type as DocumentType] ?? doc.document_type}
              {current && <> · vigente: <strong className="text-ink">{revisionLabel(current.revision_number)}</strong></>}
            </p>
          </div>
          {!obsolete && (
            <div className="flex flex-wrap gap-2">
              {canUpdate && !openRevision && <NewRevisionDialog orgId={ctx.organization.id} documentId={doc.id} nextNumber={nextNumber} />}
              {canUpdate && (
                <DocumentFormDialog projects={projects} document={{
                  id: doc.id, code: doc.code, title: doc.title, description: doc.description,
                  document_type: doc.document_type as DocumentType, project_id: doc.project_id,
                }} />
              )}
              {canApprove && <ObsoleteDocumentButton documentId={doc.id} />}
            </div>
          )}
        </div>
      </div>

      {obsolete && <Alert tone="warning" title="Documento obsoleto">Este documento não está mais vigente e é mantido somente para consulta. O histórico completo foi preservado.</Alert>}
      {!obsolete && openRevision?.status === "in_review" && (
        <Alert tone="info" title={`${revisionLabel(openRevision.revision_number)} aguardando aprovação`}>
          {canApprove && openRevision.created_by !== ctx.userId
            ? "Analise o arquivo e registre o seu parecer no histórico abaixo."
            : "Um aprovador da empresa (gestor da qualidade, administrador ou proprietário) precisa analisá-la. O autor não pode aprovar a própria revisão."}
        </Alert>
      )}
      {!obsolete && openRevision?.status === "draft" && (
        <Alert tone="info" title={`${revisionLabel(openRevision.revision_number)} em rascunho`}>Envie a revisão para análise para iniciar a aprovação.</Alert>
      )}

      <Card>
        <CardHeader title="Informações" />
        <CardBody>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div><dt className="text-xs text-ink-subtle">Obra</dt><dd className="mt-0.5 text-sm">{doc.project ? <Link href={`/projects/${doc.project.id}`} className="text-brand-700 hover:underline">{doc.project.code} · {doc.project.name}</Link> : "Documento corporativo"}</dd></div>
            <div><dt className="text-xs text-ink-subtle">Cadastrado em</dt><dd className="mt-0.5 text-sm">{formatDateTime(doc.created_at)}{doc.creator && ` por ${person(doc.creator)}`}</dd></div>
            <div><dt className="text-xs text-ink-subtle">Revisão vigente</dt><dd className="mt-0.5 text-sm">{current ? `${revisionLabel(current.revision_number)} · aprovada em ${formatDateTime(current.reviewed_at!)}` : "Nenhuma revisão aprovada"}</dd></div>
            <div><dt className="text-xs text-ink-subtle">Revisões registradas</dt><dd className="mt-0.5 text-sm tabular-nums">{doc.revisions.length}</dd></div>
          </dl>
          {doc.description && <p className="mt-5 whitespace-pre-line border-t border-line pt-4 text-sm text-ink-muted">{doc.description}</p>}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Histórico de revisões" description="Registros imutáveis: nenhuma revisão é alterada ou excluída." />
        {doc.revisions.length === 0 ? (
          <EmptyState icon={FileClock} title="Nenhuma revisão registrada"
            description={canUpdate && !obsolete ? "Use “Nova revisão” para enviar o arquivo da Rev. 00." : "O documento ainda não possui arquivo."} />
        ) : (
          <ol className="divide-y divide-line" aria-label="Revisões">
            {doc.revisions.map((r) => (
              <li key={r.id} className="grid gap-3 px-5 py-4 lg:grid-cols-[1fr_auto]">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold tabular-nums">{revisionLabel(r.revision_number)}</span>
                    <Badge tone={REVISION_STATUS_TONES[r.status]}>{REVISION_STATUS_LABELS[r.status]}</Badge>
                    {r.file_name && <span className="truncate text-xs text-ink-muted">{r.file_name}{r.file_size_bytes != null && ` · ${formatBytes(r.file_size_bytes)}`}</span>}
                  </div>
                  <p className="whitespace-pre-line text-sm text-ink">{r.change_summary}</p>
                  <p className="text-xs text-ink-subtle">
                    Criada por {person(r.author)} em {formatDateTime(r.created_at)}
                    {r.submitted_at && <> · enviada para análise em {formatDateTime(r.submitted_at)}</>}
                  </p>
                  {r.reviewed_at && (
                    <p className="text-xs text-ink-muted">
                      <History className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />
                      {r.status === "canceled" ? "Cancelada" : r.status === "rejected" ? "Reprovada" : "Aprovada"} por {person(r.reviewer)} em {formatDateTime(r.reviewed_at)}
                      {r.review_notes && <>: “{r.review_notes}”</>}
                    </p>
                  )}
                  {r.checksum_sha256 && <p className="truncate font-mono text-[10px] text-ink-subtle" title="SHA-256 calculado no servidor">SHA-256 {r.checksum_sha256}</p>}
                </div>
                <RevisionActions revisionId={r.id} status={r.status} hasFile={!!r.storage_path} isAuthor={r.created_by === ctx.userId}
                  canUpdate={canUpdate} canApprove={canApprove} documentObsolete={obsolete} />
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
