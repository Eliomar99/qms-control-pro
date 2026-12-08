import type { Database } from "@/types/database";

export type OrgRole = Database["public"]["Enums"]["org_role"];
export type Permission =
  | "org.read" | "org.update" | "org.delete"
  | "members.read" | "members.invite" | "members.manage"
  | "projects.read" | "projects.create" | "projects.update" | "projects.delete"
  | "documents.read" | "documents.create" | "documents.update" | "documents.approve"
  | "audit.read" | "billing.read" | "billing.manage"
  | "ncs.read" | "ncs.create" | "ncs.update" | "ncs.close"
  | "inspections.read" | "inspections.manage" | "checklists.manage"
  | "quality_audits.read" | "quality_audits.manage";

export const ROLES: OrgRole[] = ["owner", "admin", "quality_manager", "editor", "viewer"];

export const ROLE_LABELS: Record<OrgRole, string> = {
  owner: "Proprietário",
  admin: "Administrador",
  quality_manager: "Gestor da Qualidade",
  editor: "Editor",
  viewer: "Visualizador",
};

export const ROLE_DESCRIPTIONS: Record<OrgRole, string> = {
  owner: "Controle total da empresa, incluindo assinatura.",
  admin: "Administra usuários, configurações e todos os módulos.",
  quality_manager: "Gerencia obras, aprova documentos, encerra RNCs e conduz auditorias.",
  editor: "Cadastra documentos, registra e trata RNCs e executa inspeções.",
  viewer: "Somente leitura.",
};

/** Espelha private.role_rank — usado APENAS para exibir opções; o banco decide. */
export const ROLE_RANK: Record<OrgRole, number> = { owner: 100, admin: 80, quality_manager: 60, editor: 40, viewer: 20 };

export function assignableRoles(actor: OrgRole): OrgRole[] {
  if (actor === "owner") return ROLES;
  return ROLES.filter((r) => ROLE_RANK[r] < ROLE_RANK[actor]);
}

export function canManage(actor: OrgRole, target: OrgRole): boolean {
  return actor === "owner" || ROLE_RANK[target] < ROLE_RANK[actor];
}

export const SEGMENT_LABELS: Record<Database["public"]["Enums"]["organization_segment"], string> = {
  construction: "Construção civil",
  industry: "Indústria",
  engineering: "Engenharia",
  energy: "Energia",
  other: "Outro",
};
