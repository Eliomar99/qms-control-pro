import { z } from "zod";
import { isValidCnpj, normalizeCnpj } from "@/lib/validation/cnpj";

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo de ${max} caracteres.`)
    .nullish()
    .transform((v) => (v ? v : null));

export const segments = ["construction", "industry", "engineering", "energy", "other"] as const;

export const UFS = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"] as const;

const taxId = z
  .string()
  .trim()
  .nullish()
  .transform((v) => (v ? normalizeCnpj(v) : null))
  .refine((v) => v === null || isValidCnpj(v), "CNPJ inválido.");

export const state = z
  .string()
  .nullish()
  .transform((v) => (v ? v.toUpperCase() : null))
  .refine((v) => v === null || (UFS as readonly string[]).includes(v), "UF inválida.");

const email = z
  .string()
  .trim()
  .nullish()
  .transform((v) => (v ? v.toLowerCase() : null))
  .refine((v) => v === null || z.email().safeParse(v).success, "E-mail inválido.");

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da empresa.").max(120),
  legalName: optionalText(200),
  taxId,
  segment: z.enum(segments, { message: "Selecione o segmento." }),
  email,
  phone: optionalText(30),
  city: optionalText(100),
  state,
});

export const updateOrganizationSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da empresa.").max(120),
  legal_name: optionalText(200),
  tax_id: taxId,
  segment: z.enum(segments),
  email,
  phone: optionalText(30),
  website: optionalText(200),
  address_line: optionalText(200),
  city: optionalText(100),
  state,
  postal_code: z
    .string()
    .nullish()
    .transform((v) => (v ? v.replace(/\D/g, "") : null))
    .refine((v) => v === null || /^\d{8}$/.test(v), "CEP inválido."),
  timezone: z.enum(["America/Sao_Paulo", "America/Manaus", "America/Belem", "America/Fortaleza", "America/Recife", "America/Cuiaba", "America/Porto_Velho", "America/Rio_Branco", "America/Noronha"]),
});

export type CreateOrganizationInput = z.input<typeof createOrganizationSchema>;
export type UpdateOrganizationInput = z.input<typeof updateOrganizationSchema>;
