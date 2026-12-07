import type { Metadata } from "next";
import Link from "next/link";
import { StandaloneShell } from "@/components/layout/standalone-shell";
import { Card, CardBody } from "@/components/ui/card";
import { CreateOrganizationForm } from "@/features/organizations/components/create-organization-form";
import { getOrgContext, requireUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Cadastrar empresa" };

export default async function OnboardingPage() {
  const user = await requireUser();
  const ctx = await getOrgContext();
  return (
    <StandaloneShell email={user.email}>
      <h1 className="text-2xl font-semibold tracking-tight">Cadastre sua empresa</h1>
      <p className="mb-6 mt-1 text-sm text-ink-muted">
        Você será o proprietário da conta e poderá convidar sua equipe em seguida. O período de teste é de 14 dias no plano Starter.
      </p>
      <Card><CardBody><CreateOrganizationForm /></CardBody></Card>
      {ctx && (
        <p className="mt-4 text-center text-sm text-ink-muted">
          <Link href="/select-organization" className="font-medium text-brand-600 hover:underline">Voltar para minhas empresas</Link>
        </p>
      )}
    </StandaloneShell>
  );
}
