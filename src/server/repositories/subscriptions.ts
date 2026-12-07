import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { toAppError } from "@/lib/errors";

export async function getSubscriptionWithUsage(supabase: ServerSupabase, orgId: string) {
  const [sub, members, projects] = await Promise.all([
    supabase
      .from("subscriptions")
      .select("status, trial_ends_at, current_period_end, cancel_at_period_end, plan:plans(code, name, price_cents, max_users, max_projects, max_storage_mb, features)")
      .eq("organization_id", orgId)
      .maybeSingle(),
    supabase.from("memberships").select("id", { count: "exact", head: true }).eq("organization_id", orgId),
    supabase.from("projects").select("id", { count: "exact", head: true }).eq("organization_id", orgId),
  ]);
  if (sub.error) throw toAppError(sub.error, "subscriptions.get");
  return { subscription: sub.data, usage: { members: members.count ?? 0, projects: projects.count ?? 0 } };
}
