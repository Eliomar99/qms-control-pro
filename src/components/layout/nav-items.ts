import { FileText, HardHat, LayoutDashboard, Users, ShieldCheck, ScrollText, Settings, type LucideIcon } from "lucide-react";
import type { Permission } from "@/lib/roles";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  permission?: Permission;
}

export const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  { title: "Visão geral", items: [{ href: "/dashboard", label: "Dashboard executivo", icon: LayoutDashboard }] },
  {
    title: "Operação",
    items: [
      { href: "/projects", label: "Obras", icon: HardHat, permission: "projects.read" },
      { href: "/documents", label: "Documentos", icon: FileText, permission: "documents.read" },
    ],
  },
  {
    title: "Administração",
    items: [
      { href: "/members", label: "Usuários", icon: Users, permission: "members.read" },
      { href: "/permissions", label: "Permissões", icon: ShieldCheck },
      { href: "/audit", label: "Auditoria", icon: ScrollText, permission: "audit.read" },
      { href: "/settings", label: "Configurações", icon: Settings, permission: "org.read" },
    ],
  },
];
