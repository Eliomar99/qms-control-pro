import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { publicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Cliente Supabase para Server Components, Server Actions e Route Handlers.
 * Usa a chave publicável + sessão do usuário (cookies): todo acesso passa pelo RLS.
 * IP e user-agent do cliente são repassados para a trilha de auditoria.
 */
export async function createClient() {
  // Dados por usuário/empresa: sempre em tempo de requisição (o supabase-js lê o relógio
  // para validar a sessão, o que não pode ocorrer durante a pré-renderização).
  await connection();
  const cookieStore = await cookies();
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "";
  const ua = h.get("user-agent") ?? "";

  return createServerClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Chamado a partir de um Server Component: o proxy renova a sessão.
          }
        },
      },
      global: {
        headers: { "x-qms-client-ip": ip.slice(0, 64), "x-qms-user-agent": ua.slice(0, 500) },
      },
    },
  );
}

export type ServerSupabase = Awaited<ReturnType<typeof createClient>>;
