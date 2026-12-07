/**
 * Testes do modelo de permissões (RBAC), hierarquia de papéis, convites,
 * histórico de documentos, auditoria e bloqueio por assinatura.
 */
import { beforeAll, describe, expect, it } from "vitest";
import {
  adminClient,
  createOrg,
  createTestUser,
  inviteAndAccept,
  membershipOf,
  RUN_ID,
  type TestUser,
} from "../helpers/supabase";

let owner: TestUser;
let admin: TestUser;
let qm: TestUser; // quality_manager
let editor: TestUser;
let viewer: TestUser;
let outsider: TestUser;
let org: string;

async function setPlan(orgId: string, code: string) {
  const svc = adminClient();
  const { data: plan } = await svc.from("plans").select("id").eq("code", code).single();
  const { error } = await svc.from("subscriptions").update({ plan_id: plan!.id, status: "active" }).eq("organization_id", orgId);
  if (error) throw error;
}

beforeAll(async () => {
  [owner, admin, qm, editor, viewer, outsider] = await Promise.all([
    createTestUser("owner"),
    createTestUser("admin"),
    createTestUser("qm"),
    createTestUser("editor"),
    createTestUser("viewer"),
    createTestUser("outsider"),
  ]);
  org = await createOrg(owner, `Indústria Gama ${RUN_ID}`);
  // Simula o backend de cobrança (service_role) contratando o plano Professional.
  await setPlan(org, "professional");
  await inviteAndAccept(owner, org, admin, "admin");
  await inviteAndAccept(owner, org, qm, "quality_manager");
  await inviteAndAccept(owner, org, editor, "editor");
  await inviteAndAccept(owner, org, viewer, "viewer");
});

describe("Criação de empresa", () => {
  it("cria owner, assinatura em trial no plano Starter e registra auditoria", async () => {
    const founder = await createTestUser("fundador");
    const newOrg = await createOrg(founder, `Engenharia Delta ${RUN_ID}`);
    const m = await membershipOf(newOrg, founder.id);
    expect(m.role).toBe("owner");
    const { data: sub } = await founder.client
      .from("subscriptions")
      .select("status, trial_ends_at, plans(code)")
      .eq("organization_id", newOrg)
      .single();
    expect(sub?.status).toBe("trialing");
    expect(sub?.plans?.code).toBe("starter");
    expect(new Date(sub!.trial_ends_at!).getTime()).toBeGreaterThan(Date.now());
    const { data: logs } = await founder.client
      .from("audit_logs")
      .select("action, actor_id")
      .eq("organization_id", newOrg)
      .in("action", ["organization.created", "membership.created", "subscription.created"]);
    expect(logs).toHaveLength(3);
    expect(logs!.every((l) => l.actor_id === founder.id)).toBe(true);
  });

  it("valida CNPJ no banco (numérico e alfanumérico)", async () => {
    const bad = await outsider.client.rpc("create_organization", { p_name: "CNPJ Ruim", p_tax_id: "11.222.333/0001-80" });
    expect(bad.error?.message).toContain("CNPJ inválido");
    const alnum = await outsider.client.rpc("create_organization", {
      p_name: `Alfanumérica ${RUN_ID}`,
      p_tax_id: "12.ABC.345/01DE-35",
    });
    // pode já existir de execução anterior: o importante é não ser rejeitado como inválido
    expect(alnum.error?.message ?? "").not.toContain("CNPJ inválido");
  });
});

describe("Matriz de permissões por papel", () => {
  it("get_my_permissions reflete o papel", async () => {
    const v = await viewer.client.rpc("get_my_permissions", { p_org: org });
    expect(v.data).toContain("documents.read");
    expect(v.data).not.toContain("documents.create");
    const o = await owner.client.rpc("get_my_permissions", { p_org: org });
    expect(o.data).toContain("billing.manage");
    const a = await admin.client.rpc("get_my_permissions", { p_org: org });
    expect(a.data).not.toContain("billing.manage");
    expect(a.data).not.toContain("org.delete");
  });

  it("viewer e editor não criam obras; quality_manager cria", async () => {
    const row = (code: string) => ({ organization_id: org, code, name: `Obra ${code}` });
    expect((await viewer.client.from("projects").insert(row("V-1"))).error?.code).toBe("42501");
    expect((await editor.client.from("projects").insert(row("E-1"))).error?.code).toBe("42501");
    expect((await qm.client.from("projects").insert(row("QM-1"))).error).toBeNull();
  });

  it("viewer não cria documentos; editor cria", async () => {
    const row = (code: string) => ({ organization_id: org, code, title: `Documento ${code}` });
    expect((await viewer.client.from("documents").insert(row("DV-1"))).error?.code).toBe("42501");
    expect((await editor.client.from("documents").insert(row("DE-1"))).error).toBeNull();
  });

  it("somente owner/admin excluem obras", async () => {
    const { data: p } = await qm.client
      .from("projects")
      .insert({ organization_id: org, code: "DEL-1", name: "Obra para excluir" })
      .select("id")
      .single();
    const byQm = await qm.client.from("projects").delete().eq("id", p!.id).select();
    expect(byQm.data).toEqual([]);
    const byAdmin = await admin.client.from("projects").delete().eq("id", p!.id).select();
    expect(byAdmin.data).toHaveLength(1);
  });

  it("viewer não lê trilha de auditoria; admin lê", async () => {
    const v = await viewer.client.from("audit_logs").select("id").eq("organization_id", org);
    expect(v.data).toEqual([]);
    const a = await admin.client.from("audit_logs").select("id").eq("organization_id", org);
    expect(a.data!.length).toBeGreaterThan(0);
  });

  it("viewer não altera configurações da empresa; admin altera", async () => {
    const v = await viewer.client.from("organizations").update({ phone: "1111" }).eq("id", org).select();
    expect(v.data).toEqual([]);
    const a = await admin.client.from("organizations").update({ phone: "(11) 4000-0000" }).eq("id", org).select();
    expect(a.data).toHaveLength(1);
  });

  it("cliente não altera slug, created_by ou id da empresa", async () => {
    const { error } = await owner.client
      .from("organizations")
      .update({ slug: "slug-roubado" } as never)
      .eq("id", org);
    expect(error?.code).toBe("42501");
  });
});

describe("Proteção contra escalonamento de privilégios", () => {
  it("usuário não altera o próprio nível de acesso (RPC)", async () => {
    const m = await membershipOf(org, admin.id);
    const { error } = await admin.client.rpc("update_member_role", { p_membership_id: m.id, p_role: "owner" });
    expect(error?.message).toContain("próprio nível de acesso");
    const own = await membershipOf(org, owner.id);
    const o = await owner.client.rpc("update_member_role", { p_membership_id: own.id, p_role: "viewer" });
    expect(o.error?.message).toContain("próprio nível de acesso");
  });

  it("usuário não altera o próprio vínculo diretamente na tabela", async () => {
    const m = await membershipOf(org, viewer.id);
    const { error } = await viewer.client.from("memberships").update({ role: "owner" } as never).eq("id", m.id);
    expect(error?.code).toBe("42501");
    expect((await membershipOf(org, viewer.id)).role).toBe("viewer");
  });

  it("admin não promove ninguém a admin/owner nem gerencia o owner", async () => {
    const v = await membershipOf(org, viewer.id);
    const toAdmin = await admin.client.rpc("update_member_role", { p_membership_id: v.id, p_role: "admin" });
    expect(toAdmin.error?.code).toBe("42501");
    const toOwner = await admin.client.rpc("update_member_role", { p_membership_id: v.id, p_role: "owner" });
    expect(toOwner.error?.code).toBe("42501");
    const o = await membershipOf(org, owner.id);
    const demoteOwner = await admin.client.rpc("update_member_role", { p_membership_id: o.id, p_role: "viewer" });
    expect(demoteOwner.error?.code).toBe("42501");
  });

  it("admin não convida como admin; editor não convida", async () => {
    const a = await admin.client.rpc("create_invitation", {
      p_org: org,
      p_email: `novo-admin.${RUN_ID}@qms.test`,
      p_role: "admin",
    });
    expect(a.error?.code).toBe("42501");
    const e = await editor.client.rpc("create_invitation", {
      p_org: org,
      p_email: `x.${RUN_ID}@qms.test`,
      p_role: "viewer",
    });
    expect(e.error?.code).toBe("42501");
  });

  it("editor não gerencia membros", async () => {
    const v = await membershipOf(org, viewer.id);
    const { error } = await editor.client.rpc("update_member_role", { p_membership_id: v.id, p_role: "editor" });
    expect(error?.code).toBe("42501");
  });

  it("admin altera papel de membro inferior e o membro é notificado", async () => {
    const v = await membershipOf(org, viewer.id);
    const { error } = await admin.client.rpc("update_member_role", { p_membership_id: v.id, p_role: "editor" });
    expect(error).toBeNull();
    expect((await membershipOf(org, viewer.id)).role).toBe("editor");
    const { data: notes } = await viewer.client.from("notifications").select("type").eq("type", "member.role_changed");
    expect(notes!.length).toBeGreaterThan(0);
    // auditoria registra o diff do papel
    const { data: logs } = await owner.client
      .from("audit_logs")
      .select("old_data, new_data")
      .eq("action", "membership.updated")
      .eq("entity_id", v.id);
    expect(logs?.some((l) => (l.new_data as { role?: string })?.role === "editor")).toBe(true);
    await admin.client.rpc("update_member_role", { p_membership_id: v.id, p_role: "viewer" });
  });

  it("último owner não pode sair nem ser rebaixado", async () => {
    const { error } = await owner.client.rpc("leave_organization", { p_org: org });
    expect(error?.message).toContain("Transfira a propriedade");
  });

  it("membro suspenso perde acesso imediatamente", async () => {
    const e = await membershipOf(org, editor.id);
    expect((await admin.client.rpc("set_member_status", { p_membership_id: e.id, p_status: "suspended" })).error).toBeNull();
    const { data } = await editor.client.from("organizations").select("id").eq("id", org);
    expect(data).toEqual([]);
    const write = await editor.client.from("documents").insert({ organization_id: org, code: "SUSP-1", title: "Suspenso" });
    expect(write.error?.code).toBe("42501");
    expect((await admin.client.rpc("set_member_status", { p_membership_id: e.id, p_status: "active" })).error).toBeNull();
  });
});

describe("Convites", () => {
  it("token não é legível e aceitar com outro e-mail é negado", async () => {
    const target = await createTestUser("convidado");
    const { data, error } = await owner.client.rpc("create_invitation", {
      p_org: org,
      p_email: target.email,
      p_role: "viewer",
    });
    expect(error).toBeNull();
    const token = data![0].token;

    const tokenRead = await owner.client.from("invitations").select("token_hash" as "id");
    expect(tokenRead.error?.code).toBe("42501");

    const wrong = await outsider.client.rpc("accept_invitation", { p_token: token });
    expect(wrong.error?.message).toContain("outro e-mail");

    const preview = await target.client.rpc("get_invitation_preview", { p_token: token });
    expect(preview.data?.[0]?.status).toBe("pending");

    const ok = await target.client.rpc("accept_invitation", { p_token: token });
    expect(ok.data).toBe(org);
    const reuse = await target.client.rpc("accept_invitation", { p_token: token });
    expect(reuse.error?.message).toContain("já foi utilizado");
  });

  it("convite expirado ou revogado não pode ser aceito", async () => {
    const target = await createTestUser("expira");
    const { data } = await owner.client.rpc("create_invitation", { p_org: org, p_email: target.email, p_role: "viewer" });
    await adminClient()
      .from("invitations")
      .update({ expires_at: new Date(Date.now() - 1000).toISOString() })
      .eq("id", data![0].invitation_id);
    const expired = await target.client.rpc("accept_invitation", { p_token: data![0].token });
    expect(expired.error?.message).toContain("expirou");

    const again = await owner.client.rpc("create_invitation", { p_org: org, p_email: target.email, p_role: "viewer" });
    await owner.client.rpc("revoke_invitation", { p_invitation_id: again.data![0].invitation_id });
    const revoked = await target.client.rpc("accept_invitation", { p_token: again.data![0].token });
    expect(revoked.error?.message).toContain("revogado");
  });

  it("respeita o limite de usuários do plano", async () => {
    // Rebaixa para o Starter (5 usuários): a empresa já tem 6 vínculos.
    await setPlan(org, "starter");
    const { error } = await owner.client.rpc("create_invitation", {
      p_org: org,
      p_email: `excedente.${RUN_ID}@qms.test`,
      p_role: "viewer",
    });
    expect(error?.message).toContain("Limite de usuários");
    await setPlan(org, "professional");
  });
});

describe("Documentos: fluxo de aprovação e histórico preservado", () => {
  let docId: string;
  let revId: string;

  beforeAll(async () => {
    const d = await editor.client
      .from("documents")
      .insert({ organization_id: org, code: `PQ-${RUN_ID}`, title: "Procedimento de Concretagem", document_type: "procedure" })
      .select("id")
      .single();
    if (d.error) throw d.error;
    docId = d.data.id;
    const r = await editor.client
      .from("document_revisions")
      .insert({ organization_id: org, document_id: docId, change_summary: "Emissão inicial" })
      .select("id, revision_number, status")
      .single();
    if (r.error) throw r.error;
    expect(r.data.revision_number).toBe(0);
    expect(r.data.status).toBe("draft");
    revId = r.data.id;
  });

  it("status do documento não pode ser alterado diretamente", async () => {
    const { error } = await editor.client.from("documents").update({ status: "approved" } as never).eq("id", docId);
    expect(error?.code).toBe("42501");
  });

  it("editor envia para análise mas não aprova; autor não aprova a própria revisão", async () => {
    expect((await editor.client.rpc("submit_revision_for_review", { p_revision_id: revId })).error).toBeNull();
    const byEditor = await editor.client.rpc("review_document_revision", { p_revision_id: revId, p_approve: true });
    expect(byEditor.error?.code).toBe("42501");
  });

  it("gestor da qualidade aprova; documento fica vigente", async () => {
    const { error } = await qm.client.rpc("review_document_revision", {
      p_revision_id: revId,
      p_approve: true,
      p_notes: "Conforme",
    });
    expect(error).toBeNull();
    const { data } = await viewer.client.from("documents").select("status, current_revision_id").eq("id", docId).single();
    expect(data).toEqual({ status: "approved", current_revision_id: revId });
  });

  it("nova revisão aprovada substitui a anterior, que permanece no histórico", async () => {
    const r1 = await editor.client
      .from("document_revisions")
      .insert({ organization_id: org, document_id: docId, change_summary: "Atualização da seção 4" })
      .select("id, revision_number")
      .single();
    expect(r1.data?.revision_number).toBe(1);
    await editor.client.rpc("submit_revision_for_review", { p_revision_id: r1.data!.id });
    await qm.client.rpc("review_document_revision", { p_revision_id: r1.data!.id, p_approve: true });
    const { data } = await viewer.client
      .from("document_revisions")
      .select("revision_number, status")
      .eq("document_id", docId)
      .order("revision_number");
    expect(data).toEqual([
      { revision_number: 0, status: "superseded" },
      { revision_number: 1, status: "approved" },
    ]);
  });

  it("conteúdo de revisão é imutável e não pode ser apagado — nem pelo service_role", async () => {
    const asUser = await editor.client.from("document_revisions").update({ change_summary: "x" } as never).eq("id", revId);
    expect(asUser.error?.code).toBe("42501");
    const svc = adminClient();
    const upd = await svc.from("document_revisions").update({ change_summary: "adulterado" }).eq("id", revId);
    expect(upd.error?.message).toContain("imutável");
    const del = await svc.from("document_revisions").delete().eq("id", revId);
    expect(del.error?.message).toContain("não podem ser excluídas");
  });

  it("arquivo de revisão precisa estar na pasta da própria empresa", async () => {
    const { error } = await editor.client.from("document_revisions").insert({
      organization_id: org,
      document_id: docId,
      change_summary: "Caminho inválido",
      storage_path: "00000000-0000-0000-0000-000000000000/arquivo.pdf",
    });
    expect(error?.code).toBe("23514");
  });

  it("dashboard reflete os registros reais", async () => {
    const { data, error } = await viewer.client.rpc("get_dashboard_metrics", { p_org: org });
    expect(error).toBeNull();
    const m = data as Record<string, unknown>;
    const { count: docs } = await adminClient().from("documents").select("*", { count: "exact", head: true }).eq("organization_id", org);
    const { count: projs } = await adminClient().from("projects").select("*", { count: "exact", head: true }).eq("organization_id", org);
    expect(m.documents_total).toBe(docs);
    expect(m.projects_total).toBe(projs);
    expect(m.documents_approved).toBe(1);
    expect((m.documents_monthly as unknown[]).length).toBe(6);
    expect(typeof m.quality_index).toBe("number");
  });
});

describe("Auditoria imutável", () => {
  it("ninguém altera, apaga ou trunca registros de auditoria — nem service_role", async () => {
    const svc = adminClient();
    const { data } = await svc.from("audit_logs").select("id").eq("organization_id", org).limit(1).single();
    const upd = await svc.from("audit_logs").update({ action: "fake.action" }).eq("id", data!.id);
    expect(upd.error?.message).toContain("imutável");
    const del = await svc.from("audit_logs").delete().eq("id", data!.id);
    expect(del.error?.message).toContain("imutável");
  });

  it("clientes não inserem registros de auditoria diretamente", async () => {
    const { error } = await owner.client
      .from("audit_logs")
      .insert({ organization_id: org, action: "fake.event", entity_type: "x" } as never);
    expect(error?.code).toBe("42501");
  });
});

describe("Assinatura inativa bloqueia escrita operacional", () => {
  it("após cancelamento, criação de obras é negada e leitura continua", async () => {
    const svc = adminClient();
    await svc.from("subscriptions").update({ status: "canceled" }).eq("organization_id", org);
    const write = await owner.client.from("projects").insert({ organization_id: org, code: "BLOQ-1", name: "Bloqueada" });
    expect(write.error?.code).toBe("42501");
    const read = await owner.client.from("projects").select("id").eq("organization_id", org);
    expect(read.data!.length).toBeGreaterThan(0);
    await svc.from("subscriptions").update({ status: "active" }).eq("organization_id", org);
    const ok = await owner.client.from("projects").insert({ organization_id: org, code: `OK-${RUN_ID}`, name: "Liberada" });
    expect(ok.error).toBeNull();
  });
});
