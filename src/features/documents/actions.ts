"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { errorMessage, fail, ok, type ActionResult } from "@/lib/errors";
import { authorizeAction } from "@/server/auth/session";
import {
  cancelRevision,
  createDocument,
  createRevision,
  documentExists,
  getRevision,
  readUploadedFile,
  reviewRevision,
  setDocumentObsolete,
  signRevisionDownload,
  submitRevision,
  updateDocument,
} from "@/server/repositories/documents";
import { contentMatchesExtension, fileExtension, MAX_DOCUMENT_FILE_BYTES } from "./file-types";
import { createRevisionSchema, documentSchema, reasonSchema, reviewSchema } from "./schemas";

const uuid = z.uuid();

function refresh(documentId?: string) {
  revalidatePath("/documents");
  if (documentId) revalidatePath(`/documents/${documentId}`);
  revalidatePath("/dashboard");
}

export async function createDocumentAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await authorizeAction("documents.create");
    const parsed = documentSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", z.flattenError(parsed.error).fieldErrors);
    const id = await createDocument(await createClient(), ctx.organization.id, parsed.data);
    refresh();
    return ok({ id }, "Documento cadastrado. Envie o arquivo da primeira revisão.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function updateDocumentAction(id: string, input: unknown): Promise<ActionResult> {
  try {
    const ctx = await authorizeAction("documents.update");
    if (!uuid.safeParse(id).success) return fail("Documento inválido.");
    const parsed = documentSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", z.flattenError(parsed.error).fieldErrors);
    await updateDocument(await createClient(), ctx.organization.id, id, parsed.data);
    refresh(id);
    return ok(undefined, "Documento atualizado.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

/**
 * Registra a revisão após o upload direto do navegador ao Storage.
 * O servidor lê o arquivo enviado, confere a assinatura binária com a extensão
 * e calcula o SHA-256; o banco verifica dono, pasta, tipo e tamanho do objeto.
 */
export async function createRevisionAction(input: unknown): Promise<ActionResult<{ revisionNumber: number }>> {
  try {
    const ctx = await authorizeAction("documents.update");
    const parsed = createRevisionSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", z.flattenError(parsed.error).fieldErrors);
    const { documentId, storagePath, changeSummary, fileName } = parsed.data;
    const orgId = ctx.organization.id;

    if (!storagePath.startsWith(`${orgId}/${documentId}/`)) return fail("Arquivo inválido para este documento.");
    const supabase = await createClient();
    const doc = await documentExists(supabase, orgId, documentId);
    if (!doc) return fail("Documento não encontrado.");

    const ext = fileExtension(storagePath);
    if (!ext || fileExtension(fileName) !== ext) return fail("Tipo de arquivo não permitido.");
    const bytes = await readUploadedFile(supabase, storagePath);
    if (bytes.byteLength === 0) return fail("O arquivo enviado está vazio.");
    if (bytes.byteLength > MAX_DOCUMENT_FILE_BYTES) return fail("O arquivo deve ter no máximo 50 MB.");
    if (!contentMatchesExtension(ext, bytes.subarray(0, 64))) {
      return fail("O conteúdo do arquivo não corresponde à extensão informada.");
    }
    const checksum = createHash("sha256").update(bytes).digest("hex");

    const rev = await createRevision(supabase, orgId, { documentId, changeSummary, storagePath, fileName, checksum });
    refresh(documentId);
    return ok({ revisionNumber: rev.revision_number }, "Revisão registrada como rascunho.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

async function revisionInActiveOrg(revisionId: string, permission: "documents.update" | "documents.approve" | "documents.read") {
  const ctx = await authorizeAction(permission);
  const supabase = await createClient();
  const rev = await getRevision(supabase, ctx.organization.id, revisionId);
  return { supabase, rev };
}

export async function submitRevisionAction(revisionId: string): Promise<ActionResult> {
  try {
    if (!uuid.safeParse(revisionId).success) return fail("Revisão inválida.");
    const { supabase, rev } = await revisionInActiveOrg(revisionId, "documents.update");
    if (!rev) return fail("Revisão não encontrada.");
    await submitRevision(supabase, revisionId);
    refresh(rev.document_id);
    return ok(undefined, "Revisão enviada para análise. Os aprovadores foram notificados.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function reviewRevisionAction(input: unknown): Promise<ActionResult> {
  try {
    const parsed = reviewSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", z.flattenError(parsed.error).fieldErrors);
    const { supabase, rev } = await revisionInActiveOrg(parsed.data.revisionId, "documents.approve");
    if (!rev) return fail("Revisão não encontrada.");
    await reviewRevision(supabase, parsed.data.revisionId, parsed.data.approve, parsed.data.notes);
    refresh(rev.document_id);
    return ok(undefined, parsed.data.approve ? "Revisão aprovada e vigente." : "Revisão reprovada. O autor foi notificado.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function cancelRevisionAction(revisionId: string, reason: unknown): Promise<ActionResult> {
  try {
    if (!uuid.safeParse(revisionId).success) return fail("Revisão inválida.");
    const r = reasonSchema.safeParse(reason);
    if (!r.success) return fail(r.error.issues[0].message);
    // A RPC decide entre autor (documents.update) e aprovador (documents.approve).
    const { supabase, rev } = await revisionInActiveOrg(revisionId, "documents.read");
    if (!rev) return fail("Revisão não encontrada.");
    await cancelRevision(supabase, revisionId, r.data);
    refresh(rev.document_id);
    return ok(undefined, "Revisão cancelada. O registro permanece no histórico.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function obsoleteDocumentAction(documentId: string, reason: unknown): Promise<ActionResult> {
  try {
    const ctx = await authorizeAction("documents.approve");
    if (!uuid.safeParse(documentId).success) return fail("Documento inválido.");
    const r = reasonSchema.safeParse(reason);
    if (!r.success) return fail(r.error.issues[0].message);
    const supabase = await createClient();
    if (!(await documentExists(supabase, ctx.organization.id, documentId))) return fail("Documento não encontrado.");
    await setDocumentObsolete(supabase, documentId, r.data);
    refresh(documentId);
    return ok(undefined, "Documento marcado como obsoleto.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function downloadRevisionAction(revisionId: string): Promise<ActionResult<{ url: string }>> {
  try {
    if (!uuid.safeParse(revisionId).success) return fail("Revisão inválida.");
    const { supabase, rev } = await revisionInActiveOrg(revisionId, "documents.read");
    if (!rev?.storage_path) return fail("Arquivo não encontrado.");
    const url = await signRevisionDownload(supabase, { id: rev.id, storage_path: rev.storage_path, file_name: rev.file_name });
    return ok({ url });
  } catch (e) {
    return fail(errorMessage(e));
  }
}
