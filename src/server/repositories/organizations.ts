import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { AppError, toAppError } from "@/lib/errors";
import type { Database } from "@/types/database";

export type Organization = Database["public"]["Tables"]["organizations"]["Row"];
export type OrganizationUpdate = Pick<
  Database["public"]["Tables"]["organizations"]["Update"],
  "name" | "legal_name" | "tax_id" | "segment" | "email" | "phone" | "website" | "address_line" | "city" | "state" | "postal_code" | "timezone" | "logo_path"
>;

export interface CreateOrganizationInput {
  name: string;
  segment: Database["public"]["Enums"]["organization_segment"];
  legalName?: string | null;
  taxId?: string | null;
  email?: string | null;
  phone?: string | null;
  city?: string | null;
  state?: string | null;
}

export async function createOrganization(supabase: ServerSupabase, input: CreateOrganizationInput): Promise<string> {
  const { data, error } = await supabase.rpc("create_organization", {
    p_name: input.name,
    p_segment: input.segment,
    p_legal_name: input.legalName ?? undefined,
    p_tax_id: input.taxId ?? undefined,
    p_email: input.email ?? undefined,
    p_phone: input.phone ?? undefined,
    p_city: input.city ?? undefined,
    p_state: input.state ?? undefined,
  });
  if (error) throw toAppError(error, "organizations.create");
  return data;
}

export async function getOrganization(supabase: ServerSupabase, orgId: string): Promise<Organization> {
  const { data, error } = await supabase.from("organizations").select("*").eq("id", orgId).maybeSingle();
  if (error) throw toAppError(error, "organizations.get");
  if (!data) throw new AppError("Empresa não encontrada.", "not_found");
  return data;
}

export async function updateOrganization(supabase: ServerSupabase, orgId: string, values: OrganizationUpdate) {
  const { data, error } = await supabase.from("organizations").update(values).eq("id", orgId).select("id");
  if (error) throw toAppError(error, "organizations.update");
  // RLS retorna 0 linhas quando o usuário não tem permissão.
  if (!data || data.length === 0) throw new AppError("Você não tem permissão para alterar esta empresa.", "forbidden");
}

export async function getLogoSignedUrl(supabase: ServerSupabase, path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data } = await supabase.storage.from("organization-logos").createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}
