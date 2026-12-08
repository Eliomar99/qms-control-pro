import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { toAppError } from "@/lib/errors";

export interface StatusCount {
  status: string;
  count: number;
}

export interface DashboardMetrics {
  projects_total: number;
  projects_active: number;
  projects_by_status: StatusCount[];
  documents_total: number;
  documents_pending: number;
  documents_approved: number;
  documents_by_status: StatusCount[];
  documents_monthly: { month: string; created: number; approved: number }[];
  ncs_total: number;
  ncs_open: number;
  ncs_overdue: number;
  ncs_open_by_severity: { severity: string; count: number }[];
  ncs_by_status: StatusCount[];
  ncs_monthly: { month: string; opened: number; closed: number }[];
  inspections_completed: number;
  inspections_scheduled: number;
  inspections_approval_rate: number | null;
  audits_scheduled: number;
  audits_next_date: string | null;
  audits_completed: number;
  quality_index: number | null;
  quality_components: { documents: number | null; inspections: number | null; non_conformities: number | null };
  members_total: number;
  generated_at: string;
}

export async function getDashboardMetrics(supabase: ServerSupabase, orgId: string): Promise<DashboardMetrics> {
  const { data, error } = await supabase.rpc("get_dashboard_metrics", { p_org: orgId });
  if (error) throw toAppError(error, "dashboard.metrics");
  return data as unknown as DashboardMetrics;
}
