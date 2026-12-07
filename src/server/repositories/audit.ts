import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { toAppError } from "@/lib/errors";

export interface AuditFilters {
  entity?: string;
  actor?: string;
  from?: string;
  to?: string;
  page: number;
}

export const AUDIT_PAGE_SIZE = 25;

export interface AuditEntry {
  id: number;
  action: string;
  entity_type: string;
  entity_id: string | null;
  actor_id: string | null;
  actor_email: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}

export async function listAuditLogs(supabase: ServerSupabase, orgId: string, f: AuditFilters) {
  const fromIdx = (f.page - 1) * AUDIT_PAGE_SIZE;
  let q = supabase
    .from("audit_logs")
    .select("id, action, entity_type, entity_id, actor_id, actor_email, old_data, new_data, metadata, ip_address, created_at", {
      count: "exact",
    })
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false })
    .range(fromIdx, fromIdx + AUDIT_PAGE_SIZE - 1);
  if (f.entity) q = q.eq("entity_type", f.entity);
  if (f.actor) q = q.eq("actor_id", f.actor);
  if (f.from) q = q.gte("created_at", `${f.from}T00:00:00-03:00`);
  if (f.to) q = q.lte("created_at", `${f.to}T23:59:59.999-03:00`);
  const { data, error, count } = await q;
  if (error) throw toAppError(error, "audit.list");
  return { entries: (data ?? []) as AuditEntry[], total: count ?? 0 };
}
