"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { DOCUMENT_STATUSES, DOCUMENT_STATUS_LABELS, DOCUMENT_TYPES, DOCUMENT_TYPE_LABELS } from "../labels";
import type { ProjectOption } from "./document-form-dialog";

const KEYS = ["q", "status", "type", "project"] as const;

export function DocumentFilters({ projects }: { projects: ProjectOption[] }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [pending, startTransition] = useTransition();

  const apply = (form: FormData) => {
    const params = new URLSearchParams();
    for (const key of KEYS) {
      const v = String(form.get(key) ?? "").trim();
      if (v) params.set(key, v);
    }
    startTransition(() => router.push(`/documents?${params.toString()}`));
  };

  return (
    <form action={apply} className="grid gap-2 border-b border-line p-4 sm:grid-cols-2 xl:grid-cols-[1fr_11rem_13rem_14rem_auto]">
      <Input name="q" defaultValue={sp.get("q") ?? ""} placeholder="Buscar por código ou título" aria-label="Buscar documentos" maxLength={80} />
      <Select name="status" defaultValue={sp.get("status") ?? ""} aria-label="Status">
        <option value="">Todos os status</option>
        {DOCUMENT_STATUSES.map((s) => <option key={s} value={s}>{DOCUMENT_STATUS_LABELS[s]}</option>)}
      </Select>
      <Select name="type" defaultValue={sp.get("type") ?? ""} aria-label="Tipo">
        <option value="">Todos os tipos</option>
        {DOCUMENT_TYPES.map((t) => <option key={t} value={t}>{DOCUMENT_TYPE_LABELS[t]}</option>)}
      </Select>
      <Select name="project" defaultValue={sp.get("project") ?? ""} aria-label="Obra">
        <option value="">Todas as obras</option>
        {projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
      </Select>
      <div className="flex gap-2">
        <Button type="submit" loading={pending}>Filtrar</Button>
        <Button type="button" variant="secondary" onClick={() => startTransition(() => router.push("/documents"))}>Limpar</Button>
      </div>
    </form>
  );
}
