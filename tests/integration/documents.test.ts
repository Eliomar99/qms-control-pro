/**
 * Etapa 02 — Obras e Documentos: arquivos de revisão verificados no banco,
 * ciclo de revisão, cancelamento, obsolescência, notificações, auditoria de
 * downloads e isolamento entre empresas no Storage.
 */
import { beforeAll, describe, expect, it } from "vitest";
import {
  adminClient,
  createOrg,
  createRevisionWithFile,
  createTestUser,
  inviteAndAccept,
  PDF_BYTES,
  RUN_ID,
  uploadDocumentFile,
  type TestUser,
} from "../helpers/supabase";

let owner: TestUser;
let qm: TestUser;
let editor: TestUser;
let editor2: TestUser;
let viewer: TestUser;
let rival: TestUser; // dono de outra empresa
let org: string;
let rivalOrg: string;
let projectId: string;

async function setProfessional(orgId: string) {
  const svc = adminClient();
  const { data: plan } = await svc.from("plans").select("id").eq("code", "professional").single();
  const { error } = await svc.from("subscriptions").update({ plan_id: plan!.id, status: "active" }).eq("organization_id", orgId);
  if (error) throw error;
}

async function newDocument(code: string, user: TestUser = editor, project: string | null = null) {
  const { data, error } = await user.client
    .from("documents")
    .insert({ organization_id: org, project_id: project, code: `${code}-${RUN_ID}`, title: `Documento ${code}`, document_type: "procedure" })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

beforeAll(async () => {
  [owner, qm, editor, editor2, viewer, rival] = await Promise.all([
    createTestUser("doc-owner"),
    createTestUser("doc-qm"),
    createTestUser("doc-editor"),
    createTestUser("doc-editor2"),
    createTestUser("doc-viewer"),
    createTestUser("doc-rival"),
  ]);
  org = await createOrg(owner, `Construtora Épsilon ${RUN_ID}`);
  rivalOrg = await createOrg(rival, `Concorrente Zeta ${RUN_ID}`);
  await setProfessional(org);
  await inviteAndAccept(owner, org, qm, "quality_manager");
  await inviteAndAccept(owner, org, editor, "editor");
  await inviteAndAccept(owner, org, editor2, "editor");
  await inviteAndAccept(owner, org, viewer, "viewer");

  const { data, error } = await qm.client
    .from("projects")
    .insert({ organization_id: org, code: `OB-${RUN_ID}`, name: "Edifício Aurora", status: "active", manager_id: qm.id })
    .select("id")
    .single();
  if (error) throw error;
  projectId = data.id;
});

describe("Obras", () => {
  it("editor não cria obra; visualizador lê", async () => {
    const ins = await editor.client.from("projects").insert({ organization_id: org, code: `X-${RUN_ID}`, name: "Não pode" });
    expect(ins.error?.code).toBe("42501");
    const { data } = await viewer.client.from("projects").select("id, name").eq("id", projectId).single();
    expect(data?.name).toBe("Edifício Aurora");
  });

  it("responsável precisa ser membro ativo da empresa", async () => {
    const { error } = await qm.client.from("projects").update({ manager_id: rival.id }).eq("id", projectId);
    expect(error?.code).toBe("23514");
  });

  it("código de obra é único por empresa", async () => {
    const { error } = await qm.client.from("projects").insert({ organization_id: org, code: `OB-${RUN_ID}`, name: "Duplicada" });
    expect(error?.code).toBe("23505");
  });

  it("obra com documentos não pode ser excluída; sem documentos, o proprietário exclui", async () => {
    await newDocument("VINC", editor, projectId);
    const blocked = await owner.client.from("projects").delete().eq("id", projectId).select("id");
    expect(blocked.error?.code).toBe("23503");

    const { data: empty } = await qm.client
      .from("projects")
      .insert({ organization_id: org, code: `TMP-${RUN_ID}`, name: "Obra temporária" })
      .select("id")
      .single();
    // gestor da qualidade não tem projects.delete: nenhuma linha é afetada
    const byQm = await qm.client.from("projects").delete().eq("id", empty!.id).select("id");
    expect(byQm.data).toEqual([]);
    const byOwner = await owner.client.from("projects").delete().eq("id", empty!.id).select("id");
    expect(byOwner.data).toHaveLength(1);
  });

  it("documento não pode apontar para obra de outra empresa", async () => {
    const { data: rp } = await rival.client
      .from("projects")
      .insert({ organization_id: rivalOrg, code: `R-${RUN_ID}`, name: "Obra rival" })
      .select("id")
      .single();
    const { error } = await editor.client
      .from("documents")
      .insert({ organization_id: org, project_id: rp!.id, code: `CROSS-${RUN_ID}`, title: "Cruzado" });
    expect(error).not.toBeNull();
  });
});

describe("Arquivos de revisão verificados no banco", () => {
  let docId: string;
  beforeAll(async () => {
    docId = await newDocument("ARQ");
  });

  it("upload só é aceito na pasta de um documento existente da empresa", async () => {
    const fake = await uploadDocumentFile(editor, org, "00000000-0000-0000-0000-000000000000");
    expect(fake.error).not.toBeNull();
    const own = await uploadDocumentFile(editor, org, docId);
    expect(own.error).toBeNull();
  });

  it("visualizador não envia arquivos; outra empresa também não", async () => {
    expect((await uploadDocumentFile(viewer, org, docId)).error).not.toBeNull();
    expect((await uploadDocumentFile(rival, org, docId)).error).not.toBeNull();
  });

  it("tipos fora da lista são recusados pelo Storage", async () => {
    const r = await uploadDocumentFile(editor, org, docId, { name: "script.sh", contentType: "text/x-sh" });
    expect(r.error).not.toBeNull();
  });

  it("extensão e tipo precisam coincidir", async () => {
    const { path, error } = await uploadDocumentFile(editor, org, docId, { name: "planta.pdf", contentType: "image/png" });
    expect(error).toBeNull();
    const ins = await editor.client
      .from("document_revisions")
      .insert({ organization_id: org, document_id: docId, change_summary: "Tipo trocado", storage_path: path });
    expect(ins.error?.message).toContain("não corresponde");
  });

  it("arquivo inexistente é recusado", async () => {
    const path = `${org}/${docId}/${crypto.randomUUID()}/fantasma.pdf`;
    const ins = await editor.client
      .from("document_revisions")
      .insert({ organization_id: org, document_id: docId, change_summary: "Sem arquivo", storage_path: path });
    expect(ins.error?.code).toBe("P0002");
  });

  it("não é possível anexar arquivo enviado por outro usuário", async () => {
    const { path } = await uploadDocumentFile(editor, org, docId);
    const ins = await editor2.client
      .from("document_revisions")
      .insert({ organization_id: org, document_id: docId, change_summary: "Arquivo alheio", storage_path: path });
    expect(ins.error?.code).toBe("42501");
  });

  it("arquivo precisa estar na pasta do próprio documento", async () => {
    const other = await newDocument("ARQ2");
    const { path } = await uploadDocumentFile(editor, org, other);
    const ins = await editor.client
      .from("document_revisions")
      .insert({ organization_id: org, document_id: docId, change_summary: "Pasta errada", storage_path: path });
    expect(ins.error?.code).toBe("23514");
  });

  it("tamanho e tipo vêm do Storage, não do cliente", async () => {
    const { path } = await uploadDocumentFile(editor, org, docId);
    const { data, error } = await editor.client
      .from("document_revisions")
      .insert({
        organization_id: org,
        document_id: docId,
        change_summary: "Metadados forjados",
        storage_path: path,
        file_size_bytes: 999999999,
        mime_type: "application/x-forjado",
      })
      .select("file_size_bytes, mime_type")
      .single();
    expect(error).toBeNull();
    expect(data).toEqual({ file_size_bytes: PDF_BYTES.byteLength, mime_type: "application/pdf" });
  });

  it("o mesmo arquivo não pode ser usado em duas revisões", async () => {
    const d = await newDocument("DUP");
    const { path } = await uploadDocumentFile(editor, org, d);
    const first = await editor.client
      .from("document_revisions")
      .insert({ organization_id: org, document_id: d, change_summary: "Primeira", storage_path: path })
      .select("id")
      .single();
    await editor.client.rpc("cancel_document_revision", { p_revision_id: first.data!.id, p_reason: "Teste de duplicidade" });
    const again = await editor.client
      .from("document_revisions")
      .insert({ organization_id: org, document_id: d, change_summary: "Reuso", storage_path: path });
    expect(again.error?.code).toBe("23505");
  });
});

describe("Ciclo de revisão", () => {
  let docId: string;
  let revId: string;

  beforeAll(async () => {
    docId = await newDocument("CIC", editor, projectId);
  });

  it("revisão sem arquivo não pode ir para análise", async () => {
    const { data } = await editor.client
      .from("document_revisions")
      .insert({ organization_id: org, document_id: docId, change_summary: "Rascunho sem arquivo" })
      .select("id")
      .single();
    const sub = await editor.client.rpc("submit_revision_for_review", { p_revision_id: data!.id });
    expect(sub.error?.message).toContain("Anexe o arquivo");
    revId = data!.id;
  });

  it("só existe uma revisão em andamento por documento", async () => {
    const { path } = await uploadDocumentFile(editor, org, docId);
    const second = await editor.client
      .from("document_revisions")
      .insert({ organization_id: org, document_id: docId, change_summary: "Paralela", storage_path: path });
    expect(second.error?.message).toContain("revisão em andamento");
  });

  it("outro editor não cancela; o autor cancela e o histórico permanece", async () => {
    const byOther = await editor2.client.rpc("cancel_document_revision", { p_revision_id: revId, p_reason: "Não sou o autor" });
    expect(byOther.error?.code).toBe("42501");
    const noReason = await editor.client.rpc("cancel_document_revision", { p_revision_id: revId, p_reason: " " });
    expect(noReason.error?.code).toBe("22023");
    expect((await editor.client.rpc("cancel_document_revision", { p_revision_id: revId, p_reason: "Arquivo faltando" })).error).toBeNull();
    const { data } = await viewer.client.from("document_revisions").select("status, review_notes").eq("id", revId).single();
    expect(data).toEqual({ status: "canceled", review_notes: "Arquivo faltando" });
  });

  it("envio notifica os aprovadores (não o autor) com link para o documento", async () => {
    const rev = await createRevisionWithFile(editor, org, docId, "Emissão para análise");
    expect(rev.revision_number).toBe(1);
    expect((await editor.client.rpc("submit_revision_for_review", { p_revision_id: rev.id })).error).toBeNull();
    revId = rev.id;

    const { data: qmNotes } = await qm.client
      .from("notifications")
      .select("type, link")
      .eq("type", "document.review_requested")
      .eq("link", `/documents/${docId}`);
    expect(qmNotes).toHaveLength(1);
    const { data: own } = await editor.client.from("notifications").select("id").eq("type", "document.review_requested");
    expect(own).toEqual([]);
    const { data: doc } = await viewer.client.from("documents").select("status").eq("id", docId).single();
    expect(doc?.status).toBe("in_review");
  });

  it("reprovação exige parecer e notifica o autor", async () => {
    const semMotivo = await qm.client.rpc("review_document_revision", { p_revision_id: revId, p_approve: false });
    expect(semMotivo.error?.code).toBe("22023");
    const { error } = await qm.client.rpc("review_document_revision", {
      p_revision_id: revId,
      p_approve: false,
      p_notes: "Falta a seção de responsabilidades",
    });
    expect(error).toBeNull();
    const { data: doc } = await viewer.client.from("documents").select("status").eq("id", docId).single();
    expect(doc?.status).toBe("rejected");
    const { data: notes } = await editor.client.from("notifications").select("link").eq("type", "document.rejected");
    expect(notes?.[0]?.link).toBe(`/documents/${docId}`);
  });

  it("nova revisão após reprovação é aprovada por outro usuário", async () => {
    const rev = await createRevisionWithFile(editor, org, docId, "Seção de responsabilidades incluída");
    expect(rev.revision_number).toBe(2);
    await editor.client.rpc("submit_revision_for_review", { p_revision_id: rev.id });
    expect((await qm.client.rpc("review_document_revision", { p_revision_id: rev.id, p_approve: true })).error).toBeNull();
    const { data } = await viewer.client
      .from("document_revisions")
      .select("revision_number, status")
      .eq("document_id", docId)
      .order("revision_number");
    expect(data).toEqual([
      { revision_number: 0, status: "canceled" },
      { revision_number: 1, status: "rejected" },
      { revision_number: 2, status: "approved" },
    ]);
  });
});

describe("Downloads auditados e isolamento", () => {
  let docId: string;
  let rev: { id: string };
  let path: string;

  beforeAll(async () => {
    docId = await newDocument("DL");
    const up = await uploadDocumentFile(editor, org, docId);
    path = up.path;
    const { data, error } = await editor.client
      .from("document_revisions")
      .insert({ organization_id: org, document_id: docId, change_summary: "Para download", storage_path: path })
      .select("id")
      .single();
    if (error) throw error;
    rev = data;
  });

  it("visualizador registra o download e lê o arquivo", async () => {
    expect((await viewer.client.rpc("log_document_download", { p_revision_id: rev.id })).error).toBeNull();
    const { data: signed, error } = await viewer.client.storage.from("documents").createSignedUrl(path, 60);
    expect(error).toBeNull();
    const res = await fetch(signed!.signedUrl);
    expect(res.status).toBe(200);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PDF_BYTES);

    const { data: logs } = await owner.client
      .from("audit_logs")
      .select("action, actor_id, entity_id")
      .eq("organization_id", org)
      .eq("action", "document_revision.downloaded")
      .eq("entity_id", rev.id);
    expect(logs).toEqual([{ action: "document_revision.downloaded", actor_id: viewer.id, entity_id: rev.id }]);
  });

  it("outra empresa não registra, não assina URL e não baixa", async () => {
    const log = await rival.client.rpc("log_document_download", { p_revision_id: rev.id });
    expect(log.error?.code).toBe("P0002");
    const signed = await rival.client.storage.from("documents").createSignedUrl(path, 60);
    expect(signed.error).not.toBeNull();
    const dl = await rival.client.storage.from("documents").download(path);
    expect(dl.error).not.toBeNull();
  });

  it("arquivos de revisão não podem ser apagados nem sobrescritos", async () => {
    const del = await owner.client.storage.from("documents").remove([path]);
    expect(del.data ?? []).toEqual([]);
    const over = await editor.client.storage.from("documents").upload(path, PDF_BYTES, { contentType: "application/pdf", upsert: true });
    expect(over.error).not.toBeNull();
    const still = await viewer.client.storage.from("documents").download(path);
    expect(still.error).toBeNull();
  });
});

describe("Obsolescência", () => {
  let docId: string;
  beforeAll(async () => {
    docId = await newDocument("OBS");
    const rev = await createRevisionWithFile(editor, org, docId, "Versão inicial");
    await editor.client.rpc("submit_revision_for_review", { p_revision_id: rev.id });
    await qm.client.rpc("review_document_revision", { p_revision_id: rev.id, p_approve: true });
  });

  it("editor não torna obsoleto; gestor da qualidade sim, com motivo", async () => {
    expect((await editor.client.rpc("set_document_obsolete", { p_document_id: docId, p_reason: "Substituído" })).error?.code).toBe("42501");
    expect((await qm.client.rpc("set_document_obsolete", { p_document_id: docId, p_reason: "" })).error?.code).toBe("22023");
    expect((await qm.client.rpc("set_document_obsolete", { p_document_id: docId, p_reason: "Substituído pelo PQ-020" })).error).toBeNull();
  });

  it("documento obsoleto fica somente leitura", async () => {
    const upd = await editor.client.from("documents").update({ title: "Alterado" }).eq("id", docId);
    expect(upd.error?.message).toContain("obsoleto");
    expect((await uploadDocumentFile(editor, org, docId)).error).not.toBeNull();
    const ins = await editor.client
      .from("document_revisions")
      .insert({ organization_id: org, document_id: docId, change_summary: "Depois de obsoleto" });
    expect(ins.error?.message).toContain("obsoleto");
  });
});
