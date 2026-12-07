import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { toAppError } from "@/lib/errors";
import type { OrgRole } from "@/lib/roles";

export interface PendingInvitation {
  id: string;
  email: string;
  role: OrgRole;
  expires_at: string;
  created_at: string;
}

export async function listPendingInvitations(supabase: ServerSupabase, orgId: string): Promise<PendingInvitation[]> {
  const { data, error } = await supabase
    .from("invitations")
    .select("id, email, role, expires_at, created_at")
    .eq("organization_id", orgId)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });
  if (error) throw toAppError(error, "invitations.listPending");
  return data ?? [];
}

export async function createInvitation(supabase: ServerSupabase, orgId: string, email: string, role: OrgRole) {
  const { data, error } = await supabase.rpc("create_invitation", { p_org: orgId, p_email: email, p_role: role });
  if (error) throw toAppError(error, "invitations.create");
  return data[0];
}

export async function revokeInvitation(supabase: ServerSupabase, invitationId: string) {
  const { error } = await supabase.rpc("revoke_invitation", { p_invitation_id: invitationId });
  if (error) throw toAppError(error, "invitations.revoke");
}

export async function getInvitationPreview(supabase: ServerSupabase, token: string) {
  const { data, error } = await supabase.rpc("get_invitation_preview", { p_token: token });
  if (error) throw toAppError(error, "invitations.preview");
  return data?.[0] ?? null;
}

export async function acceptInvitation(supabase: ServerSupabase, token: string): Promise<string> {
  const { data, error } = await supabase.rpc("accept_invitation", { p_token: token });
  if (error) throw toAppError(error, "invitations.accept");
  return data;
}
