import type { Metadata } from "next";
import { Check, Minus } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { createClient } from "@/lib/supabase/server";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, ROLES } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { requireOrgContext } from "@/server/auth/session";
import { getPermissionMatrix } from "@/server/repositories/permissions";

export const metadata: Metadata = { title: "Permissões" };

const MODULE_LABELS: Record<string, string> = {
  organization: "Empresa",
  members: "Usuários",
  projects: "Obras",
  documents: "Documentos",
  ncs: "Não conformidades (RNC)",
  inspections: "Inspeções",
  quality_audits: "Auditorias internas",
  audit: "Trilha de auditoria",
  billing: "Assinatura",
};

export default async function PermissionsPage() {
  const ctx = await requireOrgContext();
  const matrix = await getPermissionMatrix(await createClient());
  const modules = [...new Set(matrix.permissions.map((p) => p.module))];

  return (
    <div className="space-y-6">
      <PageHeader title="Permissões" description="Matriz de acesso por perfil. As regras são aplicadas no banco de dados (RLS), não apenas na interface." />
      <Alert tone="info" title={`Seu perfil: ${ROLE_LABELS[ctx.role]}`}>
        {ROLE_DESCRIPTIONS[ctx.role]} Nenhum usuário pode alterar o próprio nível de acesso, e perfis só podem ser atribuídos por quem possui nível superior.
      </Alert>
      <Card>
        <CardHeader title="Matriz de permissões" description="Perfis do sistema nesta etapa. Perfis personalizados serão disponibilizados nos próximos módulos." />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-line bg-surface/70 text-xs text-ink-muted">
                <th className="px-4 py-3 text-left font-medium">Permissão</th>
                {ROLES.map((r) => (
                  <th key={r} scope="col" className={cn("px-3 py-3 text-center font-medium", r === ctx.role && "bg-lime/30 text-brand-800")}>{ROLE_LABELS[r]}</th>
                ))}
              </tr>
            </thead>
            {modules.map((mod) => (
              <tbody key={mod} className="divide-y divide-line/70">
                <tr className="bg-white"><th colSpan={ROLES.length + 1} className="px-4 pb-1 pt-4 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">{MODULE_LABELS[mod] ?? mod}</th></tr>
                {matrix.permissions.filter((p) => p.module === mod).map((p) => (
                  <tr key={p.key}>
                    <td className="px-4 py-2.5"><p className="text-ink">{p.description}</p><code className="text-[11px] text-ink-subtle">{p.key}</code></td>
                    {ROLES.map((r) => {
                      const granted = matrix.grants[r].has(p.key);
                      return (
                        <td key={r} className={cn("px-3 py-2.5 text-center", r === ctx.role && "bg-lime/15")}>
                          {granted ? <Check className="mx-auto size-4 text-brand-600" aria-label="Permitido" /> : <Minus className="mx-auto size-4 text-line" aria-label="Não permitido" />}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </Card>
    </div>
  );
}
