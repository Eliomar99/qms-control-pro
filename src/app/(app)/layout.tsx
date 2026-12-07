import Link from "next/link";
import { Suspense } from "react";
import { AppShellSkeleton } from "@/components/layout/app-shell-skeleton";
import { AppShell } from "@/components/layout/app-shell";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABELS } from "@/lib/roles";
import { formatDate } from "@/lib/format";
import { requireOrgContext } from "@/server/auth/session";
import { getMyProfile } from "@/server/repositories/profiles";

/**
 * O shell autenticado depende da sessão (cookies) e é renderizado por requisição,
 * em streaming atrás do Suspense. Nenhum dado de empresa é armazenado em cache.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<AppShellSkeleton />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}

async function AuthenticatedShell({ children }: { children: React.ReactNode }) {
  const ctx = await requireOrgContext();
  const supabase = await createClient();
  const [profile, unread, sub] = await Promise.all([
    getMyProfile(supabase, ctx.userId),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", ctx.userId).is("read_at", null),
    supabase.from("subscriptions").select("status, trial_ends_at, plan:plans(name)").eq("organization_id", ctx.organization.id).maybeSingle(),
  ]);

  const s = sub.data;
  const trialExpired = s?.status === "trialing" && s.trial_ends_at && new Date(s.trial_ends_at) <= new Date();
  const inactive = s && (s.status === "canceled" || s.status === "incomplete" || trialExpired);
  const planLabel = s ? `Plano ${s.plan?.name ?? ""}${s.status === "trialing" ? " · teste" : ""}` : "Assinatura";

  const banner = inactive ? (
    <div className="border-b border-orange-200 bg-orange-50 px-6 py-2 text-center text-sm text-orange-900">
      A assinatura desta empresa não está ativa. Os dados permanecem disponíveis para consulta, mas novos registros estão bloqueados.{" "}
      {ctx.permissions.has("billing.read") && <Link href="/settings#assinatura" className="font-medium underline">Ver assinatura</Link>}
    </div>
  ) : s?.status === "trialing" && s.trial_ends_at ? (
    <div className="border-b border-lime bg-lime/30 px-6 py-2 text-center text-xs text-brand-800">
      Período de teste ativo até <strong>{formatDate(s.trial_ends_at)}</strong>.
    </div>
  ) : null;

  return (
    <AppShell
      permissions={[...ctx.permissions]}
      org={{ id: ctx.organization.id, name: ctx.organization.name }}
      orgs={ctx.memberships.map((m) => ({ id: m.organization.id, name: m.organization.name }))}
      user={{ name: profile.full_name, email: profile.email, roleLabel: ROLE_LABELS[ctx.role] }}
      unread={unread.count ?? 0}
      planLabel={planLabel}
      banner={banner}
    >
      {children}
    </AppShell>
  );
}
