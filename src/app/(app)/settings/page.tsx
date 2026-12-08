import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { OrganizationSettingsForm } from "@/features/organizations/components/organization-settings-form";
import { LogoUploader } from "@/features/organizations/components/logo-uploader";
import { SubscriptionCard } from "@/features/organizations/components/subscription-card";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { getStorageUsage } from "@/server/repositories/evidences";
import { can, requirePagePermission } from "@/server/auth/session";
import { getLogoSignedUrl, getOrganization } from "@/server/repositories/organizations";
import { getSubscriptionWithUsage } from "@/server/repositories/subscriptions";

export const metadata: Metadata = { title: "Configurações da empresa" };

export default async function SettingsPage() {
  const ctx = await requirePagePermission("org.read");
  const supabase = await createClient();
  const org = await getOrganization(supabase, ctx.organization.id);
  const [logoUrl, billing, storage] = await Promise.all([
    getLogoSignedUrl(supabase, org.logo_path),
    can(ctx, "billing.read") ? getSubscriptionWithUsage(supabase, org.id) : Promise.resolve(null),
    can(ctx, "billing.read") ? getStorageUsage(supabase, org.id).catch(() => null) : Promise.resolve(null),
  ]);
  const canEdit = can(ctx, "org.update");

  return (
    <div className="space-y-6">
      <PageHeader title="Configurações da empresa" description={`Identificador: ${org.slug} · criada em ${formatDate(org.created_at)}`} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Identidade visual" description="Logo exibido nos relatórios e documentos da empresa." />
            <CardBody><LogoUploader orgId={org.id} logoUrl={logoUrl} canEdit={canEdit} /></CardBody>
          </Card>
          <Card>
            <CardHeader title="Dados cadastrais" />
            <CardBody>
              <OrganizationSettingsForm
                readOnly={!canEdit}
                initial={{
                  name: org.name, legal_name: org.legal_name, tax_id: org.tax_id, segment: org.segment, email: org.email,
                  phone: org.phone, website: org.website, address_line: org.address_line, city: org.city, state: org.state,
                  postal_code: org.postal_code, timezone: org.timezone,
                }}
              />
            </CardBody>
          </Card>
        </div>
        <div>{billing && <SubscriptionCard subscription={billing.subscription} usage={{ ...billing.usage, storageBytes: storage?.used_bytes ?? null }} />}</div>
      </div>
    </div>
  );
}
