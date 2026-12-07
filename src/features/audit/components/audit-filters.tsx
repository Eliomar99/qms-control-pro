"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { ENTITY_LABELS } from "../labels";

export function AuditFilters({ actors }: { actors: { id: string; label: string }[] }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [pending, startTransition] = useTransition();

  const apply = (form: FormData) => {
    const params = new URLSearchParams();
    for (const key of ["entity", "actor", "from", "to"]) {
      const v = String(form.get(key) ?? "");
      if (v) params.set(key, v);
    }
    startTransition(() => router.push(`/audit?${params.toString()}`));
  };

  return (
    <form action={apply} className="grid gap-2 border-b border-line p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_10rem_10rem_auto]">
      <Select name="entity" defaultValue={sp.get("entity") ?? ""} aria-label="Entidade">
        <option value="">Todas as entidades</option>
        {Object.entries(ENTITY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </Select>
      <Select name="actor" defaultValue={sp.get("actor") ?? ""} aria-label="Usuário">
        <option value="">Todos os usuários</option>
        {actors.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
      </Select>
      <Input type="date" name="from" defaultValue={sp.get("from") ?? ""} aria-label="De" />
      <Input type="date" name="to" defaultValue={sp.get("to") ?? ""} aria-label="Até" />
      <div className="flex gap-2">
        <Button type="submit" loading={pending}>Filtrar</Button>
        <Button type="button" variant="secondary" onClick={() => startTransition(() => router.push("/audit"))}>Limpar</Button>
      </div>
    </form>
  );
}
