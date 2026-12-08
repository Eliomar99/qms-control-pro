/**
 * Etapa 03 — RNC, inspeções e auditorias internas: permissões, fluxo controlado
 * no banco, segregação de funções, geração automática de RNC, travamento de
 * registros concluídos, isolamento entre empresas e indicadores do dashboard.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { adminClient, createOrg, createTestUser, inviteAndAccept, RUN_ID, type TestUser } from "../helpers/supabase";

let owner: TestUser;
let qm: TestUser;
let qm2: TestUser;
let editor: TestUser;
let viewer: TestUser;
let rival: TestUser;
let org: string;
let rivalOrg: string;
let projectId: string;

beforeAll(async () => {
  [owner, qm, qm2, editor, viewer, rival] = await Promise.all([
    createTestUser("q-owner"),
    createTestUser("q-qm"),
    createTestUser("q-qm2"),
    createTestUser("q-editor"),
    createTestUser("q-viewer"),
    createTestUser("q-rival"),
  ]);
  org = await createOrg(owner, `Engenharia Teta ${RUN_ID}`);
  rivalOrg = await createOrg(rival, `Concorrente Iota ${RUN_ID}`);
  const svc = adminClient();
  const { data: plan } = await svc.from("plans").select("id").eq("code", "professional").single();
  await svc.from("subscriptions").update({ plan_id: plan!.id, status: "active" }).eq("organization_id", org);
  await inviteAndAccept(owner, org, qm, "quality_manager");
  await inviteAndAccept(owner, org, qm2, "quality_manager");
  await inviteAndAccept(owner, org, editor, "editor");
  await inviteAndAccept(owner, org, viewer, "viewer");
  const { data, error } = await qm.client
    .from("projects")
    .insert({ organization_id: org, code: `QOB-${RUN_ID}`, name: "Ponte Rio Claro", manager_id: editor.id })
    .select("id")
    .single();
  if (error) throw error;
  projectId = data.id;
});

async function newNc(user: TestUser, extra: Record<string, unknown> = {}) {
  const { data, error } = await user.client
    .from("non_conformities")
    .insert({ organization_id: org, title: "Concreto com segregação", description: "Bicheiras no pilar P12", severity: "major", project_id: projectId, ...extra })
    .select("id, code, status, created_by")
    .single();
  if (error) throw error;
  return data;
}

describe("RNC: registro e permissões", () => {
  it("editor registra; código sequencial por empresa e ano; status inicial forçado", async () => {
    const year = new Date().getFullYear();
    const a = await newNc(editor);
    const b = await newNc(editor, { status: "closed" } as never).catch((e) => e);
    // status não é coluna permitida na inclusão
    expect((b as { code?: string }).code).toBe("42501");
    const c = await newNc(editor);
    expect(a.code).toMatch(new RegExp(`^RNC-${year}-\\d{4}$`));
    expect(Number(c.code.slice(-4))).toBe(Number(a.code.slice(-4)) + 1);
    expect(a.status).toBe("open");
    expect(a.created_by).toBe(editor.id);
  });

  it("visualizador não registra; outra empresa não lê", async () => {
    const r = await viewer.client.from("non_conformities").insert({ organization_id: org, title: "x x x", description: "y y y" });
    expect(r.error?.code).toBe("42501");
    const nc = await newNc(editor);
    const { data } = await rival.client.from("non_conformities").select("id").eq("id", nc.id);
    expect(data).toEqual([]);
    const t = await rival.client.rpc("transition_non_conformity", { p_id: nc.id, p_to: "analysis" });
    expect(t.error?.code).toBe("P0002");
  });

  it("status não pode ser alterado diretamente", async () => {
    const nc = await newNc(editor);
    const { error } = await editor.client.from("non_conformities").update({ status: "closed" } as never).eq("id", nc.id);
    expect(error?.code).toBe("42501");
  });

  it("responsável precisa ser membro ativo e é notificado", async () => {
    const bad = await editor.client
      .from("non_conformities")
      .insert({ organization_id: org, title: "Teste", description: "Responsável externo", responsible_id: rival.id });
    expect(bad.error?.code).toBe("23514");
    const nc = await newNc(qm, { responsible_id: editor.id });
    const { data } = await editor.client.from("notifications").select("link").eq("type", "nc.assigned").eq("link", `/non-conformities/${nc.id}`);
    expect(data).toHaveLength(1);
  });

  it("RNC não pode apontar para obra de outra empresa", async () => {
    const { data: rp } = await rival.client
      .from("projects")
      .insert({ organization_id: rivalOrg, code: `QR-${RUN_ID}`, name: "Obra rival" })
      .select("id")
      .single();
    const r = await editor.client
      .from("non_conformities")
      .insert({ organization_id: org, title: "Cruzada", description: "Obra de outra empresa", project_id: rp!.id });
    expect(r.error).not.toBeNull();
  });
});

describe("RNC: fluxo de tratamento", () => {
  let ncId: string;
  beforeAll(async () => {
    ncId = (await newNc(qm, { responsible_id: editor.id })).id;
  });

  const go = (u: TestUser, to: string, notes?: string) =>
    u.client.rpc("transition_non_conformity", { p_id: ncId, p_to: to as never, p_notes: notes });

  it("não pula etapas", async () => {
    expect((await go(editor, "verification")).error?.message).toContain("não permitida");
    expect((await go(editor, "closed", "ok")).error?.message).toContain("não permitida");
  });

  it("análise exige causa raiz; plano exige ação corretiva", async () => {
    expect((await go(editor, "analysis")).error).toBeNull();
    expect((await go(editor, "action_plan")).error?.message).toContain("causa raiz");
    await editor.client.from("non_conformities").update({ root_cause: "Vibração insuficiente do concreto" }).eq("id", ncId);
    expect((await go(editor, "action_plan")).error).toBeNull();
    expect((await go(editor, "verification")).error?.message).toContain("ação corretiva");
    await editor.client.from("non_conformities").update({ corrective_action: "Treinamento da equipe e checklist de vibração" }).eq("id", ncId);
    expect((await go(editor, "verification")).error).toBeNull();
  });

  it("editor não verifica eficácia; responsável também não (segregação)", async () => {
    expect((await go(editor, "closed", "Verificado")).error?.code).toBe("42501");
    // torna o gestor responsável para testar a segregação
    const svc = adminClient();
    await svc.from("non_conformities").update({ responsible_id: qm.id }).eq("id", ncId);
    expect((await go(qm, "closed", "Verificado")).error?.message).toContain("segregação");
    await svc.from("non_conformities").update({ responsible_id: editor.id }).eq("id", ncId);
  });

  it("ação ineficaz volta ao plano de ação; encerramento exige evidência", async () => {
    expect((await go(qm2, "action_plan", "Nova ocorrência no pilar P14")).error).toBeNull();
    expect((await go(editor, "verification")).error).toBeNull();
    expect((await go(qm2, "closed", " ")).error?.code).toBe("22023");
    expect((await go(qm2, "closed", "Sem reincidência em 3 concretagens")).error).toBeNull();
    const { data } = await viewer.client.from("non_conformities").select("status, closed_by, closed_at").eq("id", ncId).single();
    expect(data?.status).toBe("closed");
    expect(data?.closed_by).toBe(qm2.id);
  });

  it("linha do tempo é completa e imutável", async () => {
    const { data } = await viewer.client
      .from("non_conformity_events")
      .select("from_status, to_status")
      .eq("non_conformity_id", ncId)
      .order("id");
    expect(data?.map((e) => e.to_status)).toEqual(["open", "analysis", "action_plan", "verification", "action_plan", "verification", "closed"]);
    const svc = adminClient();
    const del = await svc.from("non_conformity_events").delete().eq("non_conformity_id", ncId);
    expect(del.error?.message).toContain("imutável");
  });

  it("RNC encerrada fica somente leitura", async () => {
    const upd = await editor.client.from("non_conformities").update({ title: "Alterada" }).eq("id", ncId);
    expect(upd.error?.message).toContain("não pode ser alterada");
    expect((await go(qm, "canceled", "Tarde demais")).error?.code).toBe("P0001");
  });

  it("cancelamento exige motivo e permissão de encerramento", async () => {
    const nc = await newNc(editor);
    expect((await editor.client.rpc("transition_non_conformity", { p_id: nc.id, p_to: "canceled", p_notes: "Duplicada" })).error?.code).toBe("42501");
    expect((await qm.client.rpc("transition_non_conformity", { p_id: nc.id, p_to: "canceled" })).error?.code).toBe("22023");
    expect((await qm.client.rpc("transition_non_conformity", { p_id: nc.id, p_to: "canceled", p_notes: "Registro duplicado" })).error).toBeNull();
  });
});

describe("Inspeções", () => {
  let insId: string;
  let items: { id: string }[];

  beforeAll(async () => {
    const { data, error } = await editor.client
      .from("inspections")
      .insert({ organization_id: org, project_id: projectId, title: "Concretagem da laje L3", inspection_type: "concrete", scheduled_date: "2026-12-10", inspector_id: editor.id })
      .select("id, code, status")
      .single();
    if (error) throw error;
    expect(data.code).toMatch(/^INS-\d{4}-\d{4}$/);
    expect(data.status).toBe("scheduled");
    insId = data.id;
  });

  it("visualizador não programa inspeções", async () => {
    const r = await viewer.client
      .from("inspections")
      .insert({ organization_id: org, project_id: projectId, title: "Não pode", scheduled_date: "2026-12-10" });
    expect(r.error?.code).toBe("42501");
  });

  it("não inicia sem checklist; resultado só é registrado em execução", async () => {
    expect((await editor.client.rpc("start_inspection", { p_id: insId })).error?.message).toContain("ao menos um item");
    const { data, error } = await editor.client
      .from("inspection_items")
      .insert([
        { organization_id: org, inspection_id: insId, position: 1, description: "Slump dentro da especificação", criterion: "10 ± 2 cm" },
        { organization_id: org, inspection_id: insId, position: 2, description: "Cobrimento das armaduras", criterion: "≥ 25 mm" },
        { organization_id: org, inspection_id: insId, position: 3, description: "Cura úmida iniciada" },
      ])
      .select("id, position")
      .order("position");
    if (error) throw error;
    items = data;
    const early = await editor.client.from("inspection_items").update({ result: "conforming" }).eq("id", items[0].id);
    expect(early.error?.message).toContain("Inicie a inspeção");
    expect((await editor.client.rpc("start_inspection", { p_id: insId })).error).toBeNull();
  });

  it("não conclui com itens pendentes", async () => {
    await editor.client.from("inspection_items").update({ result: "conforming" }).eq("id", items[0].id);
    expect((await editor.client.rpc("complete_inspection", { p_id: insId })).error?.message).toContain("Avalie todos");
  });

  it("vínculo com RNC não pode ser forjado", async () => {
    const nc = await newNc(editor);
    const r = await editor.client.from("inspection_items").update({ non_conformity_id: nc.id } as never).eq("id", items[1].id);
    expect(r.error?.code).toBe("42501");
  });

  it("concluir com item não conforme reprova a inspeção e gera RNC para o responsável da obra", async () => {
    await editor.client.from("inspection_items").update({ result: "nonconforming", notes: "Cobrimento de 15 mm na viga V7" }).eq("id", items[1].id);
    await editor.client.from("inspection_items").update({ result: "not_applicable" }).eq("id", items[2].id);
    const { data, error } = await editor.client.rpc("complete_inspection", { p_id: insId, p_conclusion: "Liberada com ressalva" });
    expect(error).toBeNull();
    expect(data).toEqual({ result: "rejected", non_conformities_created: 1 });

    const { data: item } = await viewer.client.from("inspection_items").select("non_conformity_id").eq("id", items[1].id).single();
    const { data: nc } = await viewer.client
      .from("non_conformities")
      .select("origin, inspection_id, project_id, responsible_id, status, description")
      .eq("id", item!.non_conformity_id!)
      .single();
    expect(nc).toMatchObject({ origin: "inspection", inspection_id: insId, project_id: projectId, responsible_id: editor.id, status: "open" });
    expect(nc?.description).toContain("Cobrimento de 15 mm");
  });

  it("inspeção concluída e seu checklist ficam somente leitura", async () => {
    expect((await editor.client.from("inspections").update({ title: "Mudou" }).eq("id", insId)).error?.message).toContain("não pode ser alterada");
    expect((await editor.client.from("inspection_items").update({ notes: "x" }).eq("id", items[0].id)).error?.message).toContain("não pode ser alterado");
    expect((await editor.client.from("inspection_items").delete().eq("id", items[0].id)).error?.message).toContain("não pode ser alterado");
    expect((await editor.client.rpc("cancel_inspection", { p_id: insId, p_reason: "Erro" })).error?.code).toBe("P0001");
  });

  it("inspeção sem não conformidades é aprovada e não gera RNC", async () => {
    const { data: ins } = await editor.client
      .from("inspections")
      .insert({ organization_id: org, project_id: projectId, title: "Recebimento de aço", scheduled_date: "2026-12-11" })
      .select("id")
      .single();
    const { data: it1 } = await editor.client
      .from("inspection_items")
      .insert({ organization_id: org, inspection_id: ins!.id, description: "Certificado de qualidade do lote" })
      .select("id")
      .single();
    await editor.client.rpc("start_inspection", { p_id: ins!.id });
    await editor.client.from("inspection_items").update({ result: "conforming" }).eq("id", it1!.id);
    const { data } = await editor.client.rpc("complete_inspection", { p_id: ins!.id });
    expect(data).toEqual({ result: "approved", non_conformities_created: 0 });
  });

  it("outra empresa não vê nem executa", async () => {
    const { data } = await rival.client.from("inspections").select("id").eq("id", insId);
    expect(data).toEqual([]);
    expect((await rival.client.rpc("cancel_inspection", { p_id: insId, p_reason: "Sabotagem" })).error?.code).toBe("P0002");
  });
});

describe("Auditorias internas", () => {
  let audId: string;

  beforeAll(async () => {
    const { data, error } = await qm.client
      .from("quality_audits")
      .insert({ organization_id: org, title: "Auditoria do SGQ — 2º semestre", standard: "ISO 9001:2015", scope: "Processos de execução de obras", planned_date: "2026-12-15", lead_auditor_id: qm.id, project_id: projectId })
      .select("id, code, status")
      .single();
    if (error) throw error;
    expect(data.code).toMatch(/^AUD-\d{4}-\d{4}$/);
    audId = data.id;
  });

  it("editor lê, mas não planeja auditorias", async () => {
    const r = await editor.client.from("quality_audits").insert({ organization_id: org, title: "Não pode", scope: "x x x", planned_date: "2026-12-20" });
    expect(r.error?.code).toBe("42501");
    const { data } = await editor.client.from("quality_audits").select("id").eq("id", audId);
    expect(data).toHaveLength(1);
  });

  it("constatações só com a auditoria em execução", async () => {
    const early = await qm.client
      .from("audit_findings")
      .insert({ organization_id: org, audit_id: audId, finding_type: "observation", description: "Antes de iniciar" });
    expect(early.error?.message).toContain("em execução");
    expect((await qm.client.rpc("start_quality_audit", { p_id: audId })).error).toBeNull();
    const { error } = await qm.client.from("audit_findings").insert([
      { organization_id: org, audit_id: audId, finding_type: "major_nc", clause: "8.5.1", description: "Procedimento de concretagem desatualizado em campo", evidence: "PQ-001 Rev. 00 na obra; vigente Rev. 02" },
      { organization_id: org, audit_id: audId, finding_type: "minor_nc", clause: "7.5.3", description: "Registro de inspeção sem assinatura" },
      { organization_id: org, audit_id: audId, finding_type: "opportunity", clause: "10.3", description: "Digitalizar checklists" },
    ]);
    expect(error).toBeNull();
  });

  it("conclusão exige resumo e gera RNC para cada não conformidade com a gravidade correta", async () => {
    expect((await qm.client.rpc("complete_quality_audit", { p_id: audId, p_summary: "" })).error?.code).toBe("22023");
    const { data, error } = await qm.client.rpc("complete_quality_audit", { p_id: audId, p_summary: "Sistema implementado, com 2 não conformidades." });
    expect(error).toBeNull();
    expect(data).toEqual({ non_conformities_created: 2 });
    const { data: ncs } = await viewer.client
      .from("non_conformities")
      .select("severity, origin, project_id")
      .eq("audit_id", audId)
      .order("severity");
    expect(ncs).toEqual([
      { severity: "minor", origin: "audit", project_id: projectId },
      { severity: "major", origin: "audit", project_id: projectId },
    ]);
  });

  it("auditoria concluída fica somente leitura", async () => {
    expect((await qm.client.from("quality_audits").update({ title: "Alterada" }).eq("id", audId)).error?.message).toContain("não pode ser alterada");
    const f = await qm.client.from("audit_findings").insert({ organization_id: org, audit_id: audId, finding_type: "observation", description: "Depois" });
    expect(f.error).not.toBeNull();
  });
});

describe("Indicadores e busca", () => {
  it("dashboard reflete RNCs, inspeções e auditorias reais", async () => {
    const { data, error } = await viewer.client.rpc("get_dashboard_metrics", { p_org: org });
    expect(error).toBeNull();
    const m = data as Record<string, unknown>;
    const svc = adminClient();
    const { count: open } = await svc.from("non_conformities").select("*", { count: "exact", head: true })
      .eq("organization_id", org).not("status", "in", "(closed,canceled)");
    expect(m.ncs_open).toBe(open);
    expect(m.inspections_completed).toBe(2);
    expect(m.inspections_approval_rate).toBe(50);
    expect(m.audits_completed).toBe(1);
    expect(m.audits_scheduled).toBe(0);
    expect(typeof m.quality_index).toBe("number");
    expect((m.ncs_monthly as unknown[]).length).toBe(6);
  });

  it("outra empresa não obtém métricas", async () => {
    expect((await rival.client.rpc("get_dashboard_metrics", { p_org: org })).error?.code).toBe("42501");
  });

  it("busca global encontra RNC, inspeção e auditoria", async () => {
    const { data } = await viewer.client.rpc("global_search", { p_org: org, p_query: "Concretagem" });
    const kinds = new Set((data ?? []).map((r) => r.kind));
    expect(kinds.has("inspection")).toBe(true);
    const { data: aud } = await viewer.client.rpc("global_search", { p_org: org, p_query: "SGQ" });
    expect(aud?.some((r) => r.kind === "quality_audit" && r.href.startsWith("/internal-audits/"))).toBe(true);
    const { data: nc } = await viewer.client.rpc("global_search", { p_org: org, p_query: "segregação" });
    expect(nc?.some((r) => r.kind === "non_conformity")).toBe(true);
    const { data: none } = await rival.client.rpc("global_search", { p_org: org, p_query: "Concretagem" });
    expect(none).toEqual([]);
  });
});
