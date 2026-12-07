import { describe, expect, it } from "vitest";
import { formatCnpj, isValidCnpj, normalizeCnpj } from "@/lib/validation/cnpj";

describe("CNPJ", () => {
  it("aceita CNPJ numérico válido", () => {
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
  });
  it("aceita CNPJ alfanumérico válido (exemplo oficial RFB)", () => {
    expect(isValidCnpj("12.ABC.345/01DE-35")).toBe(true);
  });
  it("rejeita dígitos verificadores incorretos e sequências repetidas", () => {
    expect(isValidCnpj("11.222.333/0001-80")).toBe(false);
    expect(isValidCnpj("00000000000000")).toBe(false);
    expect(isValidCnpj("123")).toBe(false);
  });
  it("normaliza e formata", () => {
    expect(normalizeCnpj("12.abc.345/01de-35")).toBe("12ABC34501DE35");
    expect(formatCnpj("11222333000181")).toBe("11.222.333/0001-81");
  });
});
