"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Button } from "./button";
import { Input, Select } from "./input";

export type FilterField =
  | { name: string; type: "search"; label: string; placeholder?: string }
  | { name: string; type: "select"; label: string; allLabel: string; options: { value: string; label: string }[] };

/** Filtros de listagem sincronizados com a URL (o servidor revalida tudo com Zod). */
export function ListFilters({ basePath, fields }: { basePath: string; fields: FilterField[] }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [pending, startTransition] = useTransition();

  const apply = (form: FormData) => {
    const params = new URLSearchParams();
    for (const f of fields) {
      const v = String(form.get(f.name) ?? "").trim();
      if (v) params.set(f.name, v);
    }
    startTransition(() => router.push(`${basePath}?${params.toString()}`));
  };

  return (
    <form action={apply} className="flex flex-col gap-2 border-b border-line p-4 lg:flex-row">
      {fields.map((f) =>
        f.type === "search" ? (
          <Input key={f.name} name={f.name} defaultValue={sp.get(f.name) ?? ""} placeholder={f.placeholder} aria-label={f.label} maxLength={80} className="lg:flex-1" />
        ) : (
          <Select key={f.name} name={f.name} defaultValue={sp.get(f.name) ?? ""} aria-label={f.label} className="lg:w-48">
            <option value="">{f.allLabel}</option>
            {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        ),
      )}
      <div className="flex gap-2">
        <Button type="submit" loading={pending}>Filtrar</Button>
        <Button type="button" variant="secondary" onClick={() => startTransition(() => router.push(basePath))}>Limpar</Button>
      </div>
    </form>
  );
}
