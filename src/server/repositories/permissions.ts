import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { toAppError } from "@/lib/errors";
import type { OrgRole, Permission } from "@/lib/roles";

export async function getMyPermissions(supabase: ServerSupabase, orgId: string): Promise<Permission[]> {
  const { data, error } = await supabase.rpc("get_my_permissions", { p_org: orgId });
  if (error) throw toAppError(error, "permissions.mine");
  return (data ?? []) as Permission[];
}

export interface PermissionMatrix {
  permissions: { key: Permission; module: string; description: string }[];
  grants: Record<OrgRole, Set<Permission>>;
}

export async function getPermissionMatrix(supabase: ServerSupabase): Promise<PermissionMatrix> {
  const [perms, grants] = await Promise.all([
    supabase.from("permissions").select("key, module, description").order("key"),
    supabase.from("role_permissions").select("role, permission"),
  ]);
  if (perms.error) throw toAppError(perms.error, "permissions.catalog");
  if (grants.error) throw toAppError(grants.error, "permissions.grants");
  const map = { owner: new Set(), admin: new Set(), quality_manager: new Set(), editor: new Set(), viewer: new Set() } as Record<OrgRole, Set<Permission>>;
  for (const g of grants.data ?? []) map[g.role].add(g.permission as Permission);
  return { permissions: (perms.data ?? []) as PermissionMatrix["permissions"], grants: map };
}
