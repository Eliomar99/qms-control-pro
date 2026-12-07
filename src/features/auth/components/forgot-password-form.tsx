"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Alert } from "@/components/ui/alert";
import { forgotPasswordSchema, type ForgotPasswordInput } from "../schemas";
import { requestPasswordResetAction } from "../actions";

export function ForgotPasswordForm() {
  const [result, setResult] = useState<{ ok: boolean; message: string }>();
  const [pending, startTransition] = useTransition();
  const { register, handleSubmit, formState: { errors } } = useForm<ForgotPasswordInput, unknown, z.output<typeof forgotPasswordSchema>>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = handleSubmit((values) =>
    startTransition(async () => {
      const res = await requestPasswordResetAction(values);
      setResult(res.ok ? { ok: true, message: res.message ?? "" } : { ok: false, message: res.error });
    }),
  );

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {result && <Alert tone={result.ok ? "success" : "error"}>{result.message}</Alert>}
      <FormField label="E-mail" htmlFor="email" error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" autoFocus invalid={!!errors.email} {...register("email")} />
      </FormField>
      <Button type="submit" className="w-full" size="lg" loading={pending}>Enviar link de redefinição</Button>
    </form>
  );
}
