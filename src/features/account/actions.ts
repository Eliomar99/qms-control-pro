"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { errorMessage, fail, ok, type ActionResult } from "@/lib/errors";
import { getCurrentUser } from "@/server/auth/session";
import { updateMyProfile } from "@/server/repositories/profiles";
import { passwordSchema } from "@/features/auth/schemas";
import { profileSchema } from "./schemas";

export async function updateProfileAction(input: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return fail("Sua sessão expirou. Entre novamente.");
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return fail("Verifique os campos informados.", parsed.error.flatten().fieldErrors);
  try {
    await updateMyProfile(await createClient(), user.id, parsed.data);
    revalidatePath("/", "layout");
    return ok(undefined, "Perfil atualizado.");
  } catch (e) {
    return fail(errorMessage(e));
  }
}

const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, "Informe a senha atual."), password: passwordSchema, confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, { path: ["confirmPassword"], message: "As senhas não conferem." });

export async function changePasswordAction(input: z.input<typeof changePasswordSchema>): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user?.email) return fail("Sua sessão expirou. Entre novamente.");
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) return fail("Verifique os campos informados.", parsed.error.flatten().fieldErrors);

  const supabase = await createClient();
  // Reautenticação: confirma a senha atual antes de trocar.
  const { error: reauthError } = await supabase.auth.signInWithPassword({ email: user.email, password: parsed.data.currentPassword });
  if (reauthError) return fail("Senha atual incorreta.", { currentPassword: ["Senha atual incorreta."] });

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return fail("A nova senha deve ser diferente da atual.");
    return fail("Não foi possível alterar a senha.");
  }
  return ok(undefined, "Senha alterada com sucesso.");
}
