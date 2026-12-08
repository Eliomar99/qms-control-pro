import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { AppError, toAppError } from "@/lib/errors";
import type { Database } from "@/types/database";
import type { InspectionUpdateValues, InspectionValues } from "@/features/inspections/schemas";
import { toIlikePattern } from "./projects";

type Enums = Database["public"]["Enums"];
type Person = { id: string; full_name: string; email: string } | null;

export const INSPECTIONS_PAGE_SIZE = 20;
const PERSON = "id, full_name, email";
const PROJECT = "project:projects!inspections_project_id_organization_id_fkey(id, code, name)";

export interface InspectionListItem {
  id: string;
  code: string;
  title: string;
  inspection_type: string;
  status: Enums["inspection_status"];
  result: Enums["inspection_result"] | null;
  scheduled_date: string;
  project: { id: string; code: string; name: string } | null;
  inspector: Person;
}

export async function listInspections(
  supabase: ServerSupabase,
  orgId: string,
  f: { q?: string; status?: Enums["inspection_status"]; type?: string; project?: string; page: number },
): Promise<{ items: InspectionListItem[]; total: number }> {
  let query = supabase
    .from("inspections")
    .select(`id, code, title, inspection_type, status, result, scheduled_date, ${PROJECT}, inspector:profiles!inspections_inspector_id_fkey(${PERSON})`, { count: "exact" })
    .eq("organization_id", orgId);
  if (f.status) query = query.eq("status", f.status);
  if (f.type) query = query.eq("inspection_type", f.type);
  if (f.project) query = query.eq("project_id", f.project);
  if (f.q) {
    const p = toIlikePattern(f.q);
    query = query.or(`title.ilike.${p},code.ilike.${p}`);
  }
  const from = (f.page - 1) * INSPECTIONS_PAGE_SIZE;
  const { data, error, count } = await query.order("scheduled_date", { ascending: false }).order("created_at", { ascending: false }).range(from, from + INSPECTIONS_PAGE_SIZE - 1);
  if (error) throw toAppError(error, "inspections.list");
  return { items: (data ?? []) as unknown as InspectionListItem[], total: count ?? 0 };
}

export interface InspectionItem {
  id: string;
  position: number;
  description: string;
  criterion: string | null;
  result: Enums["inspection_item_result"];
  notes: string | null;
  nc: { id: string; code: string } | null;
}

export interface InspectionDetail extends InspectionListItem {
  notes: string | null;
  conclusion: string | null;
  inspector_id: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  creator: Person;
  items: InspectionItem[];
}

export async function getInspection(supabase: ServerSupabase, orgId: string, id: string): Promise<InspectionDetail | null> {
  const { data, error } = await supabase
    .from("inspections")
    .select(`id, code, title, inspection_type, status, result, scheduled_date, notes, conclusion, inspector_id, started_at, completed_at, created_at,
             ${PROJECT},
             inspector:profiles!inspections_inspector_id_fkey(${PERSON}),
             creator:profiles!inspections_created_by_fkey(${PERSON}),
             items:inspection_items!inspection_items_inspection_id_organization_id_fkey(id, position, description, criterion, result, notes,
               nc:non_conformities!inspection_items_non_conformity_id_organization_id_fkey(id, code))`)
    .eq("organization_id", orgId)
    .eq("id", id)
    .order("position", { referencedTable: "items" })
    .order("created_at", { referencedTable: "items" })
    .maybeSingle();
  if (error) throw toAppError(error, "inspections.get");
  return data as unknown as InspectionDetail | null;
}

export async function createInspection(supabase: ServerSupabase, orgId: string, values: InspectionValues): Promise<string> {
  const { data, error } = await supabase.from("inspections").insert({ organization_id: orgId, ...values }).select("id").single();
  if (error) throw toAppError(error, "inspections.create");
  return data.id;
}

export async function updateInspection(supabase: ServerSupabase, orgId: string, id: string, values: InspectionUpdateValues) {
  const { data, error } = await supabase.from("inspections").update(values).eq("organization_id", orgId).eq("id", id).select("id");
  if (error) throw toAppError(error, "inspections.update");
  if (!data?.length) throw new AppError("Inspeção não encontrada ou sem permissão para alterá-la.", "forbidden");
}

export async function inspectionRef(supabase: ServerSupabase, orgId: string, id: string) {
  const { data, error } = await supabase.from("inspections").select("id, status, inspection_type").eq("organization_id", orgId).eq("id", id).maybeSingle();
  if (error) throw toAppError(error, "inspections.ref");
  return data;
}

export async function itemRef(supabase: ServerSupabase, orgId: string, id: string) {
  const { data, error } = await supabase.from("inspection_items").select("id, inspection_id").eq("organization_id", orgId).eq("id", id).maybeSingle();
  if (error) throw toAppError(error, "inspections.itemRef");
  return data;
}

export async function addItems(supabase: ServerSupabase, orgId: string, inspectionId: string, items: { description: string; criterion: string | null }[]) {
  const { count } = await supabase.from("inspection_items").select("id", { count: "exact", head: true }).eq("inspection_id", inspectionId);
  const start = (count ?? 0) + 1;
  const rows = items.map((it, i) => ({ organization_id: orgId, inspection_id: inspectionId, position: start + i, ...it }));
  const { error } = await supabase.from("inspection_items").insert(rows);
  if (error) throw toAppError(error, "inspections.addItems");
}

export async function updateItem(supabase: ServerSupabase, orgId: string, id: string, values: { result?: Enums["inspection_item_result"]; notes?: string | null }) {
  const { data, error } = await supabase.from("inspection_items").update(values).eq("organization_id", orgId).eq("id", id).select("id");
  if (error) throw toAppError(error, "inspections.updateItem");
  if (!data?.length) throw new AppError("Item não encontrado ou sem permissão.", "forbidden");
}

export async function deleteItem(supabase: ServerSupabase, orgId: string, id: string) {
  const { data, error } = await supabase.from("inspection_items").delete().eq("organization_id", orgId).eq("id", id).select("id");
  if (error) throw toAppError(error, "inspections.deleteItem");
  if (!data?.length) throw new AppError("Item não encontrado ou sem permissão.", "forbidden");
}

export async function startInspection(supabase: ServerSupabase, id: string) {
  const { error } = await supabase.rpc("start_inspection", { p_id: id });
  if (error) throw toAppError(error, "inspections.start");
}

export async function completeInspection(supabase: ServerSupabase, id: string, conclusion?: string) {
  const { data, error } = await supabase.rpc("complete_inspection", { p_id: id, p_conclusion: conclusion || undefined });
  if (error) throw toAppError(error, "inspections.complete");
  return data as { result: Enums["inspection_result"]; non_conformities_created: number };
}

export async function cancelInspection(supabase: ServerSupabase, id: string, reason: string) {
  const { error } = await supabase.rpc("cancel_inspection", { p_id: id, p_reason: reason });
  if (error) throw toAppError(error, "inspections.cancel");
}
