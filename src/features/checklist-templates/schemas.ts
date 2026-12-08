import { z } from "zod";
import { optionalText } from "@/features/organizations/schemas";
import { INSPECTION_TYPES } from "@/features/inspections/labels";

export const templateSchema = z.object({
  name: z.string().trim().min(3, "Informe o nome (mínimo de 3 caracteres).").max(120, "Máximo de 120 caracteres."),
  inspection_type: z
    .union([z.enum(INSPECTION_TYPES), z.literal("")])
    .nullish()
    .transform((v) => (v ? v : null)),
  description: optionalText(1000),
  is_active: z.boolean().default(true),
});
export type TemplateInput = z.input<typeof templateSchema>;
export type TemplateValues = z.output<typeof templateSchema>;

export const moveSchema = z.object({ itemId: z.uuid(), direction: z.enum(["up", "down"]) });
