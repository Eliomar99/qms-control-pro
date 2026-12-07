"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { errorMessage, fail, ok, type ActionResult } from "@/lib/errors";
import { getCurrentUser } from "@/server/auth/session";
import { listNotifications, markNotificationsRead, type NotificationItem } from "@/server/repositories/notifications";

export async function getNotificationsAction(): Promise<ActionResult<{ items: NotificationItem[]; unread: number }>> {
  const user = await getCurrentUser();
  if (!user) return fail("Sessão expirada.");
  try {
    return ok(await listNotifications(await createClient(), user.id));
  } catch (e) {
    return fail(errorMessage(e));
  }
}

export async function markNotificationsReadAction(ids?: string[]): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return fail("Sessão expirada.");
  if (ids && !z.array(z.uuid()).max(100).safeParse(ids).success) return fail("Dados inválidos.");
  try {
    await markNotificationsRead(await createClient(), user.id, ids);
    return ok(undefined);
  } catch (e) {
    return fail(errorMessage(e));
  }
}
