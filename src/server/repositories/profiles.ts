import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { AppError, toAppError } from "@/lib/errors";

export async function getMyProfile(supabase: ServerSupabase, userId: string) {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, job_title, phone, last_organization_id")
    .eq("id", userId)
    .single();
  if (error) throw toAppError(error, "profiles.getMine");
  return data;
}

export async function updateMyProfile(
  supabase: ServerSupabase,
  userId: string,
  values: { full_name?: string; job_title?: string | null; phone?: string | null; last_organization_id?: string | null },
) {
  const { data, error } = await supabase.from("profiles").update(values).eq("id", userId).select("id");
  if (error) throw toAppError(error, "profiles.update");
  if (!data?.length) throw new AppError("Perfil não encontrado.", "not_found");
}
