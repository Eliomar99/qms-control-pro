export const ENTITY_LABELS: Record<string, string> = {
  organizations: "Empresa",
  memberships: "Vínculo de usuário",
  invitations: "Convite",
  subscriptions: "Assinatura",
  projects: "Obra",
  documents: "Documento",
  document_revisions: "Revisão de documento",
  session: "Sessão",
};

const VERB: Record<string, string> = {
  created: "criado(a)",
  updated: "alterado(a)",
  deleted: "excluído(a)",
  obsoleted: "tornado obsoleto",
  downloaded: "baixado(a)",
  organization_selected: "empresa selecionada",
  signed_in: "login",
  signed_out: "logout",
};

export function describeAction(action: string, entityType: string): string {
  const [, verb] = action.split(".");
  if (entityType === "session") return `Sessão: ${VERB[verb] ?? verb}`;
  return `${ENTITY_LABELS[entityType] ?? entityType} ${VERB[verb] ?? verb}`;
}

export const FIELD_LABELS: Record<string, string> = {
  role: "Perfil",
  status: "Situação",
  name: "Nome",
  legal_name: "Razão social",
  tax_id: "CNPJ",
  segment: "Segmento",
  email: "E-mail",
  phone: "Telefone",
  logo_path: "Logo",
  revoked_at: "Revogado em",
  accepted_at: "Aceito em",
  plan_id: "Plano",
  title: "Título",
  code: "Código",
  description: "Descrição",
  document_type: "Tipo",
  project_id: "Obra",
  current_revision_id: "Revisão vigente",
  change_summary: "Alteração",
  review_notes: "Parecer",
  submitted_at: "Enviada em",
  reviewed_at: "Analisada em",
  reviewed_by: "Analisada por",
  client_name: "Cliente",
  manager_id: "Responsável",
  start_date: "Início",
  end_date: "Término",
  city: "Município",
  state: "UF",
  location: "Local",
};
