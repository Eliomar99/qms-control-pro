import { ShieldCheck, Building2, LineChart } from "lucide-react";
import { Logo } from "@/components/layout/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-brand-800 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="absolute -right-32 -top-32 size-96 rounded-full bg-brand-600/40 blur-3xl" />
        <div aria-hidden className="absolute -bottom-40 -left-20 size-96 rounded-full bg-lime/10 blur-3xl" />
        <Logo inverted className="relative" />
        <div className="relative max-w-md space-y-8">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">
            Gestão da qualidade <span className="text-lime">integrada</span> para quem constrói e opera.
          </h2>
          <ul className="space-y-4 text-sm text-white/80">
            <li className="flex gap-3"><Building2 className="size-5 shrink-0 text-lime" /> Construtoras, indústrias, engenharia e energia em uma única plataforma.</li>
            <li className="flex gap-3"><ShieldCheck className="size-5 shrink-0 text-lime" /> Dados isolados por empresa, permissões por perfil e trilha de auditoria.</li>
            <li className="flex gap-3"><LineChart className="size-5 shrink-0 text-lime" /> Indicadores executivos calculados a partir dos seus registros reais.</li>
          </ul>
        </div>
        <p className="relative text-xs text-white/50">© QMS Control Pro · Todos os direitos reservados</p>
      </aside>
      <main className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-sm">
          <Logo className="mb-8 lg:hidden" />
          {children}
        </div>
      </main>
    </div>
  );
}
