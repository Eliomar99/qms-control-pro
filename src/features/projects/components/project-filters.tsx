"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { PROJECT_STATUSES, PROJECT_STATUS_LABELS } from "../labels";

export function ProjectFilters() {
  const router = useRouter();
  const sp = useSearchParams();
  const [pending, startTransition] = useTransition();

  const apply = (form: FormData) => {
    const params = new URLSearchParams();
    for (const key of ["q", "status"]) {
      const v = String(form.get(key) ?? "").trim();
      if (v) params.set(key, v);
    }
    startTransition(() => router.push(`/projects?${params.toString()}`));
  };

  return (
    <form action={apply} className="grid gap-2 border-b border-line p-4 sm:grid-cols-[1fr_14rem_auto]">
      <Input name="q" defaultValue={sp.get("q") ?? ""} placeholder="Buscar por nome, código, cliente ou município" aria-label="Buscar obras" maxLength={80} />
      <Select name="status" defaultValue={sp.get("status") ?? ""} aria-label="Situação">
        <option value="">Todas as situações</option>
        {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{PROJECT_STATUS_LABELS[s]}</option>)}
      </Select>
      <div className="flex gap-2">
        <Button type="submit" loading={pending}>Filtrar</Button>
        <Button type="button" variant="secondary" onClick={() => startTransition(() => router.push("/projects"))}>Limpar</Button>
      </div>
    </form>
  );
}
