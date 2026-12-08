"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { errorMessage, fail, ok, type ActionResult } from "@/lib/errors";
import { reasonSchema } from "@/features/documents/schemas";
import { authorizeAction } from "@/server/auth/session";
import {
  addItems, cancelInspection, completeInspection, createInspection, deleteItem, inspectionRef, itemRef,
  startInspection, updateInspection, updateItem,
} from "@/server/repositories/inspections";
import { CHECKLIST_TEMPLATES, type InspectionType } from "./labels";
import { inspectionSchema, inspectionUpdateSchema, itemResultSchema, itemSchema } from "./schemas";

const uuid = z.uuid();

function refresh(id?: string) {
  revalidatePath("/inspections");
  if (id) revalidatePath(`/inspections/${id}`);
  revalidatePath("/non-conformities");
  revalidatePath("/dashboard");
}

/** Toda operação é limitada a registros da empresa ativa (verificados sob RLS). */
async function scoped(inspectionId: string) {
  const ctx = await authorizeAction("inspections.manage");
  if (!uuid.safeParse(inspectionId).success) return null;
  const supabase = await createClient();
  const ref = await inspectionRef(supabase, ctx.organization.id, inspectionId);
  return ref ? { ctx, supabase, ref } : null;
}

export async function createInspectionAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await authorizeAction("inspections.manage");
    const parsed = inspectionSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", z.flattenError(parsed.error).fieldErrors);
    const id = await createInspection(await createClient(), ctx.organization.id, parsed.data);
    refresh();
    return ok({ id }, "Inspeção programada.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function updateInspectionAction(id: string, input: unknown): Promise<ActionResult> {
  try {
    const s = await scoped(id);
    if (!s) return fail("Inspeção não encontrada.");
    const parsed = inspectionUpdateSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", z.flattenError(parsed.error).fieldErrors);
    await updateInspection(s.supabase, s.ctx.organization.id, id, parsed.data);
    refresh(id);
    return ok(undefined, "Inspeção atualizada.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function addItemAction(inspectionId: string, input: unknown): Promise<ActionResult> {
  try {
    const s = await scoped(inspectionId);
    if (!s) return fail("Inspeção não encontrada.");
    const parsed = itemSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", z.flattenError(parsed.error).fieldErrors);
    await addItems(s.supabase, s.ctx.organization.id, inspectionId, [{ description: parsed.data.description, criterion: parsed.data.criterion }]);
    refresh(inspectionId);
    return ok(undefined, "Item adicionado.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function addTemplateItemsAction(inspectionId: string): Promise<ActionResult> {
  try {
    const s = await scoped(inspectionId);
    if (!s) return fail("Inspeção não encontrada.");
    const template = CHECKLIST_TEMPLATES[s.ref.inspection_type as InspectionType];
    if (!template?.length) return fail("Não há checklist sugerido para este tipo de inspeção.");
    await addItems(s.supabase, s.ctx.organization.id, inspectionId, template.map((t) => ({ description: t.description, criterion: t.criterion ?? null })));
    refresh(inspectionId);
    return ok(undefined, `${template.length} itens adicionados ao checklist.`);
  } catch (e) {
    return fail(errorMessage(e));
  }
}

async function scopedItem(itemId: string) {
  const ctx = await authorizeAction("inspections.manage");
  if (!uuid.safeParse(itemId).success) return null;
  const supabase = await createClient();
  const ref = await itemRef(supabase, ctx.organization.id, itemId);
  return ref ? { ctx, supabase, ref } : null;
}

export async function setItemResultAction(input: unknown): Promise<ActionResult> {
  try {
    const parsed = itemResultSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0].message, z.flattenError(parsed.error).fieldErrors);
    const s = await scopedItem(parsed.data.itemId);
    if (!s) return fail("Item não encontrado.");
    await updateItem(s.supabase, s.ctx.organization.id, parsed.data.itemId, { result: parsed.data.result, notes: parsed.data.notes });
    refresh(s.ref.inspection_id);
    return ok(undefined, "Resultado registrado.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function deleteItemAction(itemId: string): Promise<ActionResult> {
  try {
    const s = await scopedItem(itemId);
    if (!s) return fail("Item não encontrado.");
    await deleteItem(s.supabase, s.ctx.organization.id, itemId);
    refresh(s.ref.inspection_id);
    return ok(undefined, "Item removido.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function startInspectionAction(id: string): Promise<ActionResult> {
  try {
    const s = await scoped(id);
    if (!s) return fail("Inspeção não encontrada.");
    await startInspection(s.supabase, id);
    refresh(id);
    return ok(undefined, "Inspeção iniciada. Registre o resultado de cada item.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function completeInspectionAction(id: string, conclusion: string): Promise<ActionResult> {
  try {
    const s = await scoped(id);
    if (!s) return fail("Inspeção não encontrada.");
    const c = z.string().trim().max(4000, "Máximo de 4000 caracteres.").safeParse(conclusion);
    if (!c.success) return fail(c.error.issues[0].message);
    const r = await completeInspection(s.supabase, id, c.data);
    refresh(id);
    const ncs = r.non_conformities_created;
    return ok(undefined, r.result === "approved"
      ? "Inspeção concluída e aprovada."
      : `Inspeção concluída e reprovada. ${ncs} RNC${ncs === 1 ? " gerada" : "s geradas"} automaticamente.`);
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function cancelInspectionAction(id: string, reason: string): Promise<ActionResult> {
  try {
    const s = await scoped(id);
    if (!s) return fail("Inspeção não encontrada.");
    const r = reasonSchema.safeParse(reason);
    if (!r.success) return fail(r.error.issues[0].message);
    await cancelInspection(s.supabase, id, r.data);
    refresh(id);
    return ok(undefined, "Inspeção cancelada.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}
