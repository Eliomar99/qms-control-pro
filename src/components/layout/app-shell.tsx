"use client";

import { useState, type ReactNode } from "react";
import { Menu } from "lucide-react";
import { Sidebar } from "./sidebar";
import { GlobalSearch } from "./global-search";
import { NotificationsBell } from "./notifications-bell";
import { OrgSwitcher } from "./org-switcher";
import { UserMenu } from "./user-menu";
import { ToastProvider } from "@/components/ui/toast";
import type { Permission } from "@/lib/roles";

export interface ShellProps {
  children: ReactNode;
  permissions: Permission[];
  org: { id: string; name: string };
  orgs: { id: string; name: string }[];
  user: { name: string; email: string; roleLabel: string };
  unread: number;
  planLabel: string;
  banner?: ReactNode;
}

export function AppShell({ children, permissions, org, orgs, user, unread, planLabel, banner }: ShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <ToastProvider>
      <Sidebar permissions={permissions} open={menuOpen} onClose={() => setMenuOpen(false)} planLabel={planLabel} />
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur sm:px-6">
          <button onClick={() => setMenuOpen(true)} className="rounded-lg p-2 text-ink-muted hover:bg-brand-50 lg:hidden" aria-label="Abrir menu"><Menu className="size-5" /></button>
          <div className="hidden sm:block"><OrgSwitcher current={org} orgs={orgs} /></div>
          <div className="flex flex-1 justify-center px-2"><GlobalSearch /></div>
          <NotificationsBell initialUnread={unread} />
          <UserMenu {...user} />
        </header>
        {banner}
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">{children}</main>
      </div>
    </ToastProvider>
  );
}
