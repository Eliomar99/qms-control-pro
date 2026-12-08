import type { Metadata } from "next";
import { FileText } from "lucide-react";
import { z } from "zod";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { DocumentFilters } from "@/features/documents/components/document-filters";
import { DocumentFormDialog } from "@/features/documents/components/document-form-dialog";
import { DocumentsTable } from "@/features/documents/components/documents-table";
import { DOCUMENT_STATUSES, DOCUMENT_TYPES } from "@/features/documents/labels";
import { createClient } from "@/lib/supabase/server";
import { can, requirePagePermission } from "@/server/auth/session";
import { DOCUMENTS_PAGE_SIZE, listDocuments } from "@/server/repositories/documents";
import { listProjectOptions } from "@/server/repositories/projects";

export const metadata: Metadata = { title: "Documentos" };

const filtersSchema = z.object({
  q: z.string().trim().max(80).optional().catch(undefined),
  status: z.enum(DOCUMENT_STATUSES).optional().catch(undefined),
  type: z.enum(DOCUMENT_TYPES).optional().catch(undefined),
  project: z.uuid().optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});

export default async function DocumentsPage({ searchParams }: PageProps<"/documents">) {
  const ctx = await requirePagePermission("documents.read");
  const f = filtersSchema.parse(await searchParams);
  const supabase = await createClient();
  const [{ items, total }, projects] = await Promise.all([
    listDocuments(supabase, ctx.organization.id, { q: f.q || undefined, status: f.status, type: f.type, project: f.project, page: f.page }),
    can(ctx, "projects.read") ? listProjectOptions(supabase, ctx.organization.id) : Promise.resolve([]),
  ]);
  const canCreate = can(ctx, "documents.create");
  const filtered = !!(f.q || f.status || f.type || f.project);
  const href = (p: number) => {
    const params = new URLSearchParams();
    for (const k of ["q", "status", "type", "project"] as const) if (f[k]) params.set(k, f[k]!);
    params.set("page", String(p));
    return `/documents?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Documentos" description="Controle de documentos, revisões e aprovações."
        actions={canCreate ? <DocumentFormDialog projects={projects} /> : undefined} />
      <Card>
        <DocumentFilters projects={projects} />
        {items.length === 0 ? (
          <EmptyState icon={FileText}
            title={filtered ? "Nenhum documento encontrado" : "Nenhum documento cadastrado"}
            description={filtered ? "Ajuste os filtros para ver outros resultados." : canCreate ? "Cadastre o primeiro documento e envie o arquivo da Rev. 00 para aprovação." : "Os documentos da sua empresa aparecerão aqui."} />
        ) : (
          <DocumentsTable items={items} />
        )}
        <Pagination total={total} page={f.page} pageSize={DOCUMENTS_PAGE_SIZE} href={href} noun="documento(s)" />
      </Card>
    </div>
  );
}
