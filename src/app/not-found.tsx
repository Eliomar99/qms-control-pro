import Link from "next/link";
import { Logo } from "@/components/layout/logo";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <Logo className="mb-8" />
      <p className="text-5xl font-bold text-brand-800">404</p>
      <h1 className="mt-2 text-lg font-semibold">Página não encontrada</h1>
      <p className="mt-1 text-sm text-ink-muted">O endereço acessado não existe ou foi movido.</p>
      <Link href="/dashboard" className="mt-6 rounded-lg bg-brand-800 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">Ir para o dashboard</Link>
    </main>
  );
}
