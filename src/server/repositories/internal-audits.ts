import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { AppError, toAppError } from "@/lib/errors";
import type { Database } from "@/types/database";
import type { AuditValues, FindingValues } from "@/features/internal-audits/schemas";
import { toIlikePattern } from "./projects";

type Enums = Database["public"]["Enums"];
type Person = { id: string; full_name: string; email: string } | null;

export const AUDITS_PAGE_SIZE = 20;
const PERSON = "id, full_name, email";
const PROJECT = "project:projects!quality_audits_project_id_organization_id_fkey(id, code, name)";

export interface AuditListItem {
  id: string;
  code: string;
  title: string;
  audit_type: Enums["quality_audit_type"];
  standard: string | null;
  status: Enums["quality_audit_status"];
  planned_date: string;
  project: { id: string; code: string; name: string } | null;
  lead: Person;
}

export async function listAudits(
  supabase: ServerSupabase,
  orgId: string,
  f: { q?: string; status?: Enums["quality_audit_status"]; type?: Enums["quality_audit_type"]; page: number },
): Promise<{ items: AuditListItem[]; total: number }> {
  let query = supabase
    .from("quality_audits")
    .select(`id, code, title, audit_type, standard, status, planned_date, ${PROJECT}, lead:profiles!quality_audits_lead_auditor_id_fkey(${PERSON})`, { count: "exact" })
    .eq("organization_id", orgId);
  if (f.status) query = query.eq("status", f.status);
  if (f.type) query = query.eq("audit_type", f.type);
  if (f.q) {
    const p = toIlikePattern(f.q);
    query = query.or(`title.ilike.${p},code.ilike.${p},standard.ilike.${p}`);
  }
  const from = (f.page - 1) * AUDITS_PAGE_SIZE;
  const { data, error, count } = await query.order("planned_date", { ascending: false }).range(from, from + AUDITS_PAGE_SIZE - 1);
  if (error) throw toAppError(error, "audits.list");
  return { items: (data ?? []) as unknown as AuditListItem[], total: count ?? 0 };
}

export interface AuditFinding {
  id: string;
  finding_type: Enums["audit_finding_type"];
  clause: string | null;
  description: string;
  evidence: string | null;
  created_at: string;
  author: Person;
  nc: { id: string; code: string } | null;
}

export interface AuditDetail extends AuditListItem {
  scope: string;
  summary: string | null;
  project_id: string | null;
  lead_auditor_id: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  creator: Person;
  findings: AuditFinding[];
}

export async function getAudit(supabase: ServerSupabase, orgId: string, id: string): Promise<AuditDetail | null> {
  const { data, error } = await supabase
    .from("quality_audits")
    .select(`id, code, title, audit_type, standard, scope, status, planned_date, summary, project_id, lead_auditor_id, started_at, completed_at, created_at,
             ${PROJECT},
             lead:profiles!quality_audits_lead_auditor_id_fkey(${PERSON}),
             creator:profiles!quality_audits_created_by_fkey(${PERSON}),
             findings:audit_findings!audit_findings_audit_id_organization_id_fkey(id, finding_type, clause, description, evidence, created_at,
               author:profiles!audit_findings_created_by_fkey(${PERSON}),
               nc:non_conformities!audit_findings_non_conformity_id_organization_id_fkey(id, code))`)
    .eq("organization_id", orgId)
    .eq("id", id)
    .order("created_at", { referencedTable: "findings" })
    .maybeSingle();
  if (error) throw toAppError(error, "audits.get");
  return data as unknown as AuditDetail | null;
}

export async function auditRef(supabase: ServerSupabase, orgId: string, id: string) {
  const { data, error } = await supabase.from("quality_audits").select("id, status").eq("organization_id", orgId).eq("id", id).maybeSingle();
  if (error) throw toAppError(error, "audits.ref");
  return data;
}

export async function findingRef(supabase: ServerSupabase, orgId: string, id: string) {
  const { data, error } = await supabase.from("audit_findings").select("id, audit_id").eq("organization_id", orgId).eq("id", id).maybeSingle();
  if (error) throw toAppError(error, "audits.findingRef");
  return data;
}

export async function createAudit(supabase: ServerSupabase, orgId: string, values: AuditValues): Promise<string> {
  const { data, error } = await supabase.from("quality_audits").insert({ organization_id: orgId, ...values }).select("id").single();
  if (error) throw toAppError(error, "audits.create");
  return data.id;
}

export async function updateAudit(supabase: ServerSupabase, orgId: string, id: string, values: AuditValues) {
  const { data, error } = await supabase.from("quality_audits").update(values).eq("organization_id", orgId).eq("id", id).select("id");
  if (error) throw toAppError(error, "audits.update");
  if (!data?.length) throw new AppError("Auditoria não encontrada ou sem permissão para alterá-la.", "forbidden");
}

export async function addFinding(supabase: ServerSupabase, orgId: string, auditId: string, values: FindingValues) {
  const { error } = await supabase.from("audit_findings").insert({ organization_id: orgId, audit_id: auditId, ...values });
  if (error) throw toAppError(error, "audits.addFinding");
}

export async function deleteFinding(supabase: ServerSupabase, orgId: string, id: string) {
  const { data, error } = await supabase.from("audit_findings").delete().eq("organization_id", orgId).eq("id", id).select("id");
  if (error) throw toAppError(error, "audits.deleteFinding");
  if (!data?.length) throw new AppError("Constatação não encontrada ou sem permissão.", "forbidden");
}

export async function startAudit(supabase: ServerSupabase, id: string) {
  const { error } = await supabase.rpc("start_quality_audit", { p_id: id });
  if (error) throw toAppError(error, "audits.start");
}

export async function completeAudit(supabase: ServerSupabase, id: string, summary: string) {
  const { data, error } = await supabase.rpc("complete_quality_audit", { p_id: id, p_summary: summary });
  if (error) throw toAppError(error, "audits.complete");
  return data as { non_conformities_created: number };
}

export async function cancelAudit(supabase: ServerSupabase, id: string, reason: string) {
  const { error } = await supabase.rpc("cancel_quality_audit", { p_id: id, p_reason: reason });
  if (error) throw toAppError(error, "audits.cancel");
}
