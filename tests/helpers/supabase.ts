import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import type { Database } from "@/types/database";

export type Client = SupabaseClient<Database>;

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variável de ambiente ausente para testes: ${name}`);
  return v;
}

const url = () => env("SUPABASE_URL");
const opts = { auth: { persistSession: false, autoRefreshToken: false } } as const;

/** Cliente com service_role — EXCLUSIVO da suíte de testes (setup/limpeza). */
export function adminClient(): Client {
  return createClient<Database>(url(), env("SUPABASE_SECRET_KEY"), opts);
}

export function anonClient(): Client {
  return createClient<Database>(url(), env("SUPABASE_PUBLISHABLE_KEY"), opts);
}

export const RUN_ID = randomUUID().slice(0, 8);
export const PASSWORD = "Teste@12345678";

export interface TestUser {
  id: string;
  email: string;
  client: Client;
}

export async function createTestUser(label: string): Promise<TestUser> {
  const email = `${label}.${RUN_ID}@qms.test`;
  const admin = adminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: `Usuário ${label}` },
  });
  if (error) throw error;
  const client = anonClient();
  const { error: signInError } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (signInError) throw signInError;
  return { id: data.user.id, email, client };
}

export async function createOrg(user: TestUser, name: string, extra: Partial<{ p_tax_id: string }> = {}) {
  const { data, error } = await user.client.rpc("create_organization", {
    p_name: name,
    p_segment: "construction",
    ...extra,
  });
  if (error) throw error;
  return data as string;
}

/** Adiciona um usuário à empresa pelo fluxo real de convite. */
export async function inviteAndAccept(
  inviter: TestUser,
  orgId: string,
  invitee: TestUser,
  role: Database["public"]["Enums"]["org_role"],
) {
  const { data, error } = await inviter.client.rpc("create_invitation", {
    p_org: orgId,
    p_email: invitee.email,
    p_role: role,
  });
  if (error) throw error;
  const token = data[0].token;
  const { error: acceptError } = await invitee.client.rpc("accept_invitation", { p_token: token });
  if (acceptError) throw acceptError;
  return token;
}

export async function membershipOf(orgId: string, userId: string) {
  const { data, error } = await adminClient()
    .from("memberships")
    .select("*")
    .eq("organization_id", orgId)
    .eq("user_id", userId)
    .single();
  if (error) throw error;
  return data;
}

/** Conteúdo mínimo de um PDF válido (assinatura %PDF). */
export const PDF_BYTES = new TextEncoder().encode("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

/** Envia um arquivo à pasta do documento pelo Storage real e retorna o caminho. */
export async function uploadDocumentFile(
  user: TestUser,
  orgId: string,
  documentId: string,
  opts: { name?: string; contentType?: string; bytes?: Uint8Array } = {},
) {
  const name = opts.name ?? "revisao.pdf";
  const path = `${orgId}/${documentId}/${randomUUID()}/${name}`;
  const { error } = await user.client.storage
    .from("documents")
    .upload(path, opts.bytes ?? PDF_BYTES, { contentType: opts.contentType ?? "application/pdf", upsert: false });
  return { path, error };
}

/** Cria uma revisão com arquivo anexado (fluxo real: upload + insert sob RLS). */
export async function createRevisionWithFile(user: TestUser, orgId: string, documentId: string, summary: string) {
  const { path, error: upErr } = await uploadDocumentFile(user, orgId, documentId);
  if (upErr) throw upErr;
  const { data, error } = await user.client
    .from("document_revisions")
    .insert({ organization_id: orgId, document_id: documentId, change_summary: summary, storage_path: path, file_name: "revisao.pdf" })
    .select("id, revision_number, status, file_size_bytes, mime_type")
    .single();
  if (error) throw error;
  return data;
}
