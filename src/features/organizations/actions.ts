"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { errorMessage, fail, ok, type ActionResult } from "@/lib/errors";
import { authorizeAction, requireUser } from "@/server/auth/session";
import { setActiveOrgCookie } from "@/server/auth/active-org";
import { createOrganization, getOrganization, updateOrganization } from "@/server/repositories/organizations";
import { listMyMemberships } from "@/server/repositories/memberships";
import { updateMyProfile } from "@/server/repositories/profiles";
import { logAppEvent } from "@/server/repositories/audit-events";
import { createOrganizationSchema, updateOrganizationSchema } from "./schemas";

export async function createOrganizationAction(input: unknown): Promise<ActionResult> {
  await requireUser();
  const parsed = createOrganizationSchema.safeParse(input);
  if (!parsed.success) return fail("Verifique os campos informados.", parsed.error.flatten().fieldErrors);

  let orgId: string;
  try {
    const supabase = await createClient();
    orgId = await createOrganization(supabase, parsed.data);
  } catch (e) {
    return fail(errorMessage(e));
  }
  await setActiveOrgCookie(orgId);
  redirect("/dashboard?welcome=1");
}

export async function selectOrganizationAction(orgId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!z.uuid().safeParse(orgId).success) return fail("Empresa inválida.");

  const supabase = await createClient();
  const memberships = await listMyMemberships(supabase, user.id);
  const target = memberships.find((m) => m.organization.id === orgId && m.status === "active");
  if (!target) return fail("Você não tem acesso a esta empresa.");

  await setActiveOrgCookie(orgId);
  await updateMyProfile(supabase, user.id, { last_organization_id: orgId }).catch((e) => console.error(e));
  await logAppEvent(supabase, orgId, "session.organization_selected");
  redirect("/dashboard");
}

export async function updateOrganizationAction(input: unknown): Promise<ActionResult> {
  try {
    const ctx = await authorizeAction("org.update");
    const parsed = updateOrganizationSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", parsed.error.flatten().fieldErrors);
    const supabase = await createClient();
    await updateOrganization(supabase, ctx.organization.id, parsed.data);
    revalidatePath("/", "layout");
    return ok(undefined, "Configurações salvas com sucesso.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

/**
 * O upload é feito pelo navegador diretamente no Storage (políticas RLS validam a pasta
 * da empresa). Aqui apenas registramos o caminho, validando que pertence ao tenant ativo.
 */
export async function updateLogoAction(path: string | null): Promise<ActionResult> {
  try {
    const ctx = await authorizeAction("org.update");
    if (path !== null && !new RegExp(`^${ctx.organization.id}/logo-[a-z0-9-]+\\.(png|jpg|jpeg|webp)$`).test(path)) {
      return fail("Arquivo inválido.");
    }
    const supabase = await createClient();
    const current = await getOrganization(supabase, ctx.organization.id);
    await updateOrganization(supabase, ctx.organization.id, { logo_path: path });
    if (current.logo_path && current.logo_path !== path) {
      await supabase.storage.from("organization-logos").remove([current.logo_path]);
    }
    revalidatePath("/", "layout");
    return ok(undefined, path ? "Logo atualizado." : "Logo removido.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}
