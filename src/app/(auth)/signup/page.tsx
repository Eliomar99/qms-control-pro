import Link from "next/link";
import type { Metadata } from "next";
import { SignupForm } from "@/features/auth/components/signup-form";

export const metadata: Metadata = { title: "Criar conta" };

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const sp = await searchParams;
  const invite = typeof sp.invite === "string" && /^[a-f0-9]{64}$/.test(sp.invite) ? sp.invite : undefined;
  const email = invite && typeof sp.email === "string" ? sp.email : undefined;
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Crie sua conta</h1>
      <p className="mb-6 mt-1 text-sm text-ink-muted">
        {invite ? "Crie sua conta para aceitar o convite." : "Teste grátis por 14 dias. Sem cartão de crédito."}
      </p>
      <SignupForm invite={invite} email={email} />
      <p className="mt-6 text-center text-sm text-ink-muted">
        Já tem conta?{" "}
        <Link href={invite ? `/login?next=/invite/${invite}` : "/login"} className="font-medium text-brand-600 hover:underline">Entrar</Link>
      </p>
    </>
  );
}
