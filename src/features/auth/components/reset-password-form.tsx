"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Alert } from "@/components/ui/alert";
import { PasswordInput } from "./password-input";
import { resetPasswordSchema, type ResetPasswordInput } from "../schemas";
import { updatePasswordAction } from "../actions";

export function ResetPasswordForm() {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const { register, handleSubmit, formState: { errors } } = useForm<ResetPasswordInput, unknown, z.output<typeof resetPasswordSchema>>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const onSubmit = handleSubmit((values) =>
    startTransition(async () => {
      const res = await updatePasswordAction(values);
      if (res && !res.ok) setError(res.error);
    }),
  );

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && <Alert tone="error">{error}</Alert>}
      <FormField label="Nova senha" htmlFor="password" error={errors.password?.message} hint="Mínimo de 10 caracteres, com maiúscula, minúscula e número.">
        <PasswordInput id="password" autoComplete="new-password" autoFocus invalid={!!errors.password} {...register("password")} />
      </FormField>
      <FormField label="Confirmar nova senha" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
        <PasswordInput id="confirmPassword" autoComplete="new-password" invalid={!!errors.confirmPassword} {...register("confirmPassword")} />
      </FormField>
      <Button type="submit" className="w-full" size="lg" loading={pending}>Salvar nova senha</Button>
    </form>
  );
}
