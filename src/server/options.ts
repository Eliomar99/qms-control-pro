import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { listProjectOptions } from "@/server/repositories/projects";
export { managerOptions as memberOptions } from "@/features/projects/manager-options";

/** Obras da empresa no formato de opções de seleção. */
export async function projectOptions(supabase: ServerSupabase, orgId: string) {
  return (await listProjectOptions(supabase, orgId)).map((p) => ({ id: p.id, label: `${p.code} · ${p.name}` }));
}
