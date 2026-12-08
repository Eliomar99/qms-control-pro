import { describe, expect, it } from "vitest";
import { pdfText } from "@/server/reports/pdf-text";

describe("Relatórios: texto compatível com a fonte do PDF", () => {
  it("preserva acentos do português e pontuação tipográfica", () => {
    expect(pdfText("Ação corretiva — “eficaz”: não conformidade nº 3 · 7,5 m²")).toBe("Ação corretiva — “eficaz”: não conformidade nº 3 · 7,5 m²");
  });

  it("troca símbolos sem glifo por equivalentes e remove o restante", () => {
    expect(pdfText("Cobrimento ≥ 25 mm → ok ✓")).toBe("Cobrimento >= 25 mm -> ok OK");
    expect(pdfText("Obra 🏗️ concluída")).toBe("Obra ?? concluída");
    expect(pdfText(null)).toBe("");
  });

  it("mantém quebras de linha e descarta caracteres de controle", () => {
    expect(pdfText("linha 1\nlinha 2\u0007")).toBe("linha 1\nlinha 2");
  });
});
