import { z } from "zod";

export const roleSchema = z.enum(["owner", "admin", "quality_manager", "editor", "viewer"]);

export const inviteSchema = z.object({
  email: z.email("Informe um e-mail válido.").max(200).transform((v) => v.trim().toLowerCase()),
  role: roleSchema.exclude(["owner"], { message: "Selecione um perfil." }),
});

export const updateRoleSchema = z.object({ membershipId: z.uuid(), role: roleSchema });
export const memberIdSchema = z.object({ membershipId: z.uuid() });
export const setStatusSchema = z.object({ membershipId: z.uuid(), status: z.enum(["active", "suspended"]) });

export type InviteInput = z.input<typeof inviteSchema>;
