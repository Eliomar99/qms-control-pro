"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { errorMessage, fail, ok, type ActionResult } from "@/lib/errors";
import { authorizeAction, requireUser } from "@/server/auth/session";
import { setActiveOrgCookie, clearActiveOrgCookie } from "@/server/auth/active-org";
import { acceptInvitation, createInvitation, revokeInvitation } from "@/server/repositories/invitations";
import { leaveOrganization, removeMember, setMemberStatus, updateMemberRole } from "@/server/repositories/memberships";
import { redirect } from "next/navigation";
import { z } from "zod";
import { inviteSchema, memberIdSchema, setStatusSchema, updateRoleSchema, type InviteInput } from "./schemas";

export async function inviteMemberAction(input: InviteInput): Promise<ActionResult<{ link: string; expiresAt: string }>> {
  try {
    const ctx = await authorizeAction("members.invite");
    const parsed = inviteSchema.safeParse(input);
    if (!parsed.success) return fail("Verifique os campos informados.", parsed.error.flatten().fieldErrors);
    const supabase = await createClient();
    const inv = await createInvitation(supabase, ctx.organization.id, parsed.data.email, parsed.data.role);
    revalidatePath("/members");
    return ok(
      { link: `${publicEnv.NEXT_PUBLIC_SITE_URL}/invite/${inv.token}`, expiresAt: inv.expires_at },
      "Convite criado. Envie o link ao convidado.",
    );
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function revokeInvitationAction(invitationId: string): Promise<ActionResult> {
  try {
    await authorizeAction("members.invite");
    if (!z.uuid().safeParse(invitationId).success) return fail("Convite inválido.");
    await revokeInvitation(await createClient(), invitationId);
    revalidatePath("/members");
    return ok(undefined, "Convite revogado.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function updateMemberRoleAction(input: { membershipId: string; role: string }): Promise<ActionResult> {
  try {
    await authorizeAction("members.manage");
    const parsed = updateRoleSchema.safeParse(input);
    if (!parsed.success) return fail("Dados inválidos.");
    await updateMemberRole(await createClient(), parsed.data.membershipId, parsed.data.role);
    revalidatePath("/members");
    return ok(undefined, "Perfil atualizado.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function setMemberStatusAction(input: { membershipId: string; status: string }): Promise<ActionResult> {
  try {
    await authorizeAction("members.manage");
    const parsed = setStatusSchema.safeParse(input);
    if (!parsed.success) return fail("Dados inválidos.");
    await setMemberStatus(await createClient(), parsed.data.membershipId, parsed.data.status);
    revalidatePath("/members");
    return ok(undefined, parsed.data.status === "suspended" ? "Usuário suspenso." : "Usuário reativado.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function removeMemberAction(input: { membershipId: string }): Promise<ActionResult> {
  try {
    await authorizeAction("members.manage");
    const parsed = memberIdSchema.safeParse(input);
    if (!parsed.success) return fail("Dados inválidos.");
    await removeMember(await createClient(), parsed.data.membershipId);
    revalidatePath("/members");
    return ok(undefined, "Usuário removido da empresa.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function acceptInvitationAction(token: string): Promise<ActionResult> {
  await requireUser();
  if (!/^[a-f0-9]{64}$/.test(token)) return fail("Convite inválido.");
  let orgId: string;
  try {
    orgId = await acceptInvitation(await createClient(), token);
  } catch (e) {
    return fail(errorMessage(e));
  }
  await setActiveOrgCookie(orgId);
  redirect("/dashboard?joined=1");
}

export async function leaveOrganizationAction(orgId: string): Promise<ActionResult> {
  await requireUser();
  if (!z.uuid().safeParse(orgId).success) return fail("Empresa inválida.");
  try {
    await leaveOrganization(await createClient(), orgId);
  } catch (e) {
    return fail(errorMessage(e));
  }
  await clearActiveOrgCookie();
  redirect("/select-organization");
}
