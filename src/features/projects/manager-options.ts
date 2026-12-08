import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { listOrgMembers } from "@/server/repositories/memberships";

/** Membros ativos que podem ser indicados como responsáveis pela obra. */
export async function managerOptions(supabase: ServerSupabase, orgId: string) {
  const members = await listOrgMembers(supabase, orgId);
  return members
    .filter((m) => m.status === "active")
    .map((m) => ({ id: m.user.id, label: m.user.full_name || m.user.email }))
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
}
