"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { errorMessage, fail, ok, type ActionResult } from "@/lib/errors";
import { authorizeAction } from "@/server/auth/session";
import {
  addTemplateItems, applyTemplate, createTemplate, deleteTemplate, deleteTemplateItem, listTemplates,
  moveTemplateItem, updateTemplate,
} from "@/server/repositories/checklist-templates";
import { inspectionRef } from "@/server/repositories/inspections";
import { itemSchema } from "@/features/inspections/schemas";
import { CHECKLIST_TEMPLATES, INSPECTION_TYPE_LABELS, type InspectionType } from "@/features/inspections/labels";
import { moveSchema, templateSchema } from "./schemas";

const uuid = z.uuid();

function refresh(id?: string) {
  revalidatePath("/checklist-templates");
  if (id) revalidatePath(`/checklist-templates/${id}`);
}

async function scoped() {
  const ctx = await authorizeAction("checklists.manage");
  return { ctx, supabase: await createClient(), orgId: ctx.organization.id };
}

export async function createTemplateAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    const parsed = templateSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", z.flattenError(parsed.error).fieldErrors);
    const { supabase, orgId } = await scoped();
    const id = await createTemplate(supabase, orgId, parsed.data);
    refresh();
    return ok({ id }, "Modelo criado. Adicione os itens do checklist.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function updateTemplateAction(id: string, input: unknown): Promise<ActionResult> {
  try {
    if (!uuid.safeParse(id).success) return fail("Modelo inválido.");
    const parsed = templateSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", z.flattenError(parsed.error).fieldErrors);
    const { supabase, orgId } = await scoped();
    await updateTemplate(supabase, orgId, id, parsed.data);
    refresh(id);
    return ok(undefined, "Modelo atualizado.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function deleteTemplateAction(id: string): Promise<ActionResult> {
  try {
    if (!uuid.safeParse(id).success) return fail("Modelo inválido.");
    const { supabase, orgId } = await scoped();
    await deleteTemplate(supabase, orgId, id);
    refresh();
    return ok(undefined, "Modelo excluído. Inspeções já montadas não são afetadas.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function addTemplateItemAction(templateId: string, input: unknown): Promise<ActionResult> {
  try {
    if (!uuid.safeParse(templateId).success) return fail("Modelo inválido.");
    const parsed = itemSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", z.flattenError(parsed.error).fieldErrors);
    const { supabase, orgId } = await scoped();
    await addTemplateItems(supabase, orgId, templateId, [{ description: parsed.data.description, criterion: parsed.data.criterion }]);
    refresh(templateId);
    return ok(undefined, "Item adicionado.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function deleteTemplateItemAction(itemId: string): Promise<ActionResult> {
  try {
    if (!uuid.safeParse(itemId).success) return fail("Item inválido.");
    const { supabase, orgId } = await scoped();
    refresh(await deleteTemplateItem(supabase, orgId, itemId));
    return ok(undefined, "Item removido.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function moveTemplateItemAction(input: unknown): Promise<ActionResult> {
  try {
    const parsed = moveSchema.safeParse(input);
    if (!parsed.success) return fail("Dados inválidos.");
    const { supabase, orgId } = await scoped();
    refresh(await moveTemplateItem(supabase, orgId, parsed.data.itemId, parsed.data.direction));
    return ok(undefined);
  } catch (e) {
    return fail(errorMessage(e));
  }
}

/** Cria modelos editáveis a partir dos checklists sugeridos (somente os que ainda não existem). */
export async function importSuggestedTemplatesAction(): Promise<ActionResult> {
  try {
    const { supabase, orgId } = await scoped();
    const existing = new Set((await listTemplates(supabase, orgId)).map((t) => t.name.trim().toLowerCase()));
    let created = 0;
    for (const [type, items] of Object.entries(CHECKLIST_TEMPLATES)) {
      const name = `${INSPECTION_TYPE_LABELS[type as InspectionType]} (sugerido)`;
      if (!items?.length || existing.has(name.toLowerCase())) continue;
      await createTemplate(supabase, orgId, { name, inspection_type: type as InspectionType, description: "Criado a partir do checklist sugerido. Ajuste à sua realidade.", is_active: true },
        items.map((i) => ({ description: i.description, criterion: i.criterion ?? null })));
      created += 1;
    }
    refresh();
    return ok(undefined, created ? `${created} modelo(s) criado(s) a partir dos checklists sugeridos.` : "Os modelos sugeridos já foram importados.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function applyTemplateAction(inspectionId: string, templateId: string): Promise<ActionResult> {
  try {
    if (!uuid.safeParse(inspectionId).success || !uuid.safeParse(templateId).success) return fail("Dados inválidos.");
    const ctx = await authorizeAction("inspections.manage");
    const supabase = await createClient();
    if (!(await inspectionRef(supabase, ctx.organization.id, inspectionId))) return fail("Inspeção não encontrada.");
    const n = await applyTemplate(supabase, inspectionId, templateId);
    revalidatePath(`/inspections/${inspectionId}`);
    return ok(undefined, `${n} ite${n === 1 ? "m adicionado" : "ns adicionados"} ao checklist.`);
  } catch (e) {
    return fail(errorMessage(e));
  }
}
