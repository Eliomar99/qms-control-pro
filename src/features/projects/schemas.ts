import { z } from "zod";
import { optionalText, state } from "@/features/organizations/schemas";
import { PROJECT_STATUSES } from "./labels";

const optionalDate = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || z.iso.date().safeParse(v).success, "Data inválida.");

const optionalUuid = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || z.uuid().safeParse(v).success, "Seleção inválida.");

// Idempotente: o servidor revalida a saída já transformada pelo cliente.
export const projectSchema = z
  .object({
    code: z.string().trim().toUpperCase().min(1, "Informe o código.").max(40, "Máximo de 40 caracteres.")
      .regex(/^[A-Z0-9][A-Z0-9._/-]*$/, "Use letras, números e . _ / -"),
    name: z.string().trim().min(2, "Informe o nome da obra.").max(160, "Máximo de 160 caracteres."),
    description: optionalText(4000),
    client_name: optionalText(160),
    location: optionalText(200),
    city: optionalText(100),
    state,
    status: z.enum(PROJECT_STATUSES, { message: "Selecione a situação." }),
    start_date: optionalDate,
    end_date: optionalDate,
    manager_id: optionalUuid,
  })
  .refine((v) => !v.start_date || !v.end_date || v.end_date >= v.start_date, {
    path: ["end_date"],
    message: "A previsão de término deve ser posterior ao início.",
  });

export type ProjectInput = z.input<typeof projectSchema>;
export type ProjectValues = z.output<typeof projectSchema>;
