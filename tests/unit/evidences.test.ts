import { describe, expect, it } from "vitest";
import { evidenceExtension, isImageMime, EVIDENCE_FILE_TYPES } from "@/features/evidences/file-types";
import { registerEvidenceSchema } from "@/features/evidences/schemas";

const UUID = "3f1c2b6e-8a4d-4f7e-9b2a-1c5d6e7f8a9b";

describe("Evidências: tipos de arquivo", () => {
  it("aceita somente fotos e PDF", () => {
    expect(evidenceExtension("Foto.JPG")).toBe("jpg");
    expect(evidenceExtension("laudo.pdf")).toBe("pdf");
    expect(evidenceExtension("planta.dwg")).toBeNull();
    expect(evidenceExtension("planilha.xlsx")).toBeNull();
    expect(evidenceExtension("sem-extensao")).toBeNull();
  });

  it("espelha os tipos MIME do bucket", () => {
    expect(new Set(Object.values(EVIDENCE_FILE_TYPES))).toEqual(new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]));
    expect(isImageMime("image/png")).toBe(true);
    expect(isImageMime("application/pdf")).toBe(false);
  });
});

describe("Evidências: schema de registro", () => {
  const valid = { kind: "nc", parentId: UUID, storagePath: `org/nc/${UUID}/x/foto.png`, fileName: "foto.png" };

  it("normaliza legenda vazia e é idempotente", () => {
    const r = registerEvidenceSchema.parse({ ...valid, caption: "  " });
    expect(r.caption).toBeNull();
    expect(registerEvidenceSchema.parse(r)).toEqual(r);
  });

  it("recusa tipo de registro desconhecido, id inválido e legenda longa", () => {
    expect(registerEvidenceSchema.safeParse({ ...valid, kind: "documents" }).success).toBe(false);
    expect(registerEvidenceSchema.safeParse({ ...valid, parentId: "1" }).success).toBe(false);
    expect(registerEvidenceSchema.safeParse({ ...valid, caption: "x".repeat(301) }).success).toBe(false);
  });
});
