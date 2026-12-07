import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ProfileForm } from "@/features/account/components/profile-form";
import { ChangePasswordForm } from "@/features/account/components/change-password-form";
import { LeaveOrganizationButton } from "@/features/account/components/leave-organization-button";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABELS } from "@/lib/roles";
import { requireOrgContext } from "@/server/auth/session";
import { getMyProfile } from "@/server/repositories/profiles";

export const metadata: Metadata = { title: "Minha conta" };

export default async function AccountPage() {
  const ctx = await requireOrgContext();
  const profile = await getMyProfile(await createClient(), ctx.userId);
  return (
    <div className="space-y-6">
      <PageHeader title="Minha conta" description="Dados pessoais, segurança e empresas vinculadas." />
      <Card><CardHeader title="Perfil" /><CardBody><ProfileForm email={profile.email} initial={profile} /></CardBody></Card>
      <Card><CardHeader title="Segurança" description="Por segurança, confirme a senha atual." /><CardBody><ChangePasswordForm /></CardBody></Card>
      <Card>
        <CardHeader title="Empresas vinculadas" />
        <ul className="divide-y divide-line">
          {ctx.memberships.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-5 py-3 text-sm">
              <span className="flex-1 font-medium">{m.organization.name}</span>
              <Badge tone="brand">{ROLE_LABELS[m.role]}</Badge>
              <LeaveOrganizationButton orgId={m.organization.id} orgName={m.organization.name} />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
