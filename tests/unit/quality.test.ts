import { describe, expect, it } from "vitest";
import { ncCreateSchema, ncTransitionSchema, ncUpdateSchema } from "@/features/non-conformities/schemas";
import { inspectionSchema, inspectionUpdateSchema, itemResultSchema } from "@/features/inspections/schemas";
import { auditSchema, findingSchema } from "@/features/internal-audits/schemas";

const UUID = "3f1c2b6e-8a4d-4f7e-9b2a-1c5d6e7f8a9b";

describe("RNC: schemas", () => {
  const valid = { title: "Bloco fora de esquadro", description: "Lote fora da tolerância.", severity: "minor", origin: "internal", detected_at: "2026-12-08" };

  it("aceita o mínimo e normaliza campos opcionais vazios para null", () => {
    const r = ncCreateSchema.parse({ ...valid, project_id: "", responsible_id: "", due_date: "" });
    expect(r).toMatchObject({ project_id: null, responsible_id: null, due_date: null });
  });

  it("é idempotente (o resultado passa de novo na validação do servidor)", () => {
    const once = ncCreateSchema.parse({ ...valid, project_id: UUID, due_date: "2026-12-20" });
    expect(ncCreateSchema.parse(once)).toEqual(once);
  });

  it("recusa prazo anterior à detecção, origens automáticas e ids inválidos", () => {
    expect(ncCreateSchema.safeParse({ ...valid, due_date: "2026-12-01" }).success).toBe(false);
    expect(ncCreateSchema.safeParse({ ...valid, origin: "inspection" }).success).toBe(false);
    expect(ncCreateSchema.safeParse({ ...valid, origin: "audit" }).success).toBe(false);
    expect(ncCreateSchema.safeParse({ ...valid, responsible_id: "x" }).success).toBe(false);
  });

  it("a edição não permite trocar a origem nem o status", () => {
    const r = ncUpdateSchema.parse({ ...valid, status: "closed", root_cause: "Causa" });
    expect(r).not.toHaveProperty("status");
    expect(r).not.toHaveProperty("origin");
    expect(r.root_cause).toBe("Causa");
  });

  it("transição exige id válido e status conhecido", () => {
    expect(ncTransitionSchema.safeParse({ id: UUID, to: "closed", notes: "ok" }).success).toBe(true);
    expect(ncTransitionSchema.safeParse({ id: UUID, to: "approved" }).success).toBe(false);
    expect(ncTransitionSchema.safeParse({ id: "1", to: "closed" }).success).toBe(false);
  });
});

describe("Inspeções: schemas", () => {
  const valid = { project_id: UUID, title: "Concretagem laje", inspection_type: "concrete", scheduled_date: "2026-12-10" };

  it("exige obra, tipo conhecido e data", () => {
    expect(inspectionSchema.safeParse(valid).success).toBe(true);
    expect(inspectionSchema.safeParse({ ...valid, project_id: "" }).success).toBe(false);
    expect(inspectionSchema.safeParse({ ...valid, inspection_type: "x" }).success).toBe(false);
    expect(inspectionSchema.safeParse({ ...valid, scheduled_date: "10/12/2026" }).success).toBe(false);
  });

  it("a edição ignora a troca de obra", () => {
    expect(inspectionUpdateSchema.parse({ ...valid, project_id: "outra" })).not.toHaveProperty("project_id");
  });

  it("item não conforme exige descrição da não conformidade", () => {
    expect(itemResultSchema.safeParse({ itemId: UUID, result: "nonconforming" }).success).toBe(false);
    expect(itemResultSchema.safeParse({ itemId: UUID, result: "nonconforming", notes: "  a " }).success).toBe(false);
    expect(itemResultSchema.safeParse({ itemId: UUID, result: "nonconforming", notes: "Cura não iniciada" }).success).toBe(true);
    expect(itemResultSchema.safeParse({ itemId: UUID, result: "conforming" }).success).toBe(true);
  });
});

describe("Auditorias internas: schemas", () => {
  it("exige título, escopo, tipo e data", () => {
    const valid = { title: "Auditoria SGQ", audit_type: "internal", scope: "Controle de documentos", planned_date: "2026-12-15" };
    expect(auditSchema.safeParse(valid).success).toBe(true);
    expect(auditSchema.safeParse({ ...valid, scope: "" }).success).toBe(false);
    expect(auditSchema.safeParse({ ...valid, audit_type: "external" }).success).toBe(false);
  });

  it("constatação exige tipo conhecido e descrição", () => {
    expect(findingSchema.safeParse({ finding_type: "major_nc", description: "Cópia obsoleta em uso" }).success).toBe(true);
    expect(findingSchema.safeParse({ finding_type: "critical", description: "x".repeat(10) }).success).toBe(false);
    expect(findingSchema.safeParse({ finding_type: "observation", description: "" }).success).toBe(false);
  });
});
