import { describe, expect, it } from "vitest";
import { contentMatchesExtension, fileExtension, storageFileName } from "@/features/documents/file-types";
import { createRevisionSchema, documentSchema, reviewSchema } from "@/features/documents/schemas";
import { projectSchema } from "@/features/projects/schemas";

const bytes = (...b: number[]) => new Uint8Array(b);
const text = (s: string) => new TextEncoder().encode(s);

describe("tipos de arquivo", () => {
  it("aceita apenas extensões da lista", () => {
    expect(fileExtension("Planta Baixa.DWG")).toBe("dwg");
    expect(fileExtension("procedimento.pdf")).toBe("pdf");
    expect(fileExtension("virus.exe")).toBeNull();
    expect(fileExtension("sem-extensao")).toBeNull();
    expect(fileExtension("relatorio.pdf.exe")).toBeNull();
  });

  it("gera nome seguro para o Storage preservando a extensão", () => {
    expect(storageFileName("Procedimento de Concretagem (rev 2).PDF")).toBe("Procedimento-de-Concretagem-rev-2.pdf");
    expect(storageFileName("Ação Inspeção ç.xlsx")).toBe("Acao-Inspecao-c.xlsx");
    expect(storageFileName("../../etc/passwd.pdf")).toBe("etc-passwd.pdf");
    expect(storageFileName("....pdf")).toBe("arquivo.pdf");
    expect(storageFileName("a".repeat(300) + ".pdf").length).toBeLessThanOrEqual(104);
  });

  it("confere assinatura binária com a extensão", () => {
    expect(contentMatchesExtension("pdf", text("%PDF-1.7\n"))).toBe(true);
    expect(contentMatchesExtension("pdf", bytes(0x4d, 0x5a, 0x90, 0x00))).toBe(false); // executável "MZ"
    expect(contentMatchesExtension("png", bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe(true);
    expect(contentMatchesExtension("jpg", bytes(0xff, 0xd8, 0xff, 0xe0))).toBe(true);
    expect(contentMatchesExtension("docx", bytes(0x50, 0x4b, 0x03, 0x04))).toBe(true);
    expect(contentMatchesExtension("doc", bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1))).toBe(true);
    expect(contentMatchesExtension("dwg", text("AC1032"))).toBe(true);
    expect(contentMatchesExtension("dxf", text("  0\r\nSECTION\r\n  2\r\nHEADER"))).toBe(true);
    expect(contentMatchesExtension("dxf", text("<html>"))).toBe(false);
    expect(contentMatchesExtension("webp", text("RIFF\u0000\u0000\u0000\u0000WEBPVP8 "))).toBe(true);
  });
});

describe("schemas de obras e documentos", () => {
  it("obra: normaliza código e é idempotente (servidor revalida a saída do cliente)", () => {
    const out = projectSchema.parse({ code: " ob-01 ", name: "Edifício Aurora", status: "active", state: "sp", city: "", start_date: "", end_date: "", manager_id: "" });
    expect(out).toMatchObject({ code: "OB-01", state: "SP", city: null, start_date: null, manager_id: null });
    expect(projectSchema.parse(out)).toEqual(out);
  });

  it("obra: término não pode ser anterior ao início", () => {
    const r = projectSchema.safeParse({ code: "OB", name: "Obra", status: "planning", start_date: "2026-12-10", end_date: "2026-12-01" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["end_date"]);
  });

  it("documento: rejeita código com caracteres de filtro e aceita sem obra", () => {
    expect(documentSchema.safeParse({ code: "PQ,01)", title: "Título", document_type: "procedure" }).success).toBe(false);
    const ok = documentSchema.parse({ code: "pq-001", title: "Procedimento", document_type: "procedure", project_id: "" });
    expect(ok).toMatchObject({ code: "PQ-001", project_id: null });
    expect(documentSchema.parse(ok)).toEqual(ok);
  });

  it("revisão: caminho precisa seguir org/documento/uuid/arquivo", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const base = { documentId: id, changeSummary: "Emissão inicial", fileName: "a.pdf" };
    expect(createRevisionSchema.safeParse({ ...base, storagePath: `${id}/${id}/${id}/a.pdf` }).success).toBe(true);
    expect(createRevisionSchema.safeParse({ ...base, storagePath: `${id}/../${id}/a.pdf` }).success).toBe(false);
    expect(createRevisionSchema.safeParse({ ...base, storagePath: `${id}/${id}/a.pdf` }).success).toBe(false);
  });

  it("reprovação exige parecer; aprovação não", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(reviewSchema.safeParse({ revisionId: id, approve: false }).success).toBe(false);
    expect(reviewSchema.safeParse({ revisionId: id, approve: false, notes: "Falta assinatura" }).success).toBe(true);
    expect(reviewSchema.safeParse({ revisionId: id, approve: true }).success).toBe(true);
  });
});
