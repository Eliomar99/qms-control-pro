/**
 * Etapa 04 — Registro de relatórios em PDF na trilha de auditoria:
 * exige permissão de leitura do módulo e registro da própria empresa.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { adminClient, createOrg, createTestUser, inviteAndAccept, RUN_ID, type TestUser } from "../helpers/supabase";

let owner: TestUser;
let viewer: TestUser;
let rival: TestUser;
let org: string;
let ncId: string;

beforeAll(async () => {
  [owner, viewer, rival] = await Promise.all([createTestUser("r-owner"), createTestUser("r-viewer"), createTestUser("r-rival")]);
  org = await createOrg(owner, `Engenharia Mi ${RUN_ID}`);
  await createOrg(rival, `Concorrente Nu ${RUN_ID}`);
  await inviteAndAccept(owner, org, viewer, "viewer");
  const { data, error } = await owner.client
    .from("non_conformities")
    .insert({ organization_id: org, title: "Revestimento descolado", description: "Placas soltas no hall", severity: "minor" })
    .select("id, code")
    .single();
  if (error) throw error;
  ncId = data.id;
});

describe("Relatórios: registro na trilha de auditoria", () => {
  it("leitor gera relatório e a ação é registrada com o código", async () => {
    expect((await viewer.client.rpc("log_report_generated", { p_org: org, p_entity: "non_conformity", p_id: ncId })).error).toBeNull();
    const { data } = await adminClient()
      .from("audit_logs")
      .select("action, actor_id, metadata")
      .eq("organization_id", org)
      .eq("entity_id", ncId)
      .eq("action", "non_conformity.report_generated");
    expect(data).toHaveLength(1);
    expect(data![0].actor_id).toBe(viewer.id);
    expect((data![0].metadata as { code: string }).code).toMatch(/^RNC-/);
  });

  it("outra empresa, tipo inválido e registro inexistente são recusados", async () => {
    expect((await rival.client.rpc("log_report_generated", { p_org: org, p_entity: "non_conformity", p_id: ncId })).error?.code).toBe("42501");
    expect((await owner.client.rpc("log_report_generated", { p_org: org, p_entity: "documents", p_id: ncId })).error?.code).toBe("22023");
    expect((await owner.client.rpc("log_report_generated", { p_org: org, p_entity: "inspection", p_id: ncId })).error?.code).toBe("P0002");
  });

  it("visitante sem sessão não registra", async () => {
    const { anonClient } = await import("../helpers/supabase");
    expect((await anonClient().rpc("log_report_generated", { p_org: org, p_entity: "non_conformity", p_id: ncId })).error).not.toBeNull();
  });
});
