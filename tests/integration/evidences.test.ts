/**
 * Etapa 04 — Evidências (fotos/PDF) em RNCs, itens de inspeção e constatações:
 * verificação do arquivo no banco, permissões, registros encerrados, isolamento
 * entre empresas, preservação no Storage, trilha de auditoria e cota do plano.
 */
import { beforeAll, describe, expect, it } from "vitest";
import {
  adminClient, attachEvidence, createOrg, createTestUser, insertEvidence, inviteAndAccept,
  PDF_BYTES, PNG_BYTES, RUN_ID, uploadDocumentFile, uploadEvidence, type TestUser,
} from "../helpers/supabase";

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
    createTestUser("e-owner"),
    createTestUser("e-qm"),
    createTestUser("e-editor"),
    createTestUser("e-viewer"),
    createTestUser("e-rival"),
  ]);
  org = await createOrg(owner, `Engenharia Kappa ${RUN_ID}`);
  rivalOrg = await createOrg(rival, `Concorrente Lambda ${RUN_ID}`);
  await inviteAndAccept(owner, org, qm, "quality_manager");
  await inviteAndAccept(owner, org, editor, "editor");
  await inviteAndAccept(owner, org, viewer, "viewer");
  const { data, error } = await qm.client
    .from("projects")
    .insert({ organization_id: org, code: `EOB-${RUN_ID}`, name: "Edifício Aurora", manager_id: editor.id })
    .select("id")
    .single();
  if (error) throw error;
  projectId = data.id;
});

async function newNc(user: TestUser = editor, orgId = org) {
  const { data, error } = await user.client
    .from("non_conformities")
    .insert({ organization_id: orgId, title: "Fissura em alvenaria", description: "Fissura a 45° no painel P3", severity: "minor" })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

describe("Evidências em RNC", () => {
  it("editor anexa foto; tamanho, tipo e autor vêm do servidor", async () => {
    const nc = await newNc();
    const ev = await attachEvidence(editor, org, "nc", nc);
    expect(ev.mime_type).toBe("image/png");
    expect(ev.file_size_bytes).toBe(PNG_BYTES.byteLength);
    expect(ev.uploaded_by).toBe(editor.id);
  });

  it("visualizador lê e baixa; não envia nem registra", async () => {
    const nc = await newNc();
    const ev = await attachEvidence(editor, org, "nc", nc);
    const { data } = await viewer.client.from("evidence_files").select("id").eq("id", ev.id);
    expect(data).toHaveLength(1);
    const dl = await viewer.client.storage.from("evidences").download(ev.path);
    expect(dl.error).toBeNull();
    const up = await uploadEvidence(viewer, org, "nc", nc);
    expect(up.error).not.toBeNull();
  });

  it("outra empresa não lê o registro nem baixa o arquivo, e não envia para a pasta alheia", async () => {
    const nc = await newNc();
    const ev = await attachEvidence(editor, org, "nc", nc);
    const { data } = await rival.client.from("evidence_files").select("id").eq("id", ev.id);
    expect(data).toEqual([]);
    expect((await rival.client.storage.from("evidences").download(ev.path)).error).not.toBeNull();
    expect((await uploadEvidence(rival, org, "nc", nc)).error).not.toBeNull();
    // Mesmo na pasta da própria empresa, o registro precisa ser dela.
    expect((await uploadEvidence(rival, rivalOrg, "nc", nc)).error).not.toBeNull();
  });

  it("pasta de tipo desconhecido é recusada pelo Storage", async () => {
    const nc = await newNc();
    const { error } = await editor.client.storage
      .from("evidences")
      .upload(`${org}/documents/${nc}/${crypto.randomUUID()}/x.png`, PNG_BYTES, { contentType: "image/png" });
    expect(error).not.toBeNull();
  });

  it("conteúdo diferente da extensão e extensões fora da lista são recusados", async () => {
    const nc = await newNc();
    const fake = await uploadEvidence(editor, org, "nc", nc, { name: "foto.png", contentType: "application/pdf", bytes: PDF_BYTES });
    expect(fake.error).toBeNull();
    expect((await insertEvidence(editor, org, "nc", nc, fake.path)).error?.code).toBe("22023");
    const exe = await uploadEvidence(editor, org, "nc", nc, { name: "virus.exe", contentType: "application/x-msdownload" });
    expect(exe.error).not.toBeNull(); // MIME fora da lista do bucket
  });

  it("arquivo enviado por outro usuário ou de outro registro não pode ser vinculado", async () => {
    const ncA = await newNc();
    const ncB = await newNc();
    const byQm = await uploadEvidence(qm, org, "nc", ncA);
    expect((await insertEvidence(editor, org, "nc", ncA, byQm.path)).error?.code).toBe("42501");
    const mine = await uploadEvidence(editor, org, "nc", ncA);
    expect((await insertEvidence(editor, org, "nc", ncB, mine.path)).error?.code).toBe("23514");
    expect((await insertEvidence(editor, org, "nc", ncA, `${org}/nc/${ncA}/${crypto.randomUUID()}/nada.png`)).error?.code).toBe("P0002");
  });

  it("autor e tamanho não podem ser informados pelo cliente", async () => {
    const nc = await newNc();
    const up = await uploadEvidence(editor, org, "nc", nc);
    expect((await insertEvidence(editor, org, "nc", nc, up.path, { uploaded_by: qm.id })).error?.code).toBe("42501");
    expect((await insertEvidence(editor, org, "nc", nc, up.path, { file_size_bytes: 1 })).error?.code).toBe("42501");
  });

  it("um registro por vez: duas referências no mesmo anexo são recusadas", async () => {
    const nc = await newNc();
    const up = await uploadEvidence(editor, org, "nc", nc);
    const { data: f } = await adminClient().from("audit_findings").select("id").limit(1);
    const r = await insertEvidence(editor, org, "nc", nc, up.path, { audit_finding_id: f?.[0]?.id ?? crypto.randomUUID() });
    expect(r.error).not.toBeNull();
  });

  it("remover o vínculo preserva o arquivo no Storage e fica na trilha de auditoria", async () => {
    const nc = await newNc();
    const ev = await attachEvidence(editor, org, "nc", nc);
    const del = await editor.client.from("evidence_files").delete().eq("id", ev.id).select("id");
    expect(del.data).toHaveLength(1);
    await editor.client.storage.from("evidences").remove([ev.path]);
    const kept = await adminClient().storage.from("evidences").download(ev.path);
    expect(kept.error).toBeNull();
    expect((await kept.data!.arrayBuffer()).byteLength).toBe(PNG_BYTES.byteLength);
    const { data: logs } = await adminClient()
      .from("audit_logs")
      .select("action")
      .eq("organization_id", org)
      .eq("entity_id", ev.id);
    expect(logs?.map((l) => l.action).sort()).toEqual(["evidence_file.created", "evidence_file.deleted"]);
  });

  it("RNC encerrada ou cancelada não aceita nem perde evidências", async () => {
    const nc = await newNc();
    const ev = await attachEvidence(editor, org, "nc", nc);
    const up = await uploadEvidence(editor, org, "nc", nc);
    expect((await qm.client.rpc("transition_non_conformity", { p_id: nc, p_to: "canceled", p_notes: "Registro duplicado" })).error).toBeNull();
    expect((await uploadEvidence(editor, org, "nc", nc)).error).not.toBeNull();
    expect((await insertEvidence(editor, org, "nc", nc, up.path)).error?.code).toBe("42501");
    const del = await owner.client.from("evidence_files").delete().eq("id", ev.id).select("id");
    expect(del.data).toEqual([]);
    const { data } = await adminClient().from("evidence_files").select("id").eq("id", ev.id);
    expect(data).toHaveLength(1);
  });
});

describe("Evidências em inspeções e auditorias", () => {
  it("item de inspeção aceita evidências até a conclusão", async () => {
    const { data: ins } = await editor.client
      .from("inspections")
      .insert({ organization_id: org, project_id: projectId, title: "Alvenaria 2º pav.", inspection_type: "masonry", scheduled_date: "2026-12-10" })
      .select("id")
      .single();
    const { data: items } = await editor.client
      .from("inspection_items")
      .insert([{ organization_id: org, inspection_id: ins!.id, position: 1, description: "Prumo das paredes" }])
      .select("id");
    const item = items![0].id;
    await attachEvidence(editor, org, "inspection-item", item);
    expect((await editor.client.rpc("start_inspection", { p_id: ins!.id })).error).toBeNull();
    await attachEvidence(editor, org, "inspection-item", item);
    await editor.client.from("inspection_items").update({ result: "nonconforming", notes: "Desvio de 12 mm" }).eq("id", item);
    const { data: done } = await editor.client.rpc("complete_inspection", { p_id: ins!.id });
    expect(done).toMatchObject({ non_conformities_created: 1 });
    expect((await uploadEvidence(editor, org, "inspection-item", item)).error).not.toBeNull();
    const { data: count } = await viewer.client.from("evidence_files").select("id").eq("inspection_item_id", item);
    expect(count).toHaveLength(2);
    // Visualizador não envia para itens de inspeção.
    expect((await uploadEvidence(viewer, org, "inspection-item", item)).error).not.toBeNull();
  });

  it("constatação aceita evidências somente com a auditoria em andamento; editor não anexa", async () => {
    const { data: aud } = await qm.client
      .from("quality_audits")
      .insert({ organization_id: org, title: "Auditoria SGQ", scope: "Controle de documentos", planned_date: "2026-12-20" })
      .select("id")
      .single();
    expect((await qm.client.rpc("start_quality_audit", { p_id: aud!.id })).error).toBeNull();
    const { data: f } = await qm.client
      .from("audit_findings")
      .insert({ organization_id: org, audit_id: aud!.id, finding_type: "minor_nc", description: "Cópia não controlada no canteiro" })
      .select("id")
      .single();
    await attachEvidence(qm, org, "audit-finding", f!.id);
    expect((await uploadEvidence(editor, org, "audit-finding", f!.id)).error).not.toBeNull();
    expect((await qm.client.rpc("complete_quality_audit", { p_id: aud!.id, p_summary: "Uma NC menor." })).error).toBeNull();
    expect((await uploadEvidence(qm, org, "audit-finding", f!.id)).error).not.toBeNull();
  });
});

describe("Cota de armazenamento do plano", () => {
  it("uso é informado e o limite é aplicado a evidências e documentos", async () => {
    const svc = adminClient();
    const { data: plan, error } = await svc
      .from("plans")
      .insert({ code: `tiny_${RUN_ID}`, name: "Mínimo", price_cents: 0, max_storage_mb: 1, is_active: false })
      .select("id")
      .single();
    if (error) throw error;
    await svc.from("subscriptions").update({ plan_id: plan.id, status: "active" }).eq("organization_id", rivalOrg);

    const usage = await rival.client.rpc("get_storage_usage", { p_org: rivalOrg });
    expect(usage.data).toMatchObject({ used_bytes: 0, limit_mb: 1 });
    expect((await rival.client.rpc("get_storage_usage", { p_org: org })).error?.code).toBe("42501");

    const nc = await newNc(rival, rivalOrg);
    await attachEvidence(rival, rivalOrg, "nc", nc); // pequeno: cabe na cota
    const big = new Uint8Array(1024 * 1024 + 10);
    big.set(PNG_BYTES);
    const up = await uploadEvidence(rival, rivalOrg, "nc", nc, { bytes: big });
    expect(up.error).toBeNull();
    const r = await insertEvidence(rival, rivalOrg, "nc", nc, up.path);
    expect(r.error?.message).toContain("Limite de armazenamento");

    const { data: doc } = await rival.client
      .from("documents")
      .insert({ organization_id: rivalOrg, code: `D-${RUN_ID}`, title: "Manual da qualidade", document_type: "manual" })
      .select("id")
      .single();
    const file = await uploadDocumentFile(rival, rivalOrg, doc!.id);
    const rev = await rival.client
      .from("document_revisions")
      .insert({ organization_id: rivalOrg, document_id: doc!.id, change_summary: "Emissão", storage_path: file.path, file_name: "revisao.pdf" });
    expect(rev.error?.message).toContain("Limite de armazenamento");
  });
});
