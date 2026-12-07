"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Alert } from "@/components/ui/alert";
import { SEGMENT_LABELS } from "@/lib/roles";
import { formatCnpj } from "@/lib/validation/cnpj";
import { segments, UFS, updateOrganizationSchema, type UpdateOrganizationInput } from "../schemas";
import { updateOrganizationAction } from "../actions";

const TIMEZONES = [
  ["America/Sao_Paulo", "Brasília (UTC−3)"],
  ["America/Manaus", "Manaus (UTC−4)"],
  ["America/Cuiaba", "Cuiabá (UTC−4)"],
  ["America/Porto_Velho", "Porto Velho (UTC−4)"],
  ["America/Rio_Branco", "Rio Branco (UTC−5)"],
  ["America/Belem", "Belém (UTC−3)"],
  ["America/Fortaleza", "Fortaleza (UTC−3)"],
  ["America/Recife", "Recife (UTC−3)"],
  ["America/Noronha", "Fernando de Noronha (UTC−2)"],
] as const;

export interface OrgFormValues {
  name: string;
  legal_name: string | null;
  tax_id: string | null;
  segment: (typeof segments)[number];
  email: string | null;
  phone: string | null;
  website: string | null;
  address_line: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  timezone: string;
}

export function OrganizationSettingsForm({ initial, readOnly }: { initial: OrgFormValues; readOnly: boolean }) {
  const [result, setResult] = useState<{ ok: boolean; message: string }>();
  const [pending, startTransition] = useTransition();
  const { register, handleSubmit, formState: { errors, isDirty }, reset } = useForm<UpdateOrganizationInput, unknown, z.output<typeof updateOrganizationSchema>>({
    resolver: zodResolver(updateOrganizationSchema),
    defaultValues: {
      ...Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, v ?? ""])),
      tax_id: initial.tax_id ? formatCnpj(initial.tax_id) : "",
    } as UpdateOrganizationInput,
  });

  const onSubmit = handleSubmit((values) =>
    startTransition(async () => {
      const res = await updateOrganizationAction(values);
      setResult(res.ok ? { ok: true, message: res.message ?? "Salvo." } : { ok: false, message: res.error });
      if (res.ok) reset(undefined, { keepValues: true });
    }),
  );

  const field = (name: keyof UpdateOrganizationInput) => ({ id: `org-${name}`, disabled: readOnly, invalid: !!errors[name], ...register(name) });

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {result && <Alert tone={result.ok ? "success" : "error"}>{result.message}</Alert>}
      {readOnly && <Alert tone="info">Seu perfil permite apenas visualizar estas informações.</Alert>}
      <fieldset className="grid gap-4 sm:grid-cols-2" disabled={readOnly}>
        <FormField label="Nome fantasia" htmlFor="org-name" error={errors.name?.message} required><Input {...field("name")} /></FormField>
        <FormField label="Razão social" htmlFor="org-legal_name" error={errors.legal_name?.message}><Input {...field("legal_name")} /></FormField>
        <FormField label="CNPJ" htmlFor="org-tax_id" error={errors.tax_id?.message}><Input {...field("tax_id")} placeholder="00.000.000/0000-00" /></FormField>
        <FormField label="Segmento" htmlFor="org-segment" error={errors.segment?.message} required>
          <Select {...field("segment")}>{segments.map((s) => <option key={s} value={s}>{SEGMENT_LABELS[s]}</option>)}</Select>
        </FormField>
        <FormField label="E-mail" htmlFor="org-email" error={errors.email?.message}><Input type="email" {...field("email")} /></FormField>
        <FormField label="Telefone" htmlFor="org-phone" error={errors.phone?.message}><Input type="tel" {...field("phone")} /></FormField>
        <FormField label="Site" htmlFor="org-website" error={errors.website?.message}><Input {...field("website")} placeholder="https://" /></FormField>
        <FormField label="Fuso horário" htmlFor="org-timezone" error={errors.timezone?.message} hint="Usado nos indicadores mensais do dashboard.">
          <Select {...field("timezone")}>{TIMEZONES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        </FormField>
        <FormField label="Endereço" htmlFor="org-address_line" error={errors.address_line?.message} className="sm:col-span-2"><Input {...field("address_line")} /></FormField>
        <FormField label="Cidade" htmlFor="org-city" error={errors.city?.message}><Input {...field("city")} /></FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="UF" htmlFor="org-state" error={errors.state?.message}>
            <Select {...field("state")}><option value="">—</option>{UFS.map((uf) => <option key={uf}>{uf}</option>)}</Select>
          </FormField>
          <FormField label="CEP" htmlFor="org-postal_code" error={errors.postal_code?.message}><Input {...field("postal_code")} inputMode="numeric" /></FormField>
        </div>
      </fieldset>
      {!readOnly && (
        <div className="flex justify-end border-t border-line pt-4">
          <Button type="submit" loading={pending} disabled={!isDirty}>Salvar alterações</Button>
        </div>
      )}
    </form>
  );
}
