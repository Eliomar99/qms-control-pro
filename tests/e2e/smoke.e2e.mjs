/**
 * Teste ponta a ponta (navegador real) dos fluxos das Etapas 01 e 02.
 * Pré-requisitos: `npx supabase start` e a aplicação rodando em BASE_URL.
 *   node tests/e2e/smoke.e2e.mjs
 * Variáveis: BASE_URL (padrão http://localhost:3000), MAILPIT_URL (padrão http://127.0.0.1:54324),
 * SCREENSHOTS_DIR (opcional — salva capturas de tela).
 */
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";

// Usa o Playwright instalado no ambiente (ou no projeto).
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";
const SHOTS = process.env.SCREENSHOTS_DIR;
const RUN = Math.random().toString(36).slice(2, 8);
const PASSWORD = "Qualidade@2026";
const NEW_PASSWORD = "NovaSenha@2026x";
const ana = { name: "Ana Souza", email: `ana.${RUN}@qms.test` };
const bruno = { name: "Bruno Lima", email: `bruno.${RUN}@qms.test` };

if (SHOTS) mkdirSync(SHOTS, { recursive: true });

function randomCnpj() {
  const base = Array.from({ length: 12 }, () => Math.floor(Math.random() * 10)).join("");
  const dv = (s, w) => { const r = s.split("").reduce((a, c, i) => a + Number(c) * w[i], 0) % 11; return r < 2 ? 0 : 11 - r; };
  const d1 = dv(base, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = dv(base + d1, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return base + d1 + d2;
}

let step = 0;
async function check(name, fn) {
  step += 1;
  process.stdout.write(`${String(step).padStart(2, "0")}. ${name} … `);
  await fn();
  console.log("ok");
}

async function shot(page, name) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

async function signup(page, user, { emailLocked = false } = {}) {
  await page.getByLabel("Nome completo").fill(user.name);
  if (!emailLocked) await page.getByLabel("E-mail corporativo").fill(user.email);
  await page.getByRole("textbox", { name: "Senha", exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirmar senha").fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Criar conta" }).click();
}

async function login(page, email, password) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("E-mail").fill(email);
  await page.getByRole("textbox", { name: "Senha", exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

async function logout(page) {
  await page.getByRole("button", { name: "Menu do usuário" }).click();
  await page.getByRole("button", { name: "Sair" }).click();
  await page.waitForURL(/\/login/);
}

async function latestEmailTo(address) {
  for (let i = 0; i < 30; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`);
    const json = await res.json();
    if (json.messages?.length) {
      const msg = await (await fetch(`${MAILPIT}/api/v1/message/${json.messages[0].ID}`)).json();
      return msg;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Nenhum e-mail recebido para ${address}`);
}

const browser = await chromium.launch();
const viewport = { width: 1440, height: 900 };
const ctxA = await browser.newContext({ viewport, deviceScaleFactor: SHOTS ? 2 : 1, locale: "pt-BR" });
const ctxB = await browser.newContext({ viewport, deviceScaleFactor: SHOTS ? 2 : 1, locale: "pt-BR" });
const a = await ctxA.newPage();
const b = await ctxB.newPage();
let inviteLink;
let documentUrl;
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

try {
  await check("rota protegida redireciona visitante para o login", async () => {
    await a.goto(`${BASE}/dashboard`);
    await a.waitForURL(/\/login\?next=%2Fdashboard/);
    await shot(a, "01-login");
  });

  await check("API protegida responde 401 sem sessão", async () => {
    const res = await a.request.get(`${BASE}/api/search?q=teste`);
    assert.equal(res.status(), 401);
  });

  await check("cadastro valida senha fraca no formulário", async () => {
    await a.goto(`${BASE}/signup`);
    await a.getByRole("textbox", { name: "Senha", exact: true }).fill("123");
    await a.getByRole("button", { name: "Criar conta" }).click();
    await a.getByText("Mínimo de 10 caracteres.").first().waitFor();
  });

  await check("cadastro do usuário leva ao onboarding", async () => {
    await a.goto(`${BASE}/signup`);
    await signup(a, ana);
    await a.waitForURL(/\/onboarding/);
  });

  await check("CNPJ inválido é rejeitado no cadastro da empresa", async () => {
    await a.getByLabel("Nome da empresa").fill(`Construtora Horizonte ${RUN}`);
    await a.getByLabel("CNPJ").fill("11.222.333/0001-80");
    await a.getByLabel("Segmento").selectOption("construction");
    await a.getByRole("button", { name: /Criar empresa/ }).click();
    await a.getByText("CNPJ inválido.").waitFor();
  });

  await check("cadastro da empresa cria o tenant e abre o dashboard", async () => {
    await a.getByLabel("CNPJ").fill(randomCnpj());
    await a.getByRole("textbox", { name: "Cidade", exact: true }).fill("São Paulo");
    await a.getByLabel("UF").selectOption("SP");
    await a.getByRole("button", { name: /Criar empresa/ }).click();
    await a.waitForURL(/\/dashboard\?welcome=1/);
    await a.getByText("Empresa criada com sucesso!").waitFor();
  });

  await check("dashboard exibe estados vazios, sem números fictícios", async () => {
    await a.getByText("Ainda não há movimentação de documentos").waitFor();
    await a.getByText("Nenhuma obra cadastrada").first().waitFor();
    assert.equal(await a.getByText("Disponível com a implantação do módulo de RNC").count(), 1);
    await shot(a, "02-dashboard-vazio");
  });

  await check("owner convida um editor e recebe o link", async () => {
    await a.getByRole("link", { name: "Usuários" }).click();
    await a.waitForURL(/\/members/);
    await a.getByRole("button", { name: "Convidar usuário" }).click();
    const dialog = a.getByRole("dialog");
    await dialog.getByLabel("E-mail").fill(bruno.email);
    await dialog.getByLabel("Perfil de acesso").selectOption("editor");
    await dialog.getByRole("button", { name: "Gerar convite" }).click();
    inviteLink = await dialog.getByLabel("Link do convite").inputValue();
    assert.match(inviteLink, /\/invite\/[a-f0-9]{64}$/);
    await shot(a, "03-convite");
    await dialog.getByRole("button", { name: "Concluir" }).click();
    await a.getByText("Convites pendentes").waitFor();
  });

  await check("convidado cria conta pelo link e aceita o convite", async () => {
    await b.goto(inviteLink);
    await b.getByText(`Convite para Construtora Horizonte ${RUN}`).waitFor();
    await b.getByRole("link", { name: "Criar conta e aceitar" }).click();
    await signup(b, bruno, { emailLocked: true });
    await b.waitForURL(/\/invite\//);
    await b.getByRole("button", { name: "Aceitar convite" }).click();
    await b.waitForURL(/\/dashboard\?joined=1/);
  });

  await check("link de convite não pode ser reutilizado", async () => {
    await b.goto(inviteLink);
    await b.getByText("Este convite já foi utilizado.").waitFor();
  });

  await check("editor não acessa a auditoria (redirecionado com aviso)", async () => {
    await b.goto(`${BASE}/audit`);
    await b.waitForURL(/\/dashboard\?denied=1/);
    await b.getByText("Acesso negado").waitFor();
    assert.equal(await b.getByRole("link", { name: "Auditoria" }).count(), 0);
  });

  await check("editor vê usuários, mas não pode convidar nem gerenciar", async () => {
    await b.goto(`${BASE}/members`);
    await b.getByText(ana.email).waitFor();
    assert.equal(await b.getByRole("button", { name: "Convidar usuário" }).count(), 0);
    assert.equal(await b.getByRole("combobox", { name: /Perfil de/ }).count(), 0);
  });

  await check("owner altera o perfil do editor para Gestor da Qualidade", async () => {
    await a.reload();
    const select = a.getByRole("combobox", { name: `Perfil de ${bruno.email}` });
    await select.selectOption("quality_manager");
    await a.getByText("Perfil atualizado.").waitFor();
    assert.equal(await a.getByRole("combobox", { name: `Perfil de ${ana.email}` }).count(), 0, "owner não pode editar o próprio perfil");
    await shot(a, "04-usuarios");
  });

  await check("membro recebe notificação da alteração", async () => {
    await b.goto(`${BASE}/dashboard`);
    await b.getByRole("button", { name: /Notificações \(1 não lidas\)/ }).click();
    await b.getByText("Seu perfil de acesso foi alterado").waitFor();
    await b.getByRole("button", { name: "Marcar todas como lidas" }).click();
    await b.getByRole("button", { name: "Notificações", exact: true }).waitFor();
  });

  await check("busca global encontra o usuário da empresa", async () => {
    await a.getByLabel("Busca global").fill("Bruno");
    await a.getByRole("option").filter({ hasText: bruno.email }).waitFor();
  });

  await check("trilha de auditoria registra a alteração de perfil", async () => {
    await a.goto(`${BASE}/audit?entity=memberships`);
    await a.getByText("Perfil: Editor → Gestor da Qualidade").waitFor();
    await shot(a, "05-auditoria");
  });

  await check("matriz de permissões destaca o perfil do usuário", async () => {
    await a.goto(`${BASE}/permissions`);
    await a.getByText("Seu perfil: Proprietário").waitFor();
    await shot(a, "06-permissoes");
  });

  await check("configurações: salva dados e envia logo para o Storage", async () => {
    await a.goto(`${BASE}/settings`);
    await a.getByLabel("Telefone").fill("(11) 3000-1000");
    await a.getByRole("button", { name: "Salvar alterações" }).click();
    await a.getByText("Configurações salvas com sucesso.").waitFor();
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    await a.locator('input[type="file"]').setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png });
    await a.getByText("Logo atualizado.").waitFor();
    await a.reload();
    await a.getByAltText("Logo da empresa").waitFor();
    await shot(a, "07-configuracoes");
  });

  // ----------------------------------------------------------------- Etapa 02
  await check("owner cadastra uma obra com responsável", async () => {
    await a.goto(`${BASE}/projects`);
    await a.getByText("Nenhuma obra cadastrada").waitFor();
    await a.getByRole("button", { name: "Nova obra" }).click();
    const dialog = a.getByRole("dialog");
    await dialog.getByLabel("Código").fill("ob-001");
    await dialog.getByLabel("Nome da obra").fill(`Residencial Jardins ${RUN}`);
    await dialog.getByLabel("Cliente").fill("Incorporadora Alfa");
    await dialog.getByLabel("Situação").selectOption("active");
    await dialog.getByLabel("Responsável").selectOption({ label: bruno.name });
    await dialog.getByLabel("Início").fill("2026-12-01");
    await dialog.getByLabel("Previsão de término").fill("2026-11-01");
    await dialog.getByRole("button", { name: "Cadastrar obra" }).click();
    await dialog.getByText("A previsão de término deve ser posterior ao início.").waitFor();
    await dialog.getByLabel("Previsão de término").fill("2027-12-20");
    await dialog.getByRole("button", { name: "Cadastrar obra" }).click();
    await a.waitForURL(/\/projects\/[0-9a-f-]{36}$/);
    await a.getByRole("heading", { name: `Residencial Jardins ${RUN}` }).waitFor();
    await a.getByText("OB-001", { exact: true }).waitFor();
  });

  await check("documento é cadastrado a partir da obra", async () => {
    await a.getByRole("button", { name: "Novo documento" }).click();
    const dialog = a.getByRole("dialog");
    await dialog.getByLabel("Código").fill("pq-001");
    await dialog.getByLabel("Título").fill("Procedimento de Concretagem");
    await dialog.getByLabel("Tipo").selectOption("procedure");
    await dialog.getByRole("button", { name: "Cadastrar documento" }).click();
    await a.waitForURL(/\/documents\/[0-9a-f-]{36}$/);
    documentUrl = a.url();
    await a.getByText("Nenhuma revisão registrada").waitFor();
  });

  await check("arquivo com conteúdo falso é recusado; PDF real vira Rev. 00", async () => {
    await a.getByRole("button", { name: "Nova revisão" }).click();
    const dialog = a.getByRole("dialog");
    const input = dialog.locator('input[type="file"]');
    await input.setInputFiles({ name: "malicioso.pdf", mimeType: "application/pdf", buffer: Buffer.from("MZ\x90\x00executavel") });
    await dialog.getByRole("button", { name: "Registrar revisão" }).click();
    await dialog.getByText("O conteúdo do arquivo não corresponde à extensão informada.").waitFor();
    await input.setInputFiles({ name: "Procedimento Concretagem.pdf", mimeType: "application/pdf", buffer: PDF });
    await dialog.getByRole("button", { name: "Registrar revisão" }).click();
    await a.getByText("Rev. 00 registrada como rascunho.").waitFor();
    await a.getByText("Procedimento Concretagem.pdf").waitFor();
    await a.getByText(/SHA-256 [a-f0-9]{64}/).waitFor();
  });

  await check("autor envia para análise e não pode aprovar a própria revisão", async () => {
    await a.getByRole("button", { name: "Enviar para análise" }).click();
    await a.getByText(/Revisão enviada para análise/).waitFor();
    await a.getByText("Rev. 00 aguardando aprovação").waitFor();
    assert.equal(await a.getByRole("button", { name: "Aprovar" }).count(), 0);
    await shot(a, "10-documento-em-analise");
  });

  await check("gestor da qualidade é notificado e aprova com parecer", async () => {
    await b.goto(`${BASE}/dashboard`);
    await b.getByRole("button", { name: /Notificações \(1 não lidas\)/ }).click();
    await b.getByText("Revisão aguardando aprovação").waitFor();
    await b.goto(documentUrl);
    await b.getByRole("button", { name: "Reprovar" }).click();
    let dialog = b.getByRole("dialog");
    await dialog.getByRole("button", { name: "Reprovar revisão" }).click();
    await dialog.getByText("Informe ao menos 3 caracteres.").waitFor();
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await b.getByRole("button", { name: "Aprovar" }).click();
    dialog = b.getByRole("dialog");
    await dialog.getByLabel("Parecer (opcional)").fill("Conforme NBR 14931.");
    await dialog.getByRole("button", { name: "Aprovar revisão" }).click();
    await b.getByText("Revisão aprovada e vigente.").waitFor();
    await b.getByText(`Aprovada por ${bruno.name}`, { exact: false }).waitFor();
    await b.getByText("Vigente", { exact: true }).waitFor();
  });

  await check("download do arquivo é entregue e auditado", async () => {
    await a.reload();
    await a.getByText("vigente:").waitFor();
    const [download] = await Promise.all([a.waitForEvent("download"), a.getByRole("button", { name: "Baixar arquivo" }).click()]);
    assert.equal(download.suggestedFilename(), "Procedimento Concretagem.pdf");
    const chunks = [];
    for await (const c of await download.createReadStream()) chunks.push(c);
    assert.ok(Buffer.concat(chunks).equals(PDF), "conteúdo baixado idêntico ao enviado");
    await shot(a, "11-documento-aprovado");
    await a.goto(`${BASE}/audit?entity=document_revisions`);
    await a.getByText("Revisão de documento baixado(a)").first().waitFor();
    await a.getByText("Arquivo: Procedimento Concretagem.pdf (Rev. 00)").first().waitFor();
    await a.getByText("Situação: Em análise → Vigente").first().waitFor();
  });

  await check("busca global navega até o documento", async () => {
    await a.goto(`${BASE}/dashboard`);
    await a.getByLabel("Busca global").fill("Concretagem");
    await a.getByRole("option").filter({ hasText: "PQ-001" }).click();
    await a.waitForURL(documentUrl);
  });

  await check("obra com documentos não pode ser excluída", async () => {
    await a.goto(`${BASE}/projects`);
    await a.getByRole("link", { name: `Residencial Jardins ${RUN}` }).click();
    await a.getByRole("button", { name: "Excluir" }).click();
    await a.getByRole("dialog").getByText("Exclusão bloqueada").waitFor();
    assert.equal(await a.getByRole("button", { name: "Excluir definitivamente" }).count(), 0);
    await shot(a, "12-obra");
    await a.getByRole("dialog").getByRole("button", { name: "Fechar", exact: true }).last().click();
  });

  await check("listas e dashboard refletem os registros reais", async () => {
    await a.goto(`${BASE}/documents?status=approved`);
    await a.getByRole("link", { name: "Procedimento de Concretagem" }).waitFor();
    await shot(a, "13-documentos");
    await a.goto(`${BASE}/documents?status=obsolete`);
    await a.getByText("Nenhum documento encontrado").waitFor();
    await a.goto(`${BASE}/dashboard`);
    await a.getByRole("img", { name: "Quantidade de documentos por status" }).or(a.getByLabel("Quantidade de documentos por status")).first().waitFor();
    assert.equal(await a.getByText("Ainda não há movimentação de documentos").count(), 0);
    await shot(a, "14-dashboard-com-dados");
  });

  await check("recuperação de senha por e-mail (Mailpit) e nova senha", async () => {
    await logout(a);
    await a.goto(`${BASE}/forgot-password`);
    await a.getByLabel("E-mail").fill(ana.email);
    await a.getByRole("button", { name: "Enviar link de redefinição" }).click();
    await a.getByText(/Se houver uma conta com este e-mail/).waitFor();
    const msg = await latestEmailTo(ana.email);
    const link = (msg.Text.match(/https?:\/\/\S+/g) ?? []).find((l) => l.includes("verify"));
    assert.ok(link, "link de redefinição encontrado no e-mail");
    await a.goto(link.replace(/&amp;/g, "&"));
    await a.waitForURL(/\/reset-password/);
    await a.getByLabel("Nova senha", { exact: true }).fill(NEW_PASSWORD);
    await a.getByLabel("Confirmar nova senha").fill(NEW_PASSWORD);
    await a.getByRole("button", { name: "Salvar nova senha" }).click();
    await a.waitForURL(/\/dashboard\?password=updated/);
  });

  await check("login com senha antiga falha e com a nova funciona", async () => {
    await logout(a);
    await login(a, ana.email, PASSWORD);
    await a.getByText("E-mail ou senha inválidos.").waitFor();
    await login(a, ana.email, NEW_PASSWORD);
    await a.waitForURL(/\/dashboard/);
  });

  await check("seleção de organização lista as empresas do usuário", async () => {
    await a.goto(`${BASE}/select-organization`);
    await a.getByText(`Construtora Horizonte ${RUN}`).waitFor();
    await a.getByRole("button", { name: new RegExp(`Construtora Horizonte ${RUN}`) }).click();
    await a.waitForURL(/\/dashboard$/);
  });

  await check("layout responsivo (mobile) com menu lateral recolhível", async () => {
    const m = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1 });
    await m.context().addCookies(await ctxA.cookies());
    await m.goto(`${BASE}/dashboard`);
    await m.getByRole("button", { name: "Abrir menu" }).click();
    await m.getByRole("link", { name: "Configurações" }).waitFor();
    await shot(m, "08-mobile-menu");
    await m.close();
  });

  console.log(`\n✔ ${step} verificações ponta a ponta concluídas.`);
} catch (err) {
  console.log("FALHOU");
  await a.screenshot({ path: `${process.env.SCREENSHOTS_DIR ?? "."}/e2e-failure-a.png`, fullPage: true }).catch(() => {});
  await b.screenshot({ path: `${process.env.SCREENSHOTS_DIR ?? "."}/e2e-failure-b.png`, fullPage: true }).catch(() => {});
  console.error(err);
  process.exitCode = 1;
} finally {
  await browser.close();
}
