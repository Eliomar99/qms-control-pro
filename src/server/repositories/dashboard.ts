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
  quality_index: number | null;
  members_total: number;
  generated_at: string;
}

export async function getDashboardMetrics(supabase: ServerSupabase, orgId: string): Promise<DashboardMetrics> {
  const { data, error } = await supabase.rpc("get_dashboard_metrics", { p_org: orgId });
  if (error) throw toAppError(error, "dashboard.metrics");
  return data as unknown as DashboardMetrics;
}
