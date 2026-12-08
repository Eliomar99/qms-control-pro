"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { errorMessage, fail, ok, type ActionResult } from "@/lib/errors";
import { authorizeAction } from "@/server/auth/session";
import { createNc, getNcOrgRef, transitionNc, updateNc } from "@/server/repositories/non-conformities";
import { ncCreateSchema, ncTransitionSchema, ncUpdateSchema } from "./schemas";

function refresh(id?: string) {
  revalidatePath("/non-conformities");
  if (id) revalidatePath(`/non-conformities/${id}`);
  revalidatePath("/dashboard");
}

export async function createNcAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await authorizeAction("ncs.create");
    const parsed = ncCreateSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", z.flattenError(parsed.error).fieldErrors);
    const id = await createNc(await createClient(), ctx.organization.id, parsed.data);
    refresh();
    return ok({ id }, "RNC registrada.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function updateNcAction(id: string, input: unknown): Promise<ActionResult> {
  try {
    const ctx = await authorizeAction("ncs.update");
    if (!z.uuid().safeParse(id).success) return fail("RNC inválida.");
    const parsed = ncUpdateSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", z.flattenError(parsed.error).fieldErrors);
    await updateNc(await createClient(), ctx.organization.id, id, parsed.data);
    refresh(id);
    return ok(undefined, "RNC atualizada.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

const TRANSITION_MESSAGES: Record<string, string> = {
  analysis: "RNC em análise de causa.",
  action_plan: "RNC em plano de ação.",
  verification: "RNC enviada para verificação de eficácia.",
  closed: "RNC encerrada.",
  canceled: "RNC cancelada.",
};

export async function transitionNcAction(input: unknown): Promise<ActionResult> {
  try {
    // A RPC aplica a permissão de cada etapa (tratar x encerrar) e a segregação de funções.
    const ctx = await authorizeAction("ncs.read");
    const parsed = ncTransitionSchema.safeParse(input);
    if (!parsed.success) return fail("Dados inválidos.");
    const supabase = await createClient();
    if (!(await getNcOrgRef(supabase, ctx.organization.id, parsed.data.id))) return fail("RNC não encontrada.");
    await transitionNc(supabase, parsed.data.id, parsed.data.to, parsed.data.notes);
    refresh(parsed.data.id);
    return ok(undefined, TRANSITION_MESSAGES[parsed.data.to] ?? "RNC atualizada.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}
