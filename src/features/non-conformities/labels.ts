import type { Database } from "@/types/database";

type Enums = Database["public"]["Enums"];
export type NcStatus = Enums["nc_status"];
export type NcSeverity = Enums["nc_severity"];
export type NcOrigin = Enums["nc_origin"];
type Tone = "neutral" | "brand" | "lime" | "accent" | "danger";

export const NC_STATUSES = ["open", "analysis", "action_plan", "verification", "closed", "canceled"] as const satisfies readonly NcStatus[];
export const NC_SEVERITIES = ["minor", "major", "critical"] as const satisfies readonly NcSeverity[];
export const NC_ORIGINS = ["internal", "customer_complaint", "supplier", "inspection", "audit", "other"] as const satisfies readonly NcOrigin[];
/** Origens que o usuário escolhe; inspeção e auditoria são definidas pela conclusão desses registros. */
export const NC_MANUAL_ORIGINS = ["internal", "customer_complaint", "supplier", "other"] as const satisfies readonly NcOrigin[];

export const NC_STATUS_LABELS: Record<NcStatus, string> = {
  open: "Aberta",
  analysis: "Em análise",
  action_plan: "Plano de ação",
  verification: "Verificação de eficácia",
  closed: "Encerrada",
  canceled: "Cancelada",
};
export const NC_STATUS_TONES: Record<NcStatus, Tone> = {
  open: "danger",
  analysis: "accent",
  action_plan: "accent",
  verification: "lime",
  closed: "brand",
  canceled: "neutral",
};
export const NC_SEVERITY_LABELS: Record<NcSeverity, string> = { minor: "Menor", major: "Maior", critical: "Crítica" };
export const NC_SEVERITY_TONES: Record<NcSeverity, Tone> = { minor: "neutral", major: "accent", critical: "danger" };
export const NC_ORIGIN_LABELS: Record<NcOrigin, string> = {
  internal: "Interna",
  customer_complaint: "Reclamação de cliente",
  supplier: "Fornecedor",
  inspection: "Inspeção",
  audit: "Auditoria interna",
  other: "Outra",
};

/** Etapas principais exibidas no indicador de progresso. */
export const NC_FLOW: NcStatus[] = ["open", "analysis", "action_plan", "verification", "closed"];
