import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";

type AppEvent = "session.organization_selected" | "session.signed_in" | "session.signed_out";

/** Registra eventos de sessão. Falhas não interrompem o fluxo do usuário, mas são logadas. */
export async function logAppEvent(supabase: ServerSupabase, orgId: string | null, action: AppEvent, metadata: Record<string, unknown> = {}) {
  const { error } = await supabase.rpc("log_app_event", {
    p_org: orgId as string,
    p_action: action,
    p_metadata: metadata as never,
  });
  if (error) console.error("[audit.logAppEvent]", error);
}
