import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Recuperar senha</h1>
      <p className="mb-6 mt-1 text-sm text-ink-muted">Informe seu e-mail para receber um link de redefinição.</p>
      <ForgotPasswordForm />
      <Link href="/login" className="mt-6 flex items-center justify-center gap-1 text-sm font-medium text-brand-600 hover:underline">
        <ArrowLeft className="size-4" /> Voltar para o login
      </Link>
    </>
  );
}
