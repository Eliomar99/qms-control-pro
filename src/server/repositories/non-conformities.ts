import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { AppError, toAppError } from "@/lib/errors";
import type { Database } from "@/types/database";
import type { NcCreateValues, NcUpdateValues } from "@/features/non-conformities/schemas";
import { toIlikePattern } from "./projects";

type Enums = Database["public"]["Enums"];
type Person = { id: string; full_name: string; email: string } | null;

export const NCS_PAGE_SIZE = 20;
const PERSON = "id, full_name, email";

export interface NcListItem {
  id: string;
  code: string;
  title: string;
  status: Enums["nc_status"];
  severity: Enums["nc_severity"];
  origin: Enums["nc_origin"];
  detected_at: string;
  due_date: string | null;
  project: { id: string; code: string; name: string } | null;
  responsible: Person;
}

export interface NcFilters {
  q?: string;
  status?: Enums["nc_status"] | "pending";
  severity?: Enums["nc_severity"];
  origin?: Enums["nc_origin"];
  project?: string;
  responsible?: string;
  inspection?: string;
  audit?: string;
  page: number;
}

export async function listNcs(supabase: ServerSupabase, orgId: string, f: NcFilters): Promise<{ items: NcListItem[]; total: number }> {
  let query = supabase
    .from("non_conformities")
    .select(`id, code, title, status, severity, origin, detected_at, due_date, project:projects!non_conformities_project_id_organization_id_fkey(id, code, name),
             responsible:profiles!non_conformities_responsible_id_fkey(${PERSON})`, { count: "exact" })
    .eq("organization_id", orgId);
  if (f.status === "pending") query = query.not("status", "in", "(closed,canceled)");
  else if (f.status) query = query.eq("status", f.status);
  if (f.severity) query = query.eq("severity", f.severity);
  if (f.origin) query = query.eq("origin", f.origin);
  if (f.project) query = query.eq("project_id", f.project);
  if (f.responsible) query = query.eq("responsible_id", f.responsible);
  if (f.inspection) query = query.eq("inspection_id", f.inspection);
  if (f.audit) query = query.eq("audit_id", f.audit);
  if (f.q) {
    const p = toIlikePattern(f.q);
    query = query.or(`title.ilike.${p},code.ilike.${p}`);
  }
  const from = (f.page - 1) * NCS_PAGE_SIZE;
  const { data, error, count } = await query.order("created_at", { ascending: false }).range(from, from + NCS_PAGE_SIZE - 1);
  if (error) throw toAppError(error, "ncs.list");
  return { items: (data ?? []) as unknown as NcListItem[], total: count ?? 0 };
}

export interface NcEvent {
  id: number;
  from_status: Enums["nc_status"] | null;
  to_status: Enums["nc_status"];
  notes: string | null;
  created_at: string;
  actor: Person;
}

export interface NcDetail extends NcListItem {
  description: string;
  project_id: string | null;
  responsible_id: string | null;
  immediate_action: string | null;
  root_cause: string | null;
  corrective_action: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
  creator: Person;
  closer: Person;
  inspection: { id: string; code: string; title: string } | null;
  audit: { id: string; code: string; title: string } | null;
  events: NcEvent[];
}

export async function getNc(supabase: ServerSupabase, orgId: string, id: string): Promise<NcDetail | null> {
  const { data, error } = await supabase
    .from("non_conformities")
    .select(`id, code, title, description, status, severity, origin, detected_at, due_date, project_id, responsible_id,
             immediate_action, root_cause, corrective_action, closed_at, created_at, updated_at,
             project:projects!non_conformities_project_id_organization_id_fkey(id, code, name),
             responsible:profiles!non_conformities_responsible_id_fkey(${PERSON}),
             creator:profiles!non_conformities_created_by_fkey(${PERSON}),
             closer:profiles!non_conformities_closed_by_fkey(${PERSON}),
             inspection:inspections!non_conformities_inspection_id_organization_id_fkey(id, code, title),
             audit:quality_audits!non_conformities_audit_id_organization_id_fkey(id, code, title),
             events:non_conformity_events(id, from_status, to_status, notes, created_at, actor:profiles(${PERSON}))`)
    .eq("organization_id", orgId)
    .eq("id", id)
    .order("id", { referencedTable: "events", ascending: true })
    .maybeSingle();
  if (error) throw toAppError(error, "ncs.get");
  return data as unknown as NcDetail | null;
}

export async function createNc(supabase: ServerSupabase, orgId: string, values: NcCreateValues): Promise<string> {
  const { data, error } = await supabase.from("non_conformities").insert({ organization_id: orgId, ...values }).select("id").single();
  if (error) throw toAppError(error, "ncs.create");
  return data.id;
}

export async function updateNc(supabase: ServerSupabase, orgId: string, id: string, values: NcUpdateValues) {
  const { data, error } = await supabase.from("non_conformities").update(values).eq("organization_id", orgId).eq("id", id).select("id");
  if (error) throw toAppError(error, "ncs.update");
  if (!data?.length) throw new AppError("RNC não encontrada ou sem permissão para alterá-la.", "forbidden");
}

export async function getNcOrgRef(supabase: ServerSupabase, orgId: string, id: string) {
  const { data, error } = await supabase.from("non_conformities").select("id").eq("organization_id", orgId).eq("id", id).maybeSingle();
  if (error) throw toAppError(error, "ncs.ref");
  return data;
}

export async function transitionNc(supabase: ServerSupabase, id: string, to: Enums["nc_status"], notes?: string) {
  const { error } = await supabase.rpc("transition_non_conformity", { p_id: id, p_to: to, p_notes: notes || undefined });
  if (error) throw toAppError(error, "ncs.transition");
}
