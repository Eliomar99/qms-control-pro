import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { toAppError } from "@/lib/errors";

export interface SearchResult {
  kind: "project" | "document" | "non_conformity" | "inspection" | "quality_audit" | "member";
  id: string;
  title: string;
  subtitle: string | null;
  href: string;
}

export async function globalSearch(supabase: ServerSupabase, orgId: string, query: string): Promise<SearchResult[]> {
  const { data, error } = await supabase.rpc("global_search", { p_org: orgId, p_query: query });
  if (error) throw toAppError(error, "search.global");
  return (data ?? []) as SearchResult[];
}
