import { z } from "zod";
import { optionalText } from "@/features/organizations/schemas";
import { NC_MANUAL_ORIGINS, NC_SEVERITIES, NC_STATUSES } from "./labels";

export const optionalUuid = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || z.uuid().safeParse(v).success, "Seleção inválida.");

export const optionalDate = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || z.iso.date().safeParse(v).success, "Data inválida.");

const base = {
  title: z.string().trim().min(3, "Informe um título (mínimo de 3 caracteres).").max(200, "Máximo de 200 caracteres."),
  description: z.string().trim().min(3, "Descreva a não conformidade.").max(4000, "Máximo de 4000 caracteres."),
  severity: z.enum(NC_SEVERITIES, { message: "Selecione a gravidade." }),
  project_id: optionalUuid,
  due_date: optionalDate,
  responsible_id: optionalUuid,
  immediate_action: optionalText(4000),
};

export const ncCreateSchema = z
  .object({
    ...base,
    origin: z.enum(NC_MANUAL_ORIGINS, { message: "Selecione a origem." }),
    detected_at: z.iso.date({ message: "Informe a data da detecção." }),
  })
  .refine((v) => !v.due_date || v.due_date >= v.detected_at, { path: ["due_date"], message: "O prazo deve ser posterior à detecção." });
export type NcCreateInput = z.input<typeof ncCreateSchema>;
export type NcCreateValues = z.output<typeof ncCreateSchema>;

export const ncUpdateSchema = z.object({
  ...base,
  root_cause: optionalText(4000),
  corrective_action: optionalText(4000),
});
export type NcUpdateInput = z.input<typeof ncUpdateSchema>;
export type NcUpdateValues = z.output<typeof ncUpdateSchema>;

export const ncTransitionSchema = z.object({
  id: z.uuid(),
  to: z.enum(NC_STATUSES),
  notes: z.string().trim().max(2000, "Máximo de 2000 caracteres.").optional(),
});
