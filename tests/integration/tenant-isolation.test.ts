/**
 * Testes de isolamento multiempresa executados contra a API real (PostgREST + RLS).
 * Nenhum filtro de frontend é usado: cada consulta é feita "sem WHERE de tenant"
 * para provar que o banco, sozinho, impede o vazamento entre organizações.
 */
import { beforeAll, describe, expect, it } from "vitest";
import {
  adminClient,
  anonClient,
  createOrg,
  createTestUser,
  inviteAndAccept,
  RUN_ID,
  type TestUser,
} from "../helpers/supabase";

let alice: TestUser; // owner da Empresa A
let bob: TestUser; // owner da Empresa B
let carol: TestUser; // viewer da Empresa A
let mallory: TestUser; // sem empresa
let orgA: string;
let orgB: string;
let projectA: string;
let projectB: string;
let documentB: string;

beforeAll(async () => {
  [alice, bob, carol, mallory] = await Promise.all([
    createTestUser("alice"),
    createTestUser("bob"),
    createTestUser("carol"),
    createTestUser("mallory"),
  ]);
  orgA = await createOrg(alice, `Construtora Alfa ${RUN_ID}`);
  orgB = await createOrg(bob, `Energia Beta ${RUN_ID}`);
  await inviteAndAccept(alice, orgA, carol, "viewer");

  const pa = await alice.client
    .from("projects")
    .insert({ organization_id: orgA, code: "OBRA-A1", name: "Residencial Alfa" })
    .select("id")
    .single();
  if (pa.error) throw pa.error;
  projectA = pa.data.id;

  const pb = await bob.client
    .from("projects")
    .insert({ organization_id: orgB, code: "OBRA-B1", name: "Usina Beta" })
    .select("id")
    .single();
  if (pb.error) throw pb.error;
  projectB = pb.data.id;

  const db = await bob.client
    .from("documents")
    .insert({ organization_id: orgB, code: "PQ-001", title: "Procedimento Beta", project_id: projectB })
    .select("id")
    .single();
  if (db.error) throw db.error;
  documentB = db.data.id;
});

describe("Leitura entre organizações", () => {
  const tables = [
    "organizations",
    "memberships",
    "projects",
    "documents",
    "document_revisions",
    "subscriptions",
    "invitations",
    "audit_logs",
    "notifications",
  ] as const;

  it.each(tables)("usuário da Empresa A não lê dados da Empresa B em %s", async (table) => {
    // invitations: token_hash não tem GRANT de leitura, por isso as colunas são explícitas.
    const columns = table === "invitations" ? "id, organization_id, email" : "*";
    const { data, error } = await alice.client.from(table).select(columns);
    expect(error).toBeNull();
    const leaked = (data ?? []).filter((row) => {
      const r = row as unknown as Record<string, unknown>;
      return r.organization_id === orgB || (table === "organizations" && r.id === orgB);
    });
    expect(leaked).toHaveLength(0);
  });

  it("consulta direta pelo id de outra empresa retorna vazio", async () => {
    const org = await alice.client.from("organizations").select("*").eq("id", orgB);
    expect(org.data).toEqual([]);
    const proj = await alice.client.from("projects").select("*").eq("id", projectB);
    expect(proj.data).toEqual([]);
    const doc = await alice.client.from("documents").select("*").eq("id", documentB);
    expect(doc.data).toEqual([]);
  });

  it("cada owner enxerga apenas a própria empresa", async () => {
    const a = await alice.client.from("organizations").select("id");
    expect(a.data?.map((o) => o.id)).toEqual([orgA]);
    const b = await bob.client.from("organizations").select("id");
    expect(b.data?.map((o) => o.id)).toEqual([orgB]);
  });

  it("perfis de usuários de outra empresa não são visíveis", async () => {
    const { data } = await bob.client.from("profiles").select("id");
    const ids = data?.map((p) => p.id) ?? [];
    expect(ids).toContain(bob.id);
    expect(ids).not.toContain(alice.id);
    expect(ids).not.toContain(carol.id);
  });

  it("membros da mesma empresa veem os perfis uns dos outros", async () => {
    const { data } = await carol.client.from("profiles").select("id");
    const ids = data?.map((p) => p.id) ?? [];
    expect(ids).toEqual(expect.arrayContaining([alice.id, carol.id]));
    expect(ids).not.toContain(bob.id);
  });

  it("usuário sem empresa não enxerga nenhum dado empresarial", async () => {
    for (const table of ["organizations", "projects", "documents", "memberships", "audit_logs"] as const) {
      const { data } = await mallory.client.from(table).select("*");
      expect(data, table).toEqual([]);
    }
  });

  it("visitante anônimo não tem acesso às tabelas", async () => {
    const anon = anonClient();
    for (const table of ["organizations", "profiles", "projects", "documents", "audit_logs", "plans"] as const) {
      const { data, error } = await anon.from(table).select("*");
      expect(error?.code ?? (data?.length === 0 ? "empty" : "leak"), table).not.toBe("leak");
      expect(data ?? [], table).toEqual([]);
    }
  });

  it("dashboard e busca global de outra empresa são negados", async () => {
    const dash = await alice.client.rpc("get_dashboard_metrics", { p_org: orgB });
    expect(dash.error?.code).toBe("42501");
    const search = await alice.client.rpc("global_search", { p_org: orgB, p_query: "Usina" });
    expect(search.data ?? []).toEqual([]);
    const own = await alice.client.rpc("global_search", { p_org: orgA, p_query: "Alfa" });
    expect(own.data?.some((r) => r.id === projectA)).toBe(true);
  });
});

describe("Escrita entre organizações", () => {
  it("não permite criar obra na Empresa B", async () => {
    const { error } = await alice.client
      .from("projects")
      .insert({ organization_id: orgB, code: "INVASAO", name: "Tentativa" });
    expect(error?.code).toBe("42501");
  });

  it("não permite criar documento na Empresa B", async () => {
    const { error } = await alice.client
      .from("documents")
      .insert({ organization_id: orgB, code: "INV-1", title: "Tentativa" });
    expect(error?.code).toBe("42501");
  });

  it("não permite vincular documento da Empresa A a obra da Empresa B (FK composta)", async () => {
    const { error } = await alice.client
      .from("documents")
      .insert({ organization_id: orgA, code: "CROSS-1", title: "Cruzado", project_id: projectB });
    expect(error?.code).toBe("23503");
  });

  it("não permite alterar nem excluir dados da Empresa B", async () => {
    const upd = await alice.client.from("organizations").update({ name: "Hackeada" }).eq("id", orgB).select();
    expect(upd.data ?? []).toEqual([]);
    const updP = await alice.client.from("projects").update({ name: "Hackeada" }).eq("id", projectB).select();
    expect(updP.data ?? []).toEqual([]);
    const del = await alice.client.from("projects").delete().eq("id", projectB).select();
    expect(del.data ?? []).toEqual([]);

    const { data } = await adminClient().from("projects").select("name").eq("id", projectB).single();
    expect(data?.name).toBe("Usina Beta");
  });

  it("não permite mover uma obra para outra empresa", async () => {
    const { error } = await alice.client
      .from("projects")
      .update({ organization_id: orgB } as never)
      .eq("id", projectA);
    expect(error?.code).toBe("42501");
  });

  it("não permite convidar usuários para a Empresa B", async () => {
    const { error } = await alice.client.rpc("create_invitation", {
      p_org: orgB,
      p_email: `intruso.${RUN_ID}@qms.test`,
      p_role: "viewer",
    });
    expect(error?.code).toBe("42501");
  });

  it("não permite inserir vínculo (membership) diretamente", async () => {
    const { error } = await alice.client
      .from("memberships")
      .insert({ organization_id: orgB, user_id: alice.id, role: "owner" } as never);
    expect(error?.code).toBe("42501");
  });

  it("não permite gerenciar membros da Empresa B", async () => {
    const { data: m } = await adminClient()
      .from("memberships")
      .select("id")
      .eq("organization_id", orgB)
      .eq("user_id", bob.id)
      .single();
    const { error } = await alice.client.rpc("update_member_role", { p_membership_id: m!.id, p_role: "viewer" });
    expect(error?.code).toBe("42501");
    const rm = await alice.client.rpc("remove_member", { p_membership_id: m!.id });
    expect(rm.error?.code).toBe("42501");
  });

  it("não permite gravar perfil apontando para empresa da qual não é membro", async () => {
    const { error } = await alice.client
      .from("profiles")
      .update({ last_organization_id: orgB })
      .eq("id", alice.id);
    expect(error?.code).toBe("42501");
  });
});

describe("Storage isolado por empresa", () => {
  it("permite enviar e ler logo na própria empresa e bloqueia a outra", async () => {
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const ownPath = `${orgA}/logo-${RUN_ID}.png`;
    const up = await alice.client.storage
      .from("organization-logos")
      .upload(ownPath, png, { contentType: "image/png" });
    expect(up.error).toBeNull();

    const cross = await alice.client.storage
      .from("organization-logos")
      .upload(`${orgB}/logo-${RUN_ID}.png`, png, { contentType: "image/png" });
    expect(cross.error).not.toBeNull();

    const bobRead = await bob.client.storage.from("organization-logos").download(ownPath);
    expect(bobRead.error).not.toBeNull();

    const carolRead = await carol.client.storage.from("organization-logos").download(ownPath);
    expect(carolRead.error).toBeNull();
  });

  it("viewer não envia arquivo; caminho fora do padrão de tenant é rejeitado", async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const viewerUp = await carol.client.storage.from("organization-logos").upload(`${orgA}/x-${RUN_ID}.png`, bytes, {
      contentType: "image/png",
    });
    expect(viewerUp.error).not.toBeNull();
    const badPath = await alice.client.storage.from("documents").upload(`sem-tenant/${RUN_ID}.pdf`, bytes);
    expect(badPath.error).not.toBeNull();
  });
});
