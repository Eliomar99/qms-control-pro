import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";

/** Cliente do navegador — usa apenas a chave publicável (RLS aplica-se integralmente). */
export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
