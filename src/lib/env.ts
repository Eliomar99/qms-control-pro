import { z } from "zod";

/**
 * Variáveis públicas (seguras para o navegador). A service_role NUNCA é lida pela
 * aplicação: todas as operações passam pelo usuário autenticado + RLS.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
  NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3000"),
});

const parsed = publicSchema.safeParse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
});

if (!parsed.success) {
  throw new Error(
    `Configuração inválida: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}. Veja .env.example.`,
  );
}

export const publicEnv = parsed.data;
