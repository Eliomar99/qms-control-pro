"use client";

import { useMemo, useState, useTransition } from "react";
import { Ban, RotateCcw, Search, Trash2, Users } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { assignableRoles, canManage, ROLE_LABELS, ROLES, type OrgRole } from "@/lib/roles";
import { formatDate } from "@/lib/format";
import { removeMemberAction, setMemberStatusAction, updateMemberRoleAction } from "../actions";

export interface MemberRow {
  id: string;
  role: OrgRole;
  status: "active" | "suspended";
  created_at: string;
  user: { id: string; full_name: string; email: string; job_title: string | null };
}

export function MembersTable({ members, currentUserId, actorRole, canManageMembers }: {
  members: MemberRow[];
  currentUserId: string;
  actorRole: OrgRole;
  canManageMembers: boolean;
}) {
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"" | OrgRole>("");
  const [statusFilter, setStatusFilter] = useState<"" | "active" | "suspended">("");
  const [busyId, setBusyId] = useState<string>();
  const [confirmRemove, setConfirmRemove] = useState<MemberRow>();
  const [, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((m) =>
      (!q || m.user.full_name.toLowerCase().includes(q) || m.user.email.toLowerCase().includes(q)) &&
      (!roleFilter || m.role === roleFilter) &&
      (!statusFilter || m.status === statusFilter),
    );
  }, [members, query, roleFilter, statusFilter]);

  const run = (id: string, fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) => {
    setBusyId(id);
    startTransition(async () => {
      const res = await fn();
      setBusyId(undefined);
      if (res.ok) toast("success", res.message ?? "Operação concluída.");
      else toast("error", res.error ?? "Erro.");
    });
  };

  return (
    <div>
      <div className="flex flex-col gap-2 border-b border-line p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nome ou e-mail" className="pl-9" aria-label="Buscar usuários" />
        </div>
        <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as OrgRole | "")} className="sm:w-48" aria-label="Filtrar por perfil">
          <option value="">Todos os perfis</option>
          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </Select>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "" | "active" | "suspended")} className="sm:w-40" aria-label="Filtrar por situação">
          <option value="">Todas as situações</option>
          <option value="active">Ativos</option>
          <option value="suspended">Suspensos</option>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={Users} title="Nenhum usuário encontrado" description="Ajuste os filtros de busca." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface/70 text-left text-xs uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">Usuário</th>
                <th className="px-4 py-2.5 font-medium">Perfil</th>
                <th className="px-4 py-2.5 font-medium">Situação</th>
                <th className="hidden px-4 py-2.5 font-medium md:table-cell">Desde</th>
                {canManageMembers && <th className="px-4 py-2.5 text-right font-medium">Ações</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((m) => {
                const isSelf = m.user.id === currentUserId;
                const manageable = canManageMembers && !isSelf && canManage(actorRole, m.role);
                const roleOptions = assignableRoles(actorRole);
                return (
                  <tr key={m.id} className={m.status === "suspended" ? "bg-surface/50" : undefined}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={m.user.full_name} email={m.user.email} />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">{m.user.full_name || "—"} {isSelf && <span className="text-xs font-normal text-ink-subtle">(você)</span>}</p>
                          <p className="truncate text-xs text-ink-muted">{m.user.email}{m.user.job_title ? ` · ${m.user.job_title}` : ""}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {manageable ? (
                        <Select
                          value={m.role}
                          disabled={busyId === m.id}
                          onChange={(e) => run(m.id, () => updateMemberRoleAction({ membershipId: m.id, role: e.target.value }))}
                          className="h-8 w-44 text-xs"
                          aria-label={`Perfil de ${m.user.email}`}
                        >
                          {!roleOptions.includes(m.role) && <option value={m.role}>{ROLE_LABELS[m.role]}</option>}
                          {roleOptions.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                        </Select>
                      ) : (
                        <Badge tone={m.role === "owner" ? "lime" : "brand"}>{ROLE_LABELS[m.role]}</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {m.status === "active" ? <Badge tone="brand">Ativo</Badge> : <Badge tone="danger">Suspenso</Badge>}
                    </td>
                    <td className="hidden px-4 py-3 text-ink-muted md:table-cell">{formatDate(m.created_at)}</td>
                    {canManageMembers && (
                      <td className="px-4 py-3">
                        {manageable && (
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="sm" loading={busyId === m.id}
                              onClick={() => run(m.id, () => setMemberStatusAction({ membershipId: m.id, status: m.status === "active" ? "suspended" : "active" }))}
                              title={m.status === "active" ? "Suspender acesso" : "Reativar acesso"}>
                              {m.status === "active" ? <Ban className="size-4" /> : <RotateCcw className="size-4" />}
                              <span className="sr-only lg:not-sr-only">{m.status === "active" ? "Suspender" : "Reativar"}</span>
                            </Button>
                            <Button variant="ghost" size="sm" className="text-red-600 hover:bg-red-50 hover:text-red-700" onClick={() => setConfirmRemove(m)} title="Remover da empresa">
                              <Trash2 className="size-4" /><span className="sr-only">Remover</span>
                            </Button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={!!confirmRemove} onClose={() => setConfirmRemove(undefined)} title="Remover usuário"
        description={confirmRemove ? `${confirmRemove.user.full_name || confirmRemove.user.email} perderá o acesso a esta empresa imediatamente.` : undefined}
        footer={<>
          <Button variant="secondary" onClick={() => setConfirmRemove(undefined)}>Cancelar</Button>
          <Button variant="danger" onClick={() => { const m = confirmRemove!; setConfirmRemove(undefined); run(m.id, () => removeMemberAction({ membershipId: m.id })); }}>Remover</Button>
        </>}
      >
        <p className="text-sm text-ink-muted">Os registros criados por este usuário são preservados e a operação fica registrada na trilha de auditoria.</p>
      </Modal>
    </div>
  );
}
