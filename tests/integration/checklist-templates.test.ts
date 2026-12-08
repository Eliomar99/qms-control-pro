/**
 * Etapa 04 — Modelos de checklist por empresa: permissões, isolamento,
 * aplicação (cópia) em inspeções e independência após a aplicação.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { adminClient, createOrg, createTestUser, inviteAndAccept, RUN_ID, type TestUser } from "../helpers/supabase";

let owner: TestUser;
let qm: TestUser;
let editor: TestUser;
let viewer: TestUser;
let rival: TestUser;
let org: string;
let rivalOrg: string;
let projectId: string;

beforeAll(async () => {
  [owner, qm, editor, viewer, rival] = await Promise.all([
    createTestUser("c-owner"), createTestUser("c-qm"), createTestUser("c-editor"), createTestUser("c-viewer"), createTestUser("c-rival"),
  ]);
  org = await createOrg(owner, `Engenharia Xi ${RUN_ID}`);
  rivalOrg = await createOrg(rival, `Concorrente Omicron ${RUN_ID}`);
  await inviteAndAccept(owner, org, qm, "quality_manager");
  await inviteAndAccept(owner, org, editor, "editor");
  await inviteAndAccept(owner, org, viewer, "viewer");
  const { data, error } = await qm.client
    .from("projects")
    .insert({ organization_id: org, code: `COB-${RUN_ID}`, name: "Galpão Logístico" })
    .select("id")
    .single();
  if (error) throw error;
  projectId = data.id;
});

async function newTemplate(name: string, items = ["Prumo verificado", "Nível verificado"]) {
  const { data: tpl, error } = await qm.client
    .from("checklist_templates")
    .insert({ organization_id: org, name, inspection_type: "masonry" })
    .select("id")
    .single();
  if (error) throw error;
  const { error: itemsError } = await qm.client
    .from("checklist_template_items")
    .insert(items.map((description, i) => ({ organization_id: org, template_id: tpl.id, position: i + 1, description, criterion: i ? null : "Desvio <= 3 mm/m" })));
  if (itemsError) throw itemsError;
  return tpl.id;
}

async function newInspection() {
  const { data, error } = await editor.client
    .from("inspections")
    .insert({ organization_id: org, project_id: projectId, title: "Alvenaria bloco B", inspection_type: "masonry", scheduled_date: "2026-12-12" })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

describe("Modelos de checklist: permissões", () => {
  it("gestor da qualidade cria; editor e visualizador leem, mas não criam nem alteram", async () => {
    const id = await newTemplate(`Alvenaria ${RUN_ID}`);
    for (const u of [editor, viewer]) {
      const { data } = await u.client.from("checklist_template_items").select("id").eq("template_id", id);
      expect(data).toHaveLength(2);
      const ins = await u.client.from("checklist_templates").insert({ organization_id: org, name: `Indevido ${RUN_ID}` });
      expect(ins.error?.code).toBe("42501");
      const upd = await u.client.from("checklist_templates").update({ name: "Alterado" }).eq("id", id).select("id");
      expect(upd.data ?? []).toEqual([]);
    }
  });

  it("nome único por empresa (sem diferenciar maiúsculas)", async () => {
    await newTemplate(`Fôrmas ${RUN_ID}`);
    const dup = await qm.client.from("checklist_templates").insert({ organization_id: org, name: `  FÔRMAS ${RUN_ID} ` });
    expect(dup.error?.code).toBe("23505");
  });

  it("outra empresa não lê nem aplica os modelos", async () => {
    const id = await newTemplate(`Revestimento ${RUN_ID}`);
    const { data } = await rival.client.from("checklist_templates").select("id").eq("id", id);
    expect(data).toEqual([]);
    const { data: rivalProject } = await rival.client
      .from("projects").insert({ organization_id: rivalOrg, code: `R-${RUN_ID}`, name: "Obra rival" }).select("id").single();
    const { data: rivalIns } = await rival.client
      .from("inspections")
      .insert({ organization_id: rivalOrg, project_id: rivalProject!.id, title: "Rival", scheduled_date: "2026-12-12" })
      .select("id").single();
    const r = await rival.client.rpc("apply_checklist_template", { p_inspection_id: rivalIns!.id, p_template_id: id });
    expect(r.error?.code).toBe("P0002");
  });
});

describe("Modelos de checklist: aplicação em inspeções", () => {
  it("editor aplica: itens copiados ao fim do checklist, na ordem do modelo", async () => {
    const tpl = await newTemplate(`Bloco ${RUN_ID}`, ["Primeiro", "Segundo", "Terceiro"]);
    const ins = await newInspection();
    await editor.client.from("inspection_items").insert({ organization_id: org, inspection_id: ins, position: 1, description: "Item manual" });
    const { data: n, error } = await editor.client.rpc("apply_checklist_template", { p_inspection_id: ins, p_template_id: tpl });
    expect(error).toBeNull();
    expect(n).toBe(3);
    const { data: items } = await editor.client.from("inspection_items").select("description, criterion, position").eq("inspection_id", ins).order("position");
    expect(items!.map((i) => i.description)).toEqual(["Item manual", "Primeiro", "Segundo", "Terceiro"]);
    expect(items![1].criterion).toBe("Desvio <= 3 mm/m");
  });

  it("alterar ou excluir o modelo não muda inspeções já montadas", async () => {
    const tpl = await newTemplate(`Cópia ${RUN_ID}`, ["Original"]);
    const ins = await newInspection();
    await editor.client.rpc("apply_checklist_template", { p_inspection_id: ins, p_template_id: tpl });
    await qm.client.from("checklist_template_items").update({ description: "Modificado" }).eq("template_id", tpl);
    expect((await qm.client.from("checklist_templates").delete().eq("id", tpl).select("id")).data).toHaveLength(1);
    const { data } = await editor.client.from("inspection_items").select("description").eq("inspection_id", ins);
    expect(data).toEqual([{ description: "Original" }]);
  });

  it("visualizador não aplica; modelo inativo, vazio ou inspeção concluída são recusados", async () => {
    const tpl = await newTemplate(`Regras ${RUN_ID}`, ["Único"]);
    const ins = await newInspection();
    expect((await viewer.client.rpc("apply_checklist_template", { p_inspection_id: ins, p_template_id: tpl })).error?.code).toBe("42501");

    const { data: empty } = await qm.client.from("checklist_templates").insert({ organization_id: org, name: `Vazio ${RUN_ID}` }).select("id").single();
    expect((await editor.client.rpc("apply_checklist_template", { p_inspection_id: ins, p_template_id: empty!.id })).error?.message).toContain("não tem itens");

    await qm.client.from("checklist_templates").update({ is_active: false }).eq("id", tpl);
    expect((await editor.client.rpc("apply_checklist_template", { p_inspection_id: ins, p_template_id: tpl })).error?.message).toContain("inativo");
    await qm.client.from("checklist_templates").update({ is_active: true }).eq("id", tpl);

    expect((await editor.client.rpc("apply_checklist_template", { p_inspection_id: ins, p_template_id: tpl })).error).toBeNull();
    await editor.client.rpc("start_inspection", { p_id: ins });
    await editor.client.from("inspection_items").update({ result: "conforming" }).eq("inspection_id", ins);
    expect((await editor.client.rpc("complete_inspection", { p_id: ins })).error).toBeNull();
    expect((await editor.client.rpc("apply_checklist_template", { p_inspection_id: ins, p_template_id: tpl })).error).not.toBeNull();
  });

  it("alterações em modelos ficam na trilha de auditoria", async () => {
    const tpl = await newTemplate(`Trilha ${RUN_ID}`);
    await qm.client.from("checklist_templates").update({ is_active: false }).eq("id", tpl);
    const { data } = await adminClient().from("audit_logs").select("action").eq("organization_id", org).eq("entity_id", tpl).order("created_at");
    expect(data!.map((l) => l.action)).toEqual(["checklist_template.created", "checklist_template.updated"]);
  });
});
