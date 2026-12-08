import { z } from "zod";
import { optionalText } from "@/features/organizations/schemas";
import { optionalUuid } from "@/features/non-conformities/schemas";
import { INSPECTION_TYPES, ITEM_RESULTS } from "./labels";

export const inspectionSchema = z.object({
  project_id: z.uuid({ message: "Selecione a obra." }),
  title: z.string().trim().min(3, "Informe o título (mínimo de 3 caracteres).").max(200, "Máximo de 200 caracteres."),
  inspection_type: z.enum(INSPECTION_TYPES, { message: "Selecione o tipo." }),
  scheduled_date: z.iso.date({ message: "Informe a data programada." }),
  inspector_id: optionalUuid,
  notes: optionalText(4000),
});
export type InspectionInput = z.input<typeof inspectionSchema>;
export type InspectionValues = z.output<typeof inspectionSchema>;

/** Na edição, a obra não muda (preserva o vínculo das RNCs geradas). */
export const inspectionUpdateSchema = inspectionSchema.omit({ project_id: true });
export type InspectionUpdateValues = z.output<typeof inspectionUpdateSchema>;

export const itemSchema = z.object({
  description: z.string().trim().min(3, "Descreva o item (mínimo de 3 caracteres).").max(500, "Máximo de 500 caracteres."),
  criterion: optionalText(500),
});
export type ItemInput = z.input<typeof itemSchema>;

export const itemResultSchema = z
  .object({
    itemId: z.uuid(),
    result: z.enum(ITEM_RESULTS),
    notes: optionalText(2000),
  })
  .refine((v) => v.result !== "nonconforming" || (v.notes?.length ?? 0) >= 3, {
    path: ["notes"],
    message: "Descreva a não conformidade encontrada (ela será a base da RNC).",
  });
