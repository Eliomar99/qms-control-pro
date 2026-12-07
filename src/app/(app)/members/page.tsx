import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { InviteMemberDialog } from "@/features/members/components/invite-member-dialog";
import { MembersTable } from "@/features/members/components/members-table";
import { PendingInvitations } from "@/features/members/components/pending-invitations";
import { createClient } from "@/lib/supabase/server";
import { assignableRoles } from "@/lib/roles";
import { can, requirePagePermission } from "@/server/auth/session";
import { listOrgMembers } from "@/server/repositories/memberships";
import { listPendingInvitations } from "@/server/repositories/invitations";
import { getSubscriptionWithUsage } from "@/server/repositories/subscriptions";

export const metadata: Metadata = { title: "Usuários" };

export default async function MembersPage() {
  const ctx = await requirePagePermission("members.read");
  const supabase = await createClient();
  const canInvite = can(ctx, "members.invite");
  const [members, invitations, billing] = await Promise.all([
    listOrgMembers(supabase, ctx.organization.id),
    canInvite ? listPendingInvitations(supabase, ctx.organization.id) : Promise.resolve([]),
    can(ctx, "billing.read") ? getSubscriptionWithUsage(supabase, ctx.organization.id) : Promise.resolve(null),
  ]);
  const maxUsers = billing?.subscription?.plan?.max_users;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Usuários"
        description={`Gerencie quem acessa ${ctx.organization.name}.${maxUsers ? ` Licenças em uso: ${members.length + invitations.length} de ${maxUsers}.` : ""}`}
        actions={canInvite ? <InviteMemberDialog roles={assignableRoles(ctx.role)} /> : undefined}
      />
      <Card>
        <MembersTable members={members} currentUserId={ctx.userId} actorRole={ctx.role} canManageMembers={can(ctx, "members.manage")} />
      </Card>
      {canInvite && invitations.length > 0 && (
        <Card>
          <CardHeader title="Convites pendentes" description="Convites ainda não aceitos ocupam uma licença até expirarem ou serem revogados." />
          <PendingInvitations invitations={invitations} />
        </Card>
      )}
    </div>
  );
}
