"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { fail, ok, type ActionResult } from "@/lib/errors";
import { safeNextPath } from "@/lib/utils";
import { logAppEvent } from "@/server/repositories/audit-events";
import { clearActiveOrgCookie } from "@/server/auth/active-org";
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
  type ForgotPasswordInput,
  type LoginInput,
  type ResetPasswordInput,
  type SignupInput,
} from "./schemas";

export async function signInAction(input: LoginInput): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return fail("Verifique os campos informados.", parsed.error.flatten().fieldErrors);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) {
    if (error.code === "email_not_confirmed") return fail("Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.");
    if (error.status === 429) return fail("Muitas tentativas. Aguarde alguns minutos e tente novamente.");
    // Mensagem genérica: não revela se o e-mail existe.
    return fail("E-mail ou senha inválidos.");
  }
  await logAppEvent(supabase, null, "session.signed_in");
  redirect(safeNextPath(parsed.data.next));
}

export async function signUpAction(input: SignupInput): Promise<ActionResult<{ needsConfirmation: boolean }>> {
  const parsed = signupSchema.safeParse(input);
  if (!parsed.success) return fail("Verifique os campos informados.", parsed.error.flatten().fieldErrors);

  const invite = parsed.data.invite || null;
  const next = invite ? `/invite/${invite}` : "/onboarding";

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });

  if (error) {
    if (error.code === "user_already_exists") return fail("Não foi possível concluir o cadastro. Se você já possui conta, faça login.");
    if (error.code === "weak_password") return fail("Senha muito fraca. Escolha uma senha mais forte.");
    if (error.status === 429) return fail("Muitas tentativas. Aguarde alguns minutos e tente novamente.");
    console.error("[auth.signUp]", error);
    return fail("Não foi possível concluir o cadastro. Tente novamente.");
  }

  if (data.session) redirect(next);
  return ok({ needsConfirmation: true }, "Enviamos um link de confirmação para o seu e-mail.");
}

export async function requestPasswordResetAction(input: ForgotPasswordInput): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return fail("Informe um e-mail válido.", parsed.error.flatten().fieldErrors);

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/reset-password`,
  });
  if (error && error.status === 429) return fail("Muitas solicitações. Aguarde alguns minutos e tente novamente.");
  if (error) console.error("[auth.resetPassword]", error);
  // Resposta idêntica exista ou não a conta (evita enumeração de usuários).
  return ok(undefined, "Se houver uma conta com este e-mail, você receberá um link para redefinir a senha.");
}

export async function updatePasswordAction(input: ResetPasswordInput): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return fail("Verifique os campos informados.", parsed.error.flatten().fieldErrors);

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return fail("Link expirado ou inválido. Solicite uma nova redefinição de senha.");

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return fail("A nova senha deve ser diferente da anterior.");
    if (error.code === "weak_password") return fail("Senha muito fraca. Escolha uma senha mais forte.");
    console.error("[auth.updatePassword]", error);
    return fail("Não foi possível alterar a senha. Tente novamente.");
  }
  redirect("/dashboard?password=updated");
}

export async function signOutAction() {
  const supabase = await createClient();
  await logAppEvent(supabase, null, "session.signed_out");
  await supabase.auth.signOut();
  await clearActiveOrgCookie();
  redirect("/login");
}
