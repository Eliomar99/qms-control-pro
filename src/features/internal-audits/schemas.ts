import { z } from "zod";
import { optionalText } from "@/features/organizations/schemas";
import { optionalUuid } from "@/features/non-conformities/schemas";
import { AUDIT_TYPES, FINDING_TYPES } from "./labels";

export const auditSchema = z.object({
  title: z.string().trim().min(3, "Informe o título (mínimo de 3 caracteres).").max(200, "Máximo de 200 caracteres."),
  audit_type: z.enum(AUDIT_TYPES, { message: "Selecione o tipo." }),
  standard: optionalText(120),
  scope: z.string().trim().min(3, "Descreva o escopo da auditoria.").max(4000, "Máximo de 4000 caracteres."),
  project_id: optionalUuid,
  lead_auditor_id: optionalUuid,
  planned_date: z.iso.date({ message: "Informe a data planejada." }),
});
export type AuditInput = z.input<typeof auditSchema>;
export type AuditValues = z.output<typeof auditSchema>;

export const findingSchema = z.object({
  finding_type: z.enum(FINDING_TYPES, { message: "Selecione o tipo de constatação." }),
  clause: optionalText(40),
  description: z.string().trim().min(3, "Descreva a constatação.").max(4000, "Máximo de 4000 caracteres."),
  evidence: optionalText(4000),
});
export type FindingInput = z.input<typeof findingSchema>;
export type FindingValues = z.output<typeof findingSchema>;
