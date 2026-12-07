import Link from "next/link";
import type { Metadata } from "next";
import { LoginForm } from "@/features/auth/components/login-form";
import { safeNextPath } from "@/lib/utils";

export const metadata: Metadata = { title: "Entrar" };

const ERRORS: Record<string, string> = {
  link_invalido: "O link utilizado é inválido ou expirou. Solicite um novo.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? safeNextPath(sp.next) : undefined;
  const error = typeof sp.error === "string" ? ERRORS[sp.error] : undefined;
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Acesse sua conta</h1>
      <p className="mb-6 mt-1 text-sm text-ink-muted">Entre para gerenciar a qualidade da sua empresa.</p>
      <LoginForm next={next} initialError={error} />
      <p className="mt-6 text-center text-sm text-ink-muted">
        Ainda não tem conta?{" "}
        <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"} className="font-medium text-brand-600 hover:underline">Criar conta</Link>
      </p>
    </>
  );
}
