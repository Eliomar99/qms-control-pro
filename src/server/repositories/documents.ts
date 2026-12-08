import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { AppError, toAppError } from "@/lib/errors";
import type { Database } from "@/types/database";
import type { DocumentValues } from "@/features/documents/schemas";
import { toIlikePattern } from "./projects";

type Enums = Database["public"]["Enums"];

export const DOCUMENTS_PAGE_SIZE = 20;

const PERSON = "id, full_name, email";

export interface DocumentListItem {
  id: string;
  code: string;
  title: string;
  document_type: string;
  status: Enums["document_status"];
  updated_at: string;
  project: { id: string; code: string; name: string } | null;
  current_revision: { revision_number: number } | null;
}

export async function listDocuments(
  supabase: ServerSupabase,
  orgId: string,
  f: { q?: string; status?: Enums["document_status"]; type?: string; project?: string; page: number },
): Promise<{ items: DocumentListItem[]; total: number }> {
  let query = supabase
    .from("documents")
    .select(
      "id, code, title, document_type, status, updated_at, project:projects(id, code, name), current_revision:document_revisions!documents_current_revision_fk(revision_number)",
      { count: "exact" },
    )
    .eq("organization_id", orgId);
  if (f.status) query = query.eq("status", f.status);
  if (f.type) query = query.eq("document_type", f.type);
  if (f.project) query = query.eq("project_id", f.project);
  if (f.q) {
    const p = toIlikePattern(f.q);
    query = query.or(`title.ilike.${p},code.ilike.${p}`);
  }
  const from = (f.page - 1) * DOCUMENTS_PAGE_SIZE;
  const { data, error, count } = await query.order("updated_at", { ascending: false }).range(from, from + DOCUMENTS_PAGE_SIZE - 1);
  if (error) throw toAppError(error, "documents.list");
  return { items: (data ?? []) as unknown as DocumentListItem[], total: count ?? 0 };
}

type Person = { id: string; full_name: string; email: string } | null;

export interface RevisionItem {
  id: string;
  revision_number: number;
  change_summary: string;
  storage_path: string | null;
  file_name: string | null;
  mime_type: string | null;
  file_size_bytes: number | null;
  checksum_sha256: string | null;
  status: Enums["revision_status"];
  created_at: string;
  submitted_at: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
  created_by: string | null;
  author: Person;
  reviewer: Person;
}

export interface DocumentDetail {
  id: string;
  code: string;
  title: string;
  description: string | null;
  document_type: string;
  status: Enums["document_status"];
  project_id: string | null;
  current_revision_id: string | null;
  created_at: string;
  updated_at: string;
  project: { id: string; code: string; name: string } | null;
  creator: Person;
  revisions: RevisionItem[];
}

export async function getDocument(supabase: ServerSupabase, orgId: string, id: string): Promise<DocumentDetail | null> {
  const { data, error } = await supabase
    .from("documents")
    .select(
      `id, code, title, description, document_type, status, project_id, current_revision_id, created_at, updated_at,
       project:projects(id, code, name),
       creator:profiles!documents_created_by_fkey(${PERSON}),
       revisions:document_revisions!document_revisions_document_id_organization_id_fkey(
         id, revision_number, change_summary, storage_path, file_name, mime_type, file_size_bytes, checksum_sha256,
         status, created_at, submitted_at, reviewed_at, review_notes, created_by,
         author:profiles!document_revisions_created_by_fkey(${PERSON}),
         reviewer:profiles!document_revisions_reviewed_by_fkey(${PERSON}))`,
    )
    .eq("organization_id", orgId)
    .eq("id", id)
    .order("revision_number", { referencedTable: "revisions", ascending: false })
    .maybeSingle();
  if (error) throw toAppError(error, "documents.get");
  return data as unknown as DocumentDetail | null;
}

export async function documentExists(supabase: ServerSupabase, orgId: string, id: string) {
  const { data, error } = await supabase.from("documents").select("id, status").eq("organization_id", orgId).eq("id", id).maybeSingle();
  if (error) throw toAppError(error, "documents.exists");
  return data;
}

function conflict(error: { code?: string } | null, context: string): never {
  if (error?.code === "23505") throw new AppError("Já existe um documento com este código.", "conflict");
  throw toAppError(error as never, context);
}

export async function createDocument(supabase: ServerSupabase, orgId: string, values: DocumentValues): Promise<string> {
  const { data, error } = await supabase.from("documents").insert({ organization_id: orgId, ...values }).select("id").single();
  if (error) conflict(error, "documents.create");
  return data.id;
}

export async function updateDocument(supabase: ServerSupabase, orgId: string, id: string, values: DocumentValues) {
  const { data, error } = await supabase.from("documents").update(values).eq("organization_id", orgId).eq("id", id).select("id");
  if (error) conflict(error, "documents.update");
  if (!data?.length) throw new AppError("Documento não encontrado ou sem permissão para alterá-lo.", "forbidden");
}

export async function createRevision(
  supabase: ServerSupabase,
  orgId: string,
  input: { documentId: string; changeSummary: string; storagePath: string; fileName: string; checksum: string },
) {
  const { data, error } = await supabase
    .from("document_revisions")
    .insert({
      organization_id: orgId,
      document_id: input.documentId,
      change_summary: input.changeSummary,
      storage_path: input.storagePath,
      file_name: input.fileName,
      checksum_sha256: input.checksum,
    })
    .select("id, revision_number")
    .single();
  if (error) throw toAppError(error, "documents.createRevision");
  return data;
}

/** Revisão da empresa ativa (sob RLS) — usada para validar ações antes das RPCs. */
export async function getRevision(supabase: ServerSupabase, orgId: string, id: string) {
  const { data, error } = await supabase
    .from("document_revisions")
    .select("id, document_id, storage_path, file_name, status")
    .eq("organization_id", orgId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw toAppError(error, "documents.getRevision");
  return data;
}

export async function submitRevision(supabase: ServerSupabase, revisionId: string) {
  const { error } = await supabase.rpc("submit_revision_for_review", { p_revision_id: revisionId });
  if (error) throw toAppError(error, "documents.submit");
}

export async function reviewRevision(supabase: ServerSupabase, revisionId: string, approve: boolean, notes?: string) {
  const { error } = await supabase.rpc("review_document_revision", { p_revision_id: revisionId, p_approve: approve, p_notes: notes ?? undefined });
  if (error) throw toAppError(error, "documents.review");
}

export async function cancelRevision(supabase: ServerSupabase, revisionId: string, reason: string) {
  const { error } = await supabase.rpc("cancel_document_revision", { p_revision_id: revisionId, p_reason: reason });
  if (error) throw toAppError(error, "documents.cancel");
}

export async function setDocumentObsolete(supabase: ServerSupabase, documentId: string, reason: string) {
  const { error } = await supabase.rpc("set_document_obsolete", { p_document_id: documentId, p_reason: reason });
  if (error) throw toAppError(error, "documents.obsolete");
}

/** Registra o download na auditoria e só então emite uma URL assinada de curta duração. */
export async function signRevisionDownload(supabase: ServerSupabase, revision: { id: string; storage_path: string; file_name: string | null }) {
  const { error } = await supabase.rpc("log_document_download", { p_revision_id: revision.id });
  if (error) throw toAppError(error, "documents.logDownload");
  const { data, error: signError } = await supabase.storage
    .from("documents")
    .createSignedUrl(revision.storage_path, 60, { download: revision.file_name ?? true });
  if (signError || !data) throw toAppError(signError, "documents.sign");
  return data.signedUrl;
}

/** Lê o objeto enviado (sob RLS do Storage) para verificação de conteúdo e checksum. */
export async function readUploadedFile(supabase: ServerSupabase, path: string): Promise<Uint8Array> {
  const { data, error } = await supabase.storage.from("documents").download(path);
  if (error || !data) throw new AppError("Arquivo não encontrado no armazenamento. Envie o arquivo novamente.", "not_found");
  return new Uint8Array(await data.arrayBuffer());
}

export async function countProjectDocuments(supabase: ServerSupabase, orgId: string, projectId: string) {
  const { count, error } = await supabase
    .from("documents")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", orgId)
    .eq("project_id", projectId);
  if (error) throw toAppError(error, "documents.countByProject");
  return count ?? 0;
}
