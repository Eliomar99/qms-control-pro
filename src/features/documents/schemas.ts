import { z } from "zod";
import { optionalText } from "@/features/organizations/schemas";
import { DOCUMENT_TYPES } from "./labels";

const optionalUuid = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || z.uuid().safeParse(v).success, "Seleção inválida.");

export const documentSchema = z.object({
  code: z.string().trim().toUpperCase().min(1, "Informe o código.").max(60, "Máximo de 60 caracteres.")
    .regex(/^[A-Z0-9][A-Z0-9._/-]*$/, "Use letras, números e . _ / -"),
  title: z.string().trim().min(2, "Informe o título.").max(200, "Máximo de 200 caracteres."),
  description: optionalText(4000),
  document_type: z.enum(DOCUMENT_TYPES, { message: "Selecione o tipo." }),
  project_id: optionalUuid,
});
export type DocumentInput = z.input<typeof documentSchema>;
export type DocumentValues = z.output<typeof documentSchema>;

export const changeSummarySchema = z
  .string()
  .trim()
  .min(3, "Descreva o que mudou nesta revisão.")
  .max(2000, "Máximo de 2000 caracteres.");

/** Formulário da nova revisão (o arquivo é tratado à parte pelo navegador). */
export const revisionFormSchema = z.object({ changeSummary: changeSummarySchema });
export type RevisionFormInput = z.input<typeof revisionFormSchema>;

/** Dados recebidos pela Server Action após o upload ao Storage. */
export const createRevisionSchema = z.object({
  documentId: z.uuid(),
  changeSummary: changeSummarySchema,
  storagePath: z.string().max(500).regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,150}$/, "Arquivo inválido."),
  fileName: z.string().trim().min(1).max(255),
});

export const reviewSchema = z
  .object({
    revisionId: z.uuid(),
    approve: z.boolean(),
    notes: z.string().trim().max(2000, "Máximo de 2000 caracteres.").optional(),
  })
  .refine((v) => v.approve || (v.notes?.length ?? 0) >= 3, { path: ["notes"], message: "Informe o motivo da reprovação." });

export const reasonSchema = z.string().trim().min(3, "Informe o motivo (mínimo de 3 caracteres).").max(2000, "Máximo de 2000 caracteres.");
