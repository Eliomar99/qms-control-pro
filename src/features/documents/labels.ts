import type { Database } from "@/types/database";

type Enums = Database["public"]["Enums"];
export type DocumentStatus = Enums["document_status"];
export type RevisionStatus = Enums["revision_status"];
type Tone = "neutral" | "brand" | "lime" | "accent" | "danger";

export const DOCUMENT_TYPES = [
  "procedure", "work_instruction", "form", "record", "manual", "policy",
  "plan", "specification", "drawing", "report", "other",
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  procedure: "Procedimento",
  work_instruction: "Instrução de trabalho",
  form: "Formulário",
  record: "Registro",
  manual: "Manual",
  policy: "Política",
  plan: "Plano",
  specification: "Especificação",
  drawing: "Desenho / projeto",
  report: "Relatório",
  other: "Outro",
};

export const DOCUMENT_STATUSES = ["draft", "in_review", "approved", "rejected", "obsolete"] as const satisfies readonly DocumentStatus[];

export const DOCUMENT_STATUS_LABELS: Record<DocumentStatus, string> = {
  draft: "Rascunho",
  in_review: "Em análise",
  approved: "Aprovado",
  rejected: "Reprovado",
  obsolete: "Obsoleto",
};

export const DOCUMENT_STATUS_TONES: Record<DocumentStatus, Tone> = {
  draft: "neutral",
  in_review: "accent",
  approved: "brand",
  rejected: "danger",
  obsolete: "neutral",
};

export const REVISION_STATUS_LABELS: Record<RevisionStatus, string> = {
  draft: "Rascunho",
  in_review: "Em análise",
  approved: "Vigente",
  rejected: "Reprovada",
  superseded: "Substituída",
  canceled: "Cancelada",
};

export const REVISION_STATUS_TONES: Record<RevisionStatus, Tone> = {
  draft: "neutral",
  in_review: "accent",
  approved: "brand",
  rejected: "danger",
  superseded: "neutral",
  canceled: "neutral",
};

/** "Rev. 00", "Rev. 01"… */
export const revisionLabel = (n: number) => `Rev. ${String(n).padStart(2, "0")}`;
