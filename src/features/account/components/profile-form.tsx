"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Alert } from "@/components/ui/alert";
import { profileSchema, type ProfileInput } from "../schemas";
import { updateProfileAction } from "../actions";

export function ProfileForm({ initial, email }: { initial: { full_name: string; job_title: string | null; phone: string | null }; email: string }) {
  const [result, setResult] = useState<{ ok: boolean; message: string }>();
  const [pending, startTransition] = useTransition();
  const { register, handleSubmit, reset, formState: { errors, isDirty } } = useForm<ProfileInput, unknown, z.output<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: initial.full_name, job_title: initial.job_title ?? "", phone: initial.phone ?? "" },
  });
  const onSubmit = handleSubmit((v) => startTransition(async () => {
    const res = await updateProfileAction(v);
    setResult(res.ok ? { ok: true, message: res.message ?? "Salvo." } : { ok: false, message: res.error });
    if (res.ok) reset(undefined, { keepValues: true });
  }));
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {result && <Alert tone={result.ok ? "success" : "error"}>{result.message}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Nome completo" htmlFor="full_name" error={errors.full_name?.message} required><Input id="full_name" invalid={!!errors.full_name} {...register("full_name")} /></FormField>
        <FormField label="E-mail" htmlFor="acc-email" hint="Alteração de e-mail disponível em breve."><Input id="acc-email" value={email} disabled readOnly /></FormField>
        <FormField label="Cargo" htmlFor="job_title" error={errors.job_title?.message}><Input id="job_title" {...register("job_title")} /></FormField>
        <FormField label="Telefone" htmlFor="phone" error={errors.phone?.message}><Input id="phone" type="tel" {...register("phone")} /></FormField>
      </div>
      <div className="flex justify-end"><Button type="submit" loading={pending} disabled={!isDirty}>Salvar perfil</Button></div>
    </form>
  );
}
