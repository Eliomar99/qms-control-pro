import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { StandaloneShell } from "@/components/layout/standalone-shell";
import { OrganizationPicker } from "@/features/organizations/components/organization-picker";
import { createClient } from "@/lib/supabase/server";
import { getOrgContext, requireUser } from "@/server/auth/session";
import { listMyMemberships } from "@/server/repositories/memberships";

export const metadata: Metadata = { title: "Selecionar empresa" };

export default async function SelectOrganizationPage() {
  const user = await requireUser();
  const memberships = await listMyMemberships(await createClient(), user.id);
  if (memberships.length === 0) redirect("/onboarding");
  const ctx = await getOrgContext();

  return (
    <StandaloneShell email={user.email}>
      <h1 className="text-2xl font-semibold tracking-tight">Selecione a empresa</h1>
      <p className="mb-6 mt-1 text-sm text-ink-muted">Você tem acesso a {memberships.length} {memberships.length === 1 ? "empresa" : "empresas"}.</p>
      <OrganizationPicker
        activeId={ctx?.organization.id}
        items={memberships.map((m) => ({
          id: m.organization.id,
          name: m.organization.name,
          segment: m.organization.segment,
          role: m.role,
          suspended: m.status !== "active",
        }))}
      />
      <Link href="/onboarding" className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:underline">
        <Plus className="size-4" /> Cadastrar nova empresa
      </Link>
    </StandaloneShell>
  );
}
