"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { relativeTime } from "@/lib/format";
import { getNotificationsAction, markNotificationsReadAction } from "@/features/notifications/actions";

type Item = { id: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };

export function NotificationsBell({ initialUnread }: { initialUnread: number }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[] | null>(null);
  const [unread, setUnread] = useState(initialUnread);
  const [error, setError] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setError(false);
    const res = await getNotificationsAction();
    if (res.ok) {
      setItems(res.data.items);
      setUnread(res.data.unread);
    } else setError(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open, load]);

  const markAll = async () => {
    const res = await markNotificationsReadAction();
    if (res.ok) {
      setUnread(0);
      setItems((all) => all?.map((i) => ({ ...i, read_at: i.read_at ?? new Date().toISOString() })) ?? null);
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => { if (!open) load(); setOpen(!open); }}
        className="relative rounded-lg p-2 text-ink-muted hover:bg-brand-50 hover:text-ink"
        aria-label={`Notificações${unread ? ` (${unread} não lidas)` : ""}`}
        aria-expanded={open}
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-brand-900">{unread > 9 ? "9+" : unread}</span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-50 w-[min(92vw,22rem)] overflow-hidden rounded-xl border border-line bg-white shadow-xl animate-fade-in">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold">Notificações</p>
            {unread > 0 && (
              <button onClick={markAll} className="flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline"><CheckCheck className="size-3.5" /> Marcar todas como lidas</button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {error && <p className="px-4 py-6 text-center text-sm text-red-600">Não foi possível carregar as notificações.</p>}
            {!error && items === null && <p className="flex justify-center py-6"><Loader2 className="size-5 animate-spin text-ink-subtle" /></p>}
            {items?.length === 0 && <p className="px-4 py-8 text-center text-sm text-ink-muted">Nenhuma notificação por aqui.</p>}
            {items?.map((n) => {
              const content = (
                <>
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-accent")} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-ink">{n.title}</span>
                    {n.body && <span className="mt-0.5 block text-xs text-ink-muted">{n.body}</span>}
                    <span className="mt-1 block text-[11px] text-ink-subtle">{relativeTime(n.created_at)}</span>
                  </span>
                </>
              );
              const cls = "flex gap-3 border-b border-line/60 px-4 py-3 last:border-0 hover:bg-surface";
              return n.link ? (
                <Link key={n.id} href={n.link} className={cls} onClick={() => { setOpen(false); if (!n.read_at) markNotificationsReadAction([n.id]).then(() => setUnread((u) => Math.max(0, u - 1))); }}>{content}</Link>
              ) : (
                <div key={n.id} className={cls}>{content}</div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
