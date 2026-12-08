import { CalendarCheck, ClipboardCheck, FileText, ListChecks, HardHat, LayoutDashboard, TriangleAlert, Users, ShieldCheck, ScrollText, Settings, type LucideIcon } from "lucide-react";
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
    title: "Qualidade",
    items: [
      { href: "/non-conformities", label: "Não conformidades", icon: TriangleAlert, permission: "ncs.read" },
      { href: "/inspections", label: "Inspeções", icon: ClipboardCheck, permission: "inspections.read" },
      { href: "/checklist-templates", label: "Modelos de checklist", icon: ListChecks, permission: "inspections.read" },
      { href: "/internal-audits", label: "Auditorias internas", icon: CalendarCheck, permission: "quality_audits.read" },
    ],
  },
  {
    title: "Administração",
    items: [
      { href: "/members", label: "Usuários", icon: Users, permission: "members.read" },
      { href: "/permissions", label: "Permissões", icon: ShieldCheck },
      { href: "/audit", label: "Trilha de auditoria", icon: ScrollText, permission: "audit.read" },
      { href: "/settings", label: "Configurações", icon: Settings, permission: "org.read" },
    ],
  },
];
