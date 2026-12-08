import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { AppError, toAppError } from "@/lib/errors";
import type { Database } from "@/types/database";
import type { ProjectValues } from "@/features/projects/schemas";

type ProjectStatus = Database["public"]["Enums"]["project_status"];

export const PROJECTS_PAGE_SIZE = 20;

const LIST_COLUMNS = "id, code, name, client_name, city, state, status, start_date, end_date, manager:profiles!projects_manager_id_fkey(id, full_name, email)";

export interface ProjectListItem {
  id: string;
  code: string;
  name: string;
  client_name: string | null;
  city: string | null;
  state: string | null;
  status: ProjectStatus;
  start_date: string | null;
  end_date: string | null;
  manager: { id: string; full_name: string; email: string } | null;
}

/** Escapa curingas e caracteres de sintaxe do filtro `or` do PostgREST. */
export function toIlikePattern(q: string): string {
  const cleaned = q.replace(/[,()*:"\\]/g, " ").replace(/[%_]/g, (m) => `\\${m}`).trim().slice(0, 80);
  return `%${cleaned}%`;
}

export async function listProjects(
  supabase: ServerSupabase,
  orgId: string,
  f: { q?: string; status?: ProjectStatus; page: number },
): Promise<{ items: ProjectListItem[]; total: number }> {
  let query = supabase.from("projects").select(LIST_COLUMNS, { count: "exact" }).eq("organization_id", orgId);
  if (f.status) query = query.eq("status", f.status);
  if (f.q) {
    const p = toIlikePattern(f.q);
    query = query.or(`name.ilike.${p},code.ilike.${p},client_name.ilike.${p},city.ilike.${p}`);
  }
  const from = (f.page - 1) * PROJECTS_PAGE_SIZE;
  const { data, error, count } = await query.order("created_at", { ascending: false }).range(from, from + PROJECTS_PAGE_SIZE - 1);
  if (error) throw toAppError(error, "projects.list");
  return { items: (data ?? []) as unknown as ProjectListItem[], total: count ?? 0 };
}

export interface ProjectDetail extends ProjectListItem {
  description: string | null;
  location: string | null;
  manager_id: string | null;
  created_at: string;
  updated_at: string;
  creator: { full_name: string; email: string } | null;
}

export async function getProject(supabase: ServerSupabase, orgId: string, id: string): Promise<ProjectDetail | null> {
  const { data, error } = await supabase
    .from("projects")
    .select(`${LIST_COLUMNS}, description, location, manager_id, created_at, updated_at, creator:profiles!projects_created_by_fkey(full_name, email)`)
    .eq("organization_id", orgId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw toAppError(error, "projects.get");
  return data as unknown as ProjectDetail | null;
}

export async function listProjectOptions(supabase: ServerSupabase, orgId: string) {
  const { data, error } = await supabase
    .from("projects")
    .select("id, code, name")
    .eq("organization_id", orgId)
    .order("code");
  if (error) throw toAppError(error, "projects.options");
  return data ?? [];
}

export async function createProject(supabase: ServerSupabase, orgId: string, values: ProjectValues): Promise<string> {
  const { data, error } = await supabase
    .from("projects")
    .insert({ organization_id: orgId, ...values })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") throw new AppError("Já existe uma obra com este código.", "conflict");
    throw toAppError(error, "projects.create");
  }
  return data.id;
}

export async function updateProject(supabase: ServerSupabase, orgId: string, id: string, values: ProjectValues) {
  const { data, error } = await supabase
    .from("projects")
    .update(values)
    .eq("organization_id", orgId)
    .eq("id", id)
    .select("id");
  if (error) {
    if (error.code === "23505") throw new AppError("Já existe uma obra com este código.", "conflict");
    throw toAppError(error, "projects.update");
  }
  if (!data?.length) throw new AppError("Obra não encontrada ou sem permissão para alterá-la.", "forbidden");
}

export async function deleteProject(supabase: ServerSupabase, orgId: string, id: string) {
  const { data, error } = await supabase.from("projects").delete().eq("organization_id", orgId).eq("id", id).select("id");
  if (error) {
    if (error.code === "23503") throw new AppError("A obra possui documentos vinculados e não pode ser excluída. Altere a situação para Cancelada ou Concluída.", "conflict");
    throw toAppError(error, "projects.delete");
  }
  if (!data?.length) throw new AppError("Obra não encontrada ou sem permissão para excluí-la.", "forbidden");
}
