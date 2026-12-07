"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Alert } from "@/components/ui/alert";
import { PasswordInput } from "@/features/auth/components/password-input";
import { changePasswordAction } from "../actions";

type Values = { currentPassword: string; password: string; confirmPassword: string };

export function ChangePasswordForm() {
  const [result, setResult] = useState<{ ok: boolean; message: string }>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, startTransition] = useTransition();
  const { register, handleSubmit, reset } = useForm<Values>({ defaultValues: { currentPassword: "", password: "", confirmPassword: "" } });
  // Validação no servidor (mesmo schema de senha do cadastro); erros por campo retornam da action.
  const onSubmit = handleSubmit((v) => startTransition(async () => {
    const res = await changePasswordAction(v);
    setFieldErrors(res.ok ? {} : res.fieldErrors ?? {});
    setResult(res.ok ? { ok: true, message: res.message ?? "" } : { ok: false, message: res.error });
    if (res.ok) reset();
  }));
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {result && <Alert tone={result.ok ? "success" : "error"}>{result.message}</Alert>}
      <FormField label="Senha atual" htmlFor="currentPassword" error={fieldErrors.currentPassword?.[0]}><PasswordInput id="currentPassword" autoComplete="current-password" {...register("currentPassword")} /></FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Nova senha" htmlFor="newPassword" error={fieldErrors.password?.[0]} hint="Mínimo de 10 caracteres, com maiúscula, minúscula e número."><PasswordInput id="newPassword" autoComplete="new-password" {...register("password")} /></FormField>
        <FormField label="Confirmar nova senha" htmlFor="confirmNewPassword" error={fieldErrors.confirmPassword?.[0]}><PasswordInput id="confirmNewPassword" autoComplete="new-password" {...register("confirmPassword")} /></FormField>
      </div>
      <div className="flex justify-end"><Button type="submit" variant="secondary" loading={pending}>Alterar senha</Button></div>
    </form>
  );
}
