import { describe, expect, it } from "vitest";
import { createOrganizationSchema, updateOrganizationSchema } from "@/features/organizations/schemas";
import { profileSchema } from "@/features/account/schemas";
import { inviteSchema } from "@/features/members/schemas";
import { signupSchema } from "@/features/auth/schemas";

/**
 * O formulário valida no navegador e envia a SAÍDA do schema para a Server Action,
 * que valida de novo. Portanto parse(parse(x)) precisa ser válido e estável.
 */
describe("schemas são idempotentes (cliente → servidor)", () => {
  it("cadastro de empresa com campos opcionais vazios", () => {
    const first = createOrganizationSchema.parse({ name: " Alfa ", segment: "energy", legalName: "", taxId: "", email: "", phone: "", city: "", state: "" });
    expect(first).toMatchObject({ name: "Alfa", legalName: null, taxId: null, email: null, state: null });
    expect(createOrganizationSchema.parse(first)).toEqual(first);
  });

  it("normaliza CNPJ, UF e e-mail", () => {
    const out = createOrganizationSchema.parse({ name: "Beta", segment: "industry", taxId: "11.222.333/0001-81", state: "sp", email: "Contato@Beta.com.BR" });
    expect(out).toMatchObject({ taxId: "11222333000181", state: "SP", email: "contato@beta.com.br" });
  });

  it("rejeita CNPJ, UF e CEP inválidos", () => {
    const r = updateOrganizationSchema.safeParse({ name: "Gama", segment: "other", timezone: "America/Sao_Paulo", tax_id: "11222333000180", state: "XX", postal_code: "123" });
    expect(r.success).toBe(false);
    const fields = r.success ? [] : r.error.issues.map((i) => i.path[0]);
    expect(fields).toEqual(expect.arrayContaining(["tax_id", "state", "postal_code"]));
  });

  it("perfil aceita nulos já transformados", () => {
    const first = profileSchema.parse({ full_name: "Ana Souza", job_title: "", phone: "" });
    expect(profileSchema.parse(first)).toEqual({ full_name: "Ana Souza", job_title: null, phone: null });
  });

  it("convite não permite perfil de proprietário", () => {
    expect(inviteSchema.safeParse({ email: "a@b.com", role: "owner" }).success).toBe(false);
    expect(inviteSchema.parse({ email: " A@B.com ", role: "editor" }).email).toBe("a@b.com");
  });

  it("cadastro exige senha forte, confirmação e aceite dos termos", () => {
    const base = { fullName: "Ana Souza", email: "ana@x.com", password: "Qualidade@2026", confirmPassword: "Qualidade@2026", acceptTerms: true };
    expect(signupSchema.safeParse(base).success).toBe(true);
    expect(signupSchema.safeParse({ ...base, password: "fraca", confirmPassword: "fraca" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...base, confirmPassword: "Outra@20260" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...base, acceptTerms: false }).success).toBe(false);
  });
});
