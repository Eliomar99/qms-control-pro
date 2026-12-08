import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { toAppError } from "@/lib/errors";
import type { Database } from "@/types/database";

type Enums = Database["public"]["Enums"];

export interface MyMembership {
  id: string;
  role: Enums["org_role"];
  status: Enums["membership_status"];
  organization: { id: string; name: string; slug: string; segment: Enums["organization_segment"]; logo_path: string | null; timezone: string };
}

export async function listMyMemberships(supabase: ServerSupabase, userId: string): Promise<MyMembership[]> {
  const { data, error } = await supabase
    .from("memberships")
    .select("id, role, status, organization:organizations!inner(id, name, slug, segment, logo_path, timezone)")
    .eq("user_id", userId)
    .order("created_at");
  if (error) throw toAppError(error, "memberships.listMine");
  return (data ?? []) as unknown as MyMembership[];
}

export interface OrgMember {
  id: string;
  role: Enums["org_role"];
  status: Enums["membership_status"];
  created_at: string;
  user: { id: string; full_name: string; email: string; job_title: string | null };
}

export async function listOrgMembers(supabase: ServerSupabase, orgId: string): Promise<OrgMember[]> {
  const { data, error } = await supabase
    .from("memberships")
    .select("id, role, status, created_at, user:profiles!memberships_user_id_fkey(id, full_name, email, job_title)")
    .eq("organization_id", orgId)
    .order("created_at");
  if (error) throw toAppError(error, "memberships.listOrg");
  return (data ?? []) as unknown as OrgMember[];
}

export async function updateMemberRole(supabase: ServerSupabase, membershipId: string, role: Enums["org_role"]) {
  const { error } = await supabase.rpc("update_member_role", { p_membership_id: membershipId, p_role: role });
  if (error) throw toAppError(error, "memberships.updateRole");
}

export async function setMemberStatus(supabase: ServerSupabase, membershipId: string, status: Enums["membership_status"]) {
  const { error } = await supabase.rpc("set_member_status", { p_membership_id: membershipId, p_status: status });
  if (error) throw toAppError(error, "memberships.setStatus");
}

export async function removeMember(supabase: ServerSupabase, membershipId: string) {
  const { error } = await supabase.rpc("remove_member", { p_membership_id: membershipId });
  if (error) throw toAppError(error, "memberships.remove");
}

export async function leaveOrganization(supabase: ServerSupabase, orgId: string) {
  const { error } = await supabase.rpc("leave_organization", { p_org: orgId });
  if (error) throw toAppError(error, "memberships.leave");
}
