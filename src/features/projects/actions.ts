"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { errorMessage, fail, ok, type ActionResult } from "@/lib/errors";
import { authorizeAction } from "@/server/auth/session";
import { createProject, deleteProject, updateProject } from "@/server/repositories/projects";
import { projectSchema } from "./schemas";

export async function createProjectAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await authorizeAction("projects.create");
    const parsed = projectSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", z.flattenError(parsed.error).fieldErrors);
    const id = await createProject(await createClient(), ctx.organization.id, parsed.data);
    revalidatePath("/projects");
    return ok({ id }, "Obra cadastrada.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function updateProjectAction(id: string, input: unknown): Promise<ActionResult> {
  try {
    const ctx = await authorizeAction("projects.update");
    if (!z.uuid().safeParse(id).success) return fail("Obra inválida.");
    const parsed = projectSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", z.flattenError(parsed.error).fieldErrors);
    await updateProject(await createClient(), ctx.organization.id, id, parsed.data);
    revalidatePath("/projects");
    revalidatePath(`/projects/${id}`);
    return ok(undefined, "Obra atualizada.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function deleteProjectAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await authorizeAction("projects.delete");
    if (!z.uuid().safeParse(id).success) return fail("Obra inválida.");
    await deleteProject(await createClient(), ctx.organization.id, id);
  } catch (e) {
    return fail(errorMessage(e));
  }
  revalidatePath("/projects");
  redirect("/projects?deleted=1");
}
