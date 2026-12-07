import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/layout/logo";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";
import { getCurrentUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Redefinir senha" };

export default async function ResetPasswordPage() {
  // A sessão de recuperação é criada em /auth/callback a partir do link do e-mail.
  const user = await getCurrentUser();
  if (!user) redirect("/login?error=link_invalido");
  return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <div className="w-full max-w-sm">
        <Logo className="mb-8" />
        <h1 className="text-2xl font-semibold tracking-tight">Defina uma nova senha</h1>
        <p className="mb-6 mt-1 text-sm text-ink-muted">Conta: {user.email}</p>
        <ResetPasswordForm />
      </div>
    </main>
  );
}
