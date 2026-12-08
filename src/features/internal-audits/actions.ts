"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { errorMessage, fail, ok, type ActionResult } from "@/lib/errors";
import { reasonSchema } from "@/features/documents/schemas";
import { authorizeAction } from "@/server/auth/session";
import {
  addFinding, auditRef, cancelAudit, completeAudit, createAudit, deleteFinding, findingRef, startAudit, updateAudit,
} from "@/server/repositories/internal-audits";
import { auditSchema, findingSchema } from "./schemas";

const uuid = z.uuid();

function refresh(id?: string) {
  revalidatePath("/internal-audits");
  if (id) revalidatePath(`/internal-audits/${id}`);
  revalidatePath("/non-conformities");
  revalidatePath("/dashboard");
}

async function scoped(auditId: string) {
  const ctx = await authorizeAction("quality_audits.manage");
  if (!uuid.safeParse(auditId).success) return null;
  const supabase = await createClient();
  return (await auditRef(supabase, ctx.organization.id, auditId)) ? { ctx, supabase } : null;
}

export async function createAuditAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await authorizeAction("quality_audits.manage");
    const parsed = auditSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", z.flattenError(parsed.error).fieldErrors);
    const id = await createAudit(await createClient(), ctx.organization.id, parsed.data);
    refresh();
    return ok({ id }, "Auditoria planejada.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function updateAuditAction(id: string, input: unknown): Promise<ActionResult> {
  try {
    const s = await scoped(id);
    if (!s) return fail("Auditoria não encontrada.");
    const parsed = auditSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", z.flattenError(parsed.error).fieldErrors);
    await updateAudit(s.supabase, s.ctx.organization.id, id, parsed.data);
    refresh(id);
    return ok(undefined, "Auditoria atualizada.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function addFindingAction(auditId: string, input: unknown): Promise<ActionResult> {
  try {
    const s = await scoped(auditId);
    if (!s) return fail("Auditoria não encontrada.");
    const parsed = findingSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", z.flattenError(parsed.error).fieldErrors);
    await addFinding(s.supabase, s.ctx.organization.id, auditId, parsed.data);
    refresh(auditId);
    return ok(undefined, "Constatação registrada.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function deleteFindingAction(findingId: string): Promise<ActionResult> {
  try {
    const ctx = await authorizeAction("quality_audits.manage");
    if (!uuid.safeParse(findingId).success) return fail("Constatação inválida.");
    const supabase = await createClient();
    const ref = await findingRef(supabase, ctx.organization.id, findingId);
    if (!ref) return fail("Constatação não encontrada.");
    await deleteFinding(supabase, ctx.organization.id, findingId);
    refresh(ref.audit_id);
    return ok(undefined, "Constatação removida.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function startAuditAction(id: string): Promise<ActionResult> {
  try {
    const s = await scoped(id);
    if (!s) return fail("Auditoria não encontrada.");
    await startAudit(s.supabase, id);
    refresh(id);
    return ok(undefined, "Auditoria iniciada. Registre as constatações.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function completeAuditAction(id: string, summary: string): Promise<ActionResult> {
  try {
    const s = await scoped(id);
    if (!s) return fail("Auditoria não encontrada.");
    const r = z.string().trim().min(3, "Registre o resumo da auditoria.").max(4000, "Máximo de 4000 caracteres.").safeParse(summary);
    if (!r.success) return fail(r.error.issues[0].message);
    const { non_conformities_created: n } = await completeAudit(s.supabase, id, r.data);
    refresh(id);
    return ok(undefined, n ? `Auditoria concluída. ${n} RNC${n === 1 ? " gerada" : "s geradas"} automaticamente.` : "Auditoria concluída sem não conformidades.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function cancelAuditAction(id: string, reason: string): Promise<ActionResult> {
  try {
    const s = await scoped(id);
    if (!s) return fail("Auditoria não encontrada.");
    const r = reasonSchema.safeParse(reason);
    if (!r.success) return fail(r.error.issues[0].message);
    await cancelAudit(s.supabase, id, r.data);
    refresh(id);
    return ok(undefined, "Auditoria cancelada.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}
