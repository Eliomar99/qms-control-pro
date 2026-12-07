import type { Metadata } from "next";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { StandaloneShell } from "@/components/layout/standalone-shell";
import { Card, CardBody } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { AcceptInvitationButton } from "@/features/members/components/accept-invitation-button";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABELS } from "@/lib/roles";
import { formatDate } from "@/lib/format";
import { getCurrentUser } from "@/server/auth/session";
import { getInvitationPreview } from "@/server/repositories/invitations";

export const metadata: Metadata = { title: "Convite" };

const STATUS_MSG: Record<string, string> = {
  expired: "Este convite expirou. Solicite um novo convite ao administrador da empresa.",
  revoked: "Este convite foi revogado pelo administrador da empresa.",
  accepted: "Este convite já foi utilizado.",
};

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const user = await getCurrentUser();
  const preview = /^[a-f0-9]{64}$/.test(token) ? await getInvitationPreview(await createClient(), token) : null;

  return (
    <StandaloneShell email={user?.email} width="max-w-md">
      <Card>
        <CardBody className="space-y-5 p-6">
          {!preview ? (
            <Alert tone="error" title="Convite inválido">Verifique se o link foi copiado corretamente.</Alert>
          ) : preview.status !== "pending" ? (
            <Alert tone="warning" title={preview.organization_name}>{STATUS_MSG[preview.status]}</Alert>
          ) : (
            <>
              <div className="text-center">
                <span className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-600"><UserPlus className="size-6" /></span>
                <h1 className="text-lg font-semibold">Convite para {preview.organization_name}</h1>
                <p className="mt-1 text-sm text-ink-muted">
                  Perfil: <strong className="text-ink">{ROLE_LABELS[preview.role]}</strong> · válido até {formatDate(preview.expires_at)}
                </p>
                <p className="mt-1 text-xs text-ink-subtle">Enviado para {preview.email}</p>
              </div>
              {!user ? (
                <div className="space-y-2">
                  <Link href={`/signup?invite=${token}&email=${encodeURIComponent(preview.email)}`} className="flex h-11 w-full items-center justify-center rounded-lg bg-brand-800 text-sm font-medium text-white hover:bg-brand-700">Criar conta e aceitar</Link>
                  <Link href={`/login?next=/invite/${token}`} className="flex h-11 w-full items-center justify-center rounded-lg border border-line text-sm font-medium hover:bg-brand-50">Já tenho conta</Link>
                </div>
              ) : user.email?.toLowerCase() !== preview.email ? (
                <Alert tone="warning" title="E-mail diferente">
                  Você está conectado como {user.email}, mas o convite foi enviado para {preview.email}. Saia e entre com a conta correta.
                </Alert>
              ) : (
                <AcceptInvitationButton token={token} />
              )}
            </>
          )}
        </CardBody>
      </Card>
    </StandaloneShell>
  );
}
