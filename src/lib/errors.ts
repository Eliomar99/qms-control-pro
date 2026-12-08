import type { PostgrestError, AuthError } from "@supabase/supabase-js";

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };

export const ok = <T,>(data: T, message?: string): ActionResult<T> => ({ ok: true, data, message });
export const fail = (error: string, fieldErrors?: Record<string, string[] | undefined>): ActionResult<never> => ({
  ok: false,
  error,
  fieldErrors,
});

/** Erro de domínio com mensagem segura para exibir ao usuário. */
export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: "forbidden" | "not_found" | "validation" | "conflict" | "unexpected" = "unexpected",
  ) {
    super(message);
  }
}

// Códigos levantados pelas nossas funções SQL com mensagens já em português.
const DOMAIN_CODES = new Set(["P0001", "P0002", "22023", "42501"]);

export function toAppError(error: PostgrestError | AuthError | Error | null | undefined, context: string): AppError {
  if (!error) return new AppError("Erro desconhecido.");
  const e = error as PostgrestError;
  if (e.code && DOMAIN_CODES.has(e.code) && e.message && !e.message.startsWith("permission denied") && !e.message.startsWith("new row violates")) {
    return new AppError(e.message, e.code === "42501" ? "forbidden" : e.code === "P0002" ? "not_found" : "validation");
  }
  if (e.code === "42501") return new AppError("Você não tem permissão para esta operação.", "forbidden");
  if (e.code === "23505") return new AppError("Já existe um registro com estes dados.", "conflict");
  if (e.code === "23503") return new AppError("Este registro possui vínculos e não pode ser excluído.", "conflict");
  // Gatilhos do banco usam 23514 com mensagem própria em português.
  if (e.code === "23514" && e.message && !e.message.startsWith("new row") && !e.message.includes("violates")) {
    return new AppError(e.message, "validation");
  }
  if (e.code === "23514" || e.code === "22P02") return new AppError("Dados inválidos.", "validation");
  console.error(`[${context}]`, error);
  return new AppError("Não foi possível concluir a operação. Tente novamente.");
}

export function errorMessage(err: unknown): string {
  if (err instanceof AppError) return err.message;
  console.error(err);
  return "Não foi possível concluir a operação. Tente novamente.";
}
