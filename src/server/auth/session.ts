import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { OrgRole, Permission } from "@/lib/roles";
import { AppError } from "@/lib/errors";
import { listMyMemberships, type MyMembership } from "@/server/repositories/memberships";
import { getMyPermissions } from "@/server/repositories/permissions";

export const ACTIVE_ORG_COOKIE = "qms_active_org";

/** Usuário autenticado validado no servidor do Auth (não confia apenas no cookie). */
export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
});

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export interface OrgContext {
  userId: string;
  email: string;
  organization: MyMembership["organization"];
  membershipId: string;
  role: OrgRole;
  permissions: Set<Permission>;
  memberships: MyMembership[];
}

/**
 * Resolve a empresa ativa: cookie → última usada → primeira disponível.
 * A validação de vínculo é feita com consulta sob RLS (nunca confia no cookie).
 */
export const getOrgContext = cache(async (): Promise<OrgContext | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const memberships = await listMyMemberships(supabase, user.id);
  const active = memberships.filter((m) => m.status === "active");
  if (active.length === 0) return null;

  const cookieOrg = (await cookies()).get(ACTIVE_ORG_COOKIE)?.value;
  const { data: profile } = await supabase.from("profiles").select("last_organization_id").eq("id", user.id).single();

  const chosen =
    active.find((m) => m.organization.id === cookieOrg) ??
    active.find((m) => m.organization.id === profile?.last_organization_id) ??
    active[0];

  const permissions = await getMyPermissions(supabase, chosen.organization.id);

  return {
    userId: user.id,
    email: user.email ?? "",
    organization: chosen.organization,
    membershipId: chosen.id,
    role: chosen.role,
    permissions: new Set(permissions),
    memberships: active,
  };
});

/** Para páginas: exige login e empresa; redireciona para onboarding se necessário. */
export async function requireOrgContext(): Promise<OrgContext> {
  await requireUser();
  const ctx = await getOrgContext();
  if (!ctx) redirect("/onboarding");
  return ctx;
}

/** Para páginas: exige permissão específica (o RLS continua sendo a barreira final). */
export async function requirePagePermission(permission: Permission): Promise<OrgContext> {
  const ctx = await requireOrgContext();
  if (!ctx.permissions.has(permission)) redirect("/dashboard?denied=1");
  return ctx;
}

/** Para Server Actions: lança AppError em vez de redirecionar. */
export async function authorizeAction(permission?: Permission): Promise<OrgContext> {
  const user = await getCurrentUser();
  if (!user) throw new AppError("Sua sessão expirou. Entre novamente.", "forbidden");
  const ctx = await getOrgContext();
  if (!ctx) throw new AppError("Selecione uma empresa para continuar.", "forbidden");
  if (permission && !ctx.permissions.has(permission)) {
    throw new AppError("Você não tem permissão para esta operação.", "forbidden");
  }
  return ctx;
}

export function can(ctx: OrgContext, permission: Permission) {
  return ctx.permissions.has(permission);
}
