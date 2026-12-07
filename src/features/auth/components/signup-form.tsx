"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Alert } from "@/components/ui/alert";
import { PasswordInput } from "./password-input";
import { signupSchema, type SignupInput } from "../schemas";
import { signUpAction } from "../actions";

export function SignupForm({ invite, email }: { invite?: string; email?: string }) {
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState<string>();
  const [pending, startTransition] = useTransition();
  const { register, handleSubmit, formState: { errors } } = useForm<SignupInput, unknown, z.output<typeof signupSchema>>({
    resolver: zodResolver(signupSchema),
    defaultValues: { fullName: "", email: email ?? "", password: "", confirmPassword: "", acceptTerms: false, invite: invite ?? "" },
  });

  const onSubmit = handleSubmit((values) => {
    setError(undefined);
    startTransition(async () => {
      const res = await signUpAction(values);
      if (!res) return;
      if (!res.ok) setError(res.error);
      else setSent(res.message);
    });
  });

  if (sent) {
    return (
      <div className="rounded-xl border border-line bg-white p-6 text-center">
        <MailCheck className="mx-auto mb-3 size-10 text-brand-600" />
        <p className="font-medium">Confirme seu e-mail</p>
        <p className="mt-1 text-sm text-ink-muted">{sent}</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && <Alert tone="error">{error}</Alert>}
      <FormField label="Nome completo" htmlFor="fullName" error={errors.fullName?.message} required>
        <Input id="fullName" autoComplete="name" autoFocus invalid={!!errors.fullName} {...register("fullName")} />
      </FormField>
      <FormField label="E-mail corporativo" htmlFor="email" error={errors.email?.message} required>
        <Input id="email" type="email" autoComplete="email" readOnly={!!email} invalid={!!errors.email} {...register("email")} />
      </FormField>
      <FormField label="Senha" htmlFor="password" error={errors.password?.message} hint="Mínimo de 10 caracteres, com maiúscula, minúscula e número." required>
        <PasswordInput id="password" autoComplete="new-password" invalid={!!errors.password} {...register("password")} />
      </FormField>
      <FormField label="Confirmar senha" htmlFor="confirmPassword" error={errors.confirmPassword?.message} required>
        <PasswordInput id="confirmPassword" autoComplete="new-password" invalid={!!errors.confirmPassword} {...register("confirmPassword")} />
      </FormField>
      <div>
        <label className="flex items-start gap-2 text-sm text-ink-muted">
          <input type="checkbox" className="mt-0.5 size-4 rounded border-line accent-brand-600" {...register("acceptTerms")} />
          Li e aceito os termos de uso e a política de privacidade (LGPD).
        </label>
        {errors.acceptTerms && <p className="mt-1 text-xs text-red-600" role="alert">{errors.acceptTerms.message}</p>}
      </div>
      <input type="hidden" {...register("invite")} />
      <Button type="submit" className="w-full" size="lg" loading={pending}>Criar conta</Button>
    </form>
  );
}
