import { z } from "zod";

export const profileSchema = z.object({
  full_name: z.string().trim().min(3, "Informe seu nome completo.").max(120),
  job_title: z.string().trim().max(120).optional().transform((v) => v || null),
  phone: z.string().trim().max(30).optional().transform((v) => v || null),
});

export type ProfileInput = z.input<typeof profileSchema>;
