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
import { createOrganizationSchema, segments, UFS, type CreateOrganizationInput } from "../schemas";
import { createOrganizationAction } from "../actions";

export function CreateOrganizationForm() {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const { register, handleSubmit, setError: setFieldError, formState: { errors } } = useForm<CreateOrganizationInput, unknown, z.output<typeof createOrganizationSchema>>({
    resolver: zodResolver(createOrganizationSchema),
    defaultValues: { name: "", segment: undefined, legalName: "", taxId: "", email: "", phone: "", city: "", state: "" },
  });

  const onSubmit = handleSubmit((values) => {
    setError(undefined);
    startTransition(async () => {
      const res = await createOrganizationAction(values);
      if (res && !res.ok) {
        setError(res.error);
        Object.entries(res.fieldErrors ?? {}).forEach(([k, v]) => v?.[0] && setFieldError(k as keyof CreateOrganizationInput, { message: v[0] }));
      }
    });
  });

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Nome da empresa" htmlFor="name" error={errors.name?.message} required className="sm:col-span-2">
          <Input id="name" autoFocus placeholder="Ex.: Construtora Horizonte" invalid={!!errors.name} {...register("name")} />
        </FormField>
        <FormField label="Razão social" htmlFor="legalName" error={errors.legalName?.message}>
          <Input id="legalName" {...register("legalName")} />
        </FormField>
        <FormField label="CNPJ" htmlFor="taxId" error={errors.taxId?.message} hint="Aceita CNPJ numérico ou alfanumérico.">
          <Input id="taxId" placeholder="00.000.000/0000-00" invalid={!!errors.taxId} {...register("taxId")} />
        </FormField>
        <FormField label="Segmento" htmlFor="segment" error={errors.segment?.message} required>
          <Select id="segment" invalid={!!errors.segment} defaultValue="" {...register("segment")}>
            <option value="" disabled>Selecione…</option>
            {segments.map((s) => <option key={s} value={s}>{SEGMENT_LABELS[s]}</option>)}
          </Select>
        </FormField>
        <FormField label="E-mail da empresa" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" invalid={!!errors.email} {...register("email")} />
        </FormField>
        <FormField label="Telefone" htmlFor="phone" error={errors.phone?.message}>
          <Input id="phone" type="tel" {...register("phone")} />
        </FormField>
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <FormField label="Cidade" htmlFor="city" error={errors.city?.message}>
            <Input id="city" {...register("city")} />
          </FormField>
          <FormField label="UF" htmlFor="state" error={errors.state?.message}>
            <Select id="state" defaultValue="" {...register("state")}>
              <option value="">—</option>
              {UFS.map((uf) => <option key={uf}>{uf}</option>)}
            </Select>
          </FormField>
        </div>
      </div>
      <Button type="submit" size="lg" className="w-full" loading={pending}>Criar empresa e iniciar teste grátis</Button>
    </form>
  );
}
