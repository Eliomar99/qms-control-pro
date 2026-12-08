import type { Database } from "@/types/database";

type Enums = Database["public"]["Enums"];
export type AuditStatus = Enums["quality_audit_status"];
export type AuditType = Enums["quality_audit_type"];
export type FindingType = Enums["audit_finding_type"];
type Tone = "neutral" | "brand" | "lime" | "accent" | "danger";

export const AUDIT_STATUSES = ["planned", "in_progress", "completed", "canceled"] as const satisfies readonly AuditStatus[];
export const AUDIT_TYPES = ["internal", "supplier", "certification", "client"] as const satisfies readonly AuditType[];
export const FINDING_TYPES = ["major_nc", "minor_nc", "observation", "opportunity"] as const satisfies readonly FindingType[];

export const AUDIT_STATUS_LABELS: Record<AuditStatus, string> = {
  planned: "Planejada",
  in_progress: "Em execução",
  completed: "Concluída",
  canceled: "Cancelada",
};
export const AUDIT_STATUS_TONES: Record<AuditStatus, Tone> = { planned: "neutral", in_progress: "accent", completed: "brand", canceled: "neutral" };
export const AUDIT_TYPE_LABELS: Record<AuditType, string> = {
  internal: "Interna (1ª parte)",
  supplier: "Fornecedor (2ª parte)",
  certification: "Preparação para certificação",
  client: "Solicitada pelo cliente",
};
export const FINDING_TYPE_LABELS: Record<FindingType, string> = {
  major_nc: "Não conformidade maior",
  minor_nc: "Não conformidade menor",
  observation: "Observação",
  opportunity: "Oportunidade de melhoria",
};
export const FINDING_TYPE_TONES: Record<FindingType, Tone> = { major_nc: "danger", minor_nc: "accent", observation: "neutral", opportunity: "lime" };
