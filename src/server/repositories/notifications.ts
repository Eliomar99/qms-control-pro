import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { toAppError } from "@/lib/errors";

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export async function listNotifications(supabase: ServerSupabase, userId: string, limit = 20) {
  const [list, unread] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, type, title, body, link, read_at, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null),
  ]);
  if (list.error) throw toAppError(list.error, "notifications.list");
  return { items: (list.data ?? []) as NotificationItem[], unread: unread.count ?? 0 };
}

export async function markNotificationsRead(supabase: ServerSupabase, userId: string, ids?: string[]) {
  let q = supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).is("read_at", null);
  if (ids && ids.length) q = q.in("id", ids);
  const { error } = await q;
  if (error) throw toAppError(error, "notifications.markRead");
}
