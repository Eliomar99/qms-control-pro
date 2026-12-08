import { z } from "zod";
import { EVIDENCE_KINDS } from "./file-types";

export const registerEvidenceSchema = z.object({
  kind: z.enum(EVIDENCE_KINDS),
  parentId: z.uuid(),
  storagePath: z.string().min(10).max(400),
  fileName: z.string().trim().min(1, "Nome de arquivo inválido.").max(200, "Nome de arquivo muito longo."),
  caption: z
    .string()
    .trim()
    .max(300, "Máximo de 300 caracteres.")
    .nullish()
    .transform((v) => (v ? v : null)),
});
export type RegisterEvidenceInput = z.input<typeof registerEvidenceSchema>;
