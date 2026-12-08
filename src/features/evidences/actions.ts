"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { errorMessage, fail, ok, type ActionResult } from "@/lib/errors";
import type { Permission } from "@/lib/roles";
import { authorizeAction } from "@/server/auth/session";
import { deleteEvidence, evidenceParentRoute, insertEvidence, readUploadedEvidence } from "@/server/repositories/evidences";
import { contentMatchesExtension } from "@/features/documents/file-types";
import { evidenceExtension, MAX_EVIDENCE_BYTES, type EvidenceKind } from "./file-types";
import { registerEvidenceSchema } from "./schemas";

const PERMISSION: Record<EvidenceKind, Permission> = {
  nc: "ncs.update",
  "inspection-item": "inspections.manage",
  "audit-finding": "quality_audits.manage",
};

/**
 * Registra uma evidência já enviada ao Storage pelo navegador.
 * O servidor confere a assinatura binária e calcula o SHA-256; o banco confere
 * pasta, autoria do upload, tipo, situação do registro e cota do plano.
 */
export async function registerEvidenceAction(input: unknown): Promise<ActionResult> {
  try {
    const parsed = registerEvidenceSchema.safeParse(input);
    if (!parsed.success) return fail("Dados inválidos.", z.flattenError(parsed.error).fieldErrors);
    const { kind, parentId, storagePath, fileName, caption } = parsed.data;
    const ctx = await authorizeAction(PERMISSION[kind]);
    const orgId = ctx.organization.id;
    if (!storagePath.startsWith(`${orgId}/${kind}/${parentId}/`)) return fail("Arquivo inválido para este registro.");

    const supabase = await createClient();
    const route = await evidenceParentRoute(supabase, orgId, kind, parentId);
    if (!route) return fail("Registro não encontrado.");

    const ext = evidenceExtension(storagePath);
    if (!ext || evidenceExtension(fileName) !== ext) return fail("Tipo de arquivo não permitido. Use JPG, PNG, WebP ou PDF.");
    const bytes = await readUploadedEvidence(supabase, storagePath);
    if (bytes.byteLength === 0) return fail("O arquivo enviado está vazio.");
    if (bytes.byteLength > MAX_EVIDENCE_BYTES) return fail("Cada arquivo deve ter no máximo 15 MB.");
    if (!contentMatchesExtension(ext, bytes.subarray(0, 64))) return fail("O conteúdo do arquivo não corresponde à extensão informada.");
    const checksum = createHash("sha256").update(bytes).digest("hex");

    await insertEvidence(supabase, orgId, { kind, parentId, storagePath, fileName, caption, checksum });
    revalidatePath(route);
    return ok(undefined, "Evidência anexada.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function deleteEvidenceAction(id: string): Promise<ActionResult> {
  try {
    if (!z.uuid().safeParse(id).success) return fail("Evidência inválida.");
    const ctx = await authorizeAction();
    const supabase = await createClient();
    const route = await deleteEvidence(supabase, ctx.organization.id, id);
    if (route) revalidatePath(route);
    return ok(undefined, "Evidência removida. O arquivo original permanece preservado no histórico.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}
