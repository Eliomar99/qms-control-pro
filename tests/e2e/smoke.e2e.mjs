/**
 * Teste ponta a ponta (navegador real) dos fluxos das Etapas 01 a 04.
 * Pré-requisitos: `npx supabase start` e a aplicação rodando em BASE_URL.
 *   node tests/e2e/smoke.e2e.mjs
 * Variáveis: BASE_URL (padrão http://localhost:3000), MAILPIT_URL (padrão http://127.0.0.1:54324),
 * SCREENSHOTS_DIR (opcional — salva capturas de tela), REPORTS_DIR (opcional — salva os PDFs gerados).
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

/** PNG 1x1 válido, usado como foto de evidência. */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

async function attachEvidence(page, trigger, name, caption) {
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await dialog.locator('input[type="file"]').setInputFiles({ name, mimeType: "image/png", buffer: PNG });
  await dialog.getByLabel("Legenda (opcional)").fill(caption);
  await dialog.getByRole("button", { name: "Anexar", exact: true }).click();
  await page.getByRole("button", { name: `Ver evidência: ${caption}` }).waitFor();
}

/** Baixa o relatório PDF com a sessão da página e confere que é um PDF real. */
async function fetchReport(page, name) {
  const href = await page.getByRole("link", { name: "Relatório PDF" }).getAttribute("href");
  const res = await page.request.get(BASE + href);
  assert.equal(res.status(), 200, `relatório ${name}: HTTP ${res.status()}`);
  assert.equal(res.headers()["content-type"], "application/pdf");
  const body = await res.body();
  assert.equal(body.subarray(0, 5).toString(), "%PDF-");
  assert.ok(body.length > 2000, "PDF com conteúdo");
  if (process.env.REPORTS_DIR) (await import("node:fs")).writeFileSync(`${process.env.REPORTS_DIR}/${name}.pdf`, body);
  return href;
}

let step = 0;
async function check(name, fn) {
  step += 1;
  process.stdout.write(`${String(step).padStart(2, "0")}. ${name} … `);
  await fn();
  console.log("ok");
}

/** Seleciona a opção cujo texto contém `text` (rótulos podem ter prefixo de código). */
async function selectByText(select, text) {
  const value = await select.locator("option", { hasText: text }).first().getAttribute("value");
  await select.selectOption(value);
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
    await a.getByText("Nenhuma RNC registrada no período").waitFor();
    assert.equal(await a.getByText(/Disponível com a implantação/).count(), 0);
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
    assert.equal(await b.getByRole("link", { name: "Trilha de auditoria" }).count(), 0);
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

  // ---------------- Etapa 03: inspeções, RNC e auditorias internas ----------------
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  let inspectionNcUrl;

  await check("modelos de checklist: importa os sugeridos e personaliza", async () => {
    await a.goto(`${BASE}/checklist-templates`);
    await a.getByText("Nenhum modelo cadastrado").waitFor();
    await a.getByRole("button", { name: "Importar modelos sugeridos" }).first().click();
    await a.getByText(/modelo\(s\) criado\(s\) a partir dos checklists sugeridos/).waitFor();
    await a.getByRole("link", { name: "Concretagem (sugerido)" }).click();
    await a.waitForURL(/\/checklist-templates\/[0-9a-f-]{36}$/);
    await a.getByLabel("Descrição do novo item").fill("Limpeza das fôrmas antes do lançamento");
    await a.getByRole("button", { name: "Adicionar item" }).click();
    await a.getByText("Limpeza das fôrmas antes do lançamento").waitFor();
    const items = a.getByRole("list", { name: "Itens do modelo" }).getByRole("listitem");
    const n = await items.count();
    await a.getByRole("button", { name: `Mover item ${n} para cima` }).click();
    await items.nth(n - 2).getByText("Limpeza das fôrmas antes do lançamento").waitFor();
    await shot(a, "21-modelo-checklist");
  });

  await check("inspeção: programa, aplica o modelo da empresa e executa", async () => {
    await a.goto(`${BASE}/inspections`);
    await a.getByRole("button", { name: "Programar inspeção" }).click();
    const dialog = a.getByRole("dialog");
    await selectByText(dialog.getByLabel("Obra"), `Residencial Jardins ${RUN}`);
    await dialog.getByLabel("Tipo").selectOption("concrete");
    await dialog.getByLabel("Título").fill("Concretagem da laje do 3º pavimento");
    await dialog.getByLabel("Data programada").fill(today);
    await dialog.getByLabel("Inspetor").selectOption({ label: ana.name });
    await dialog.getByRole("button", { name: "Programar", exact: true }).click();
    await a.waitForURL(/\/inspections\/[0-9a-f-]{36}$/);
    await a.getByText(/^INS-\d{4}-\d{4}$/).first().waitFor();
    assert.match(await a.getByLabel("Modelo de checklist").locator("option:checked").innerText(), /^Concretagem \(sugerido\)/);
    await a.getByRole("button", { name: "Aplicar modelo" }).click();
    await a.getByText(/itens adicionados ao checklist/).waitFor();
    await a.getByText("Limpeza das fôrmas antes do lançamento").waitFor();
    await a.getByRole("button", { name: "Iniciar inspeção" }).click();
    await a.getByText("Inspeção iniciada. Registre o resultado de cada item.").waitFor();
    const groups = a.getByRole("radiogroup");
    await groups.first().waitFor();
    const total = await groups.count();
    assert.ok(total >= 3, "checklist sugerido com itens");
    for (let i = 0; i < total - 1; i++) {
      await a.getByRole("radiogroup").nth(i).getByRole("radio", { name: "Conforme", exact: true }).click();
      await a.getByText(`${i + 1} de ${total} itens avaliados`).waitFor();
    }
    await a.getByRole("radiogroup").nth(total - 1).getByRole("radio", { name: "Não conforme" }).click();
    await a.getByLabel(`Observação do item ${total}`).fill("Cura úmida não iniciada após 24 h da concretagem.");
    await a.getByRole("button", { name: "Salvar observação" }).click();
    await a.getByText(`${total} de ${total} itens avaliados`).waitFor();
    await attachEvidence(a, a.getByRole("button", { name: "Anexar evidência" }).last(), "laje-cura.png", "Laje sem cura úmida");
    await shot(a, "15-inspecao-checklist");
  });

  await check("inspeção reprovada gera RNC atribuída ao responsável pela obra", async () => {
    await a.getByRole("button", { name: "Concluir inspeção" }).click();
    const dialog = a.getByRole("dialog");
    await dialog.getByLabel(/Conclusão/).fill("Concretagem conforme, exceto a cura.");
    await dialog.getByRole("button", { name: "Concluir inspeção" }).click();
    await a.getByText("Inspeção concluída e reprovada. 1 RNC gerada automaticamente.").waitFor();
    const link = a.getByRole("link", { name: /^RNC-\d{4}-\d{4} gerada$/ });
    await link.waitFor();
    inspectionNcUrl = BASE + (await link.getAttribute("href"));
    assert.equal(await a.getByRole("button", { name: "Adicionar item" }).count(), 0, "inspeção concluída fica somente leitura");
    await fetchReport(a, "relatorio-inspecao");
  });

  await check("responsável é notificado e trata a RNC (causa e ação corretiva)", async () => {
    await b.goto(`${BASE}/dashboard`);
    await b.getByRole("button", { name: /Notificações \(\d+ não lidas\)/ }).click();
    await b.getByText(/RNC-\d{4}-\d{4}/).first().waitFor();
    await b.keyboard.press("Escape");
    await b.goto(inspectionNcUrl);
    await b.getByText("Cura úmida não iniciada após 24 h da concretagem.", { exact: false }).first().waitFor();
    await b.getByRole("button", { name: "Iniciar análise de causa" }).click();
    await b.getByText("RNC em análise de causa.").waitFor();
    await b.getByRole("button", { name: "Editar tratamento" }).click();
    let dialog = b.getByRole("dialog");
    await dialog.getByLabel("Análise de causa raiz").fill("Equipe de cura não foi escalada no turno da noite.");
    await dialog.getByLabel("Ação corretiva").fill("Incluir a cura úmida no plano de concretagem com responsável por turno.");
    await dialog.getByRole("button", { name: "Salvar" }).click();
    await b.getByText("RNC atualizada.").waitFor();
    await b.getByRole("button", { name: "Definir plano de ação" }).click();
    await b.getByText("RNC em plano de ação.").waitFor();
    // Evidência da inspeção de origem aparece na RNC; o responsável anexa a evidência da ação.
    await b.getByRole("button", { name: "Ver evidência: Laje sem cura úmida" }).waitFor();
    await attachEvidence(b, b.getByRole("button", { name: "Anexar evidência" }), "cura-implantada.png", "Cura úmida implantada");
    await b.getByRole("button", { name: "Enviar para verificação" }).click();
    await b.getByText("RNC enviada para verificação de eficácia.").waitFor();
    // Segregação de funções: o responsável pelo tratamento não verifica a eficácia.
    assert.equal(await b.getByRole("button", { name: /Encerrar: ação eficaz/ }).count(), 0);
  });

  await check("outro gestor verifica a eficácia e encerra a RNC", async () => {
    await a.goto(inspectionNcUrl);
    await a.getByRole("button", { name: /Encerrar: ação eficaz/ }).click();
    const dialog = a.getByRole("dialog");
    await dialog.getByLabel("Evidência da verificação de eficácia").fill("Cura acompanhada por 7 dias na concretagem seguinte, sem desvios.");
    await dialog.getByRole("button", { name: "Encerrar RNC" }).click();
    await a.getByText("RNC encerrada.").waitFor();
    await a.getByText(`Ação considerada eficaz por ${ana.name}`, { exact: false }).waitFor();
    assert.equal(await a.getByRole("button", { name: "Editar tratamento" }).count(), 0, "RNC encerrada fica somente leitura");
    assert.equal(await a.getByRole("button", { name: "Anexar evidência" }).count(), 0, "evidências preservadas após o encerramento");
    await shot(a, "16-rnc-encerrada");
    await a.getByRole("button", { name: "Ver evidência: Cura úmida implantada" }).click();
    const viewer = a.getByRole("dialog");
    await viewer.getByRole("img", { name: "Cura úmida implantada" }).waitFor();
    assert.equal(await viewer.getByRole("button", { name: "Remover" }).count(), 0);
    await viewer.getByRole("link", { name: "Baixar" }).waitFor();
    await shot(a, "20-evidencia");
    await viewer.getByRole("button", { name: "Fechar", exact: true }).last().click();
    const href = await fetchReport(a, "relatorio-rnc");
    // Sem sessão, o relatório não é entregue.
    const { request } = createRequire(import.meta.url)("playwright");
    const anon = await request.newContext();
    assert.equal((await anon.get(BASE + href)).status(), 401);
    await anon.dispose();
  });

  await check("RNC registrada manualmente entra na lista de pendentes", async () => {
    await a.goto(`${BASE}/non-conformities`);
    await a.getByRole("button", { name: "Registrar RNC" }).first().click();
    const dialog = a.getByRole("dialog");
    await dialog.getByLabel("Título").fill("Bloco cerâmico fora de esquadro");
    await dialog.getByLabel("Descrição").fill("Lote recebido com blocos fora da tolerância dimensional.");
    await dialog.getByLabel("Gravidade").selectOption("minor");
    await dialog.getByLabel("Detectada em").fill(today);
    await selectByText(dialog.getByLabel("Obra"), `Residencial Jardins ${RUN}`);
    await dialog.getByLabel("Responsável").selectOption({ label: bruno.name });
    await dialog.getByRole("button", { name: "Registrar RNC" }).click();
    await a.waitForURL(/\/non-conformities\/[0-9a-f-]{36}$/);
    await a.getByText("Bloco cerâmico fora de esquadro").first().waitFor();
    await a.goto(`${BASE}/non-conformities?status=pending`);
    await a.getByRole("link", { name: "Bloco cerâmico fora de esquadro" }).waitFor();
    assert.equal(await a.getByRole("link", { name: /Cura|cura/ }).count(), 0, "RNC encerrada não aparece entre as pendentes");
    await shot(a, "17-rncs");
  });

  await check("auditoria interna: constatação maior gera RNC ao concluir", async () => {
    await a.goto(`${BASE}/internal-audits`);
    await a.getByRole("button", { name: "Planejar auditoria" }).click();
    let dialog = a.getByRole("dialog");
    await dialog.getByLabel("Título").fill("Auditoria interna do SGQ — obra");
    await dialog.getByLabel("Norma de referência").fill("ISO 9001:2015");
    await dialog.getByLabel("Data planejada").fill(today);
    await dialog.getByLabel("Escopo").fill("Controle de documentos e execução de concretagem.");
    await dialog.getByRole("button", { name: /Planejar/ }).click();
    await a.waitForURL(/\/internal-audits\/[0-9a-f-]{36}$/);
    await a.getByRole("button", { name: "Iniciar auditoria" }).click();
    await a.getByText("Auditoria iniciada. Registre as constatações.").waitFor();
    await a.getByRole("button", { name: "Registrar constatação" }).click();
    dialog = a.getByRole("dialog");
    await dialog.getByLabel("Tipo").selectOption("major_nc");
    await dialog.getByLabel("Cláusula").fill("7.5.3");
    await dialog.getByLabel("Descrição").fill("Cópia obsoleta do projeto estrutural em uso no canteiro.");
    await dialog.getByLabel("Evidência objetiva").fill("Prancha E-03 Rev. A no almoxarifado; vigente é Rev. C.");
    await dialog.getByRole("button", { name: "Registrar", exact: true }).click();
    await a.getByText("Constatação registrada.").waitFor();
    await a.getByRole("button", { name: "Concluir auditoria" }).click();
    dialog = a.getByRole("dialog");
    await dialog.getByLabel("Resumo e conclusão da auditoria").fill("SGQ implementado, com uma falha no controle de cópias.");
    await dialog.getByRole("button", { name: "Concluir auditoria" }).click();
    await a.getByText("Auditoria concluída. 1 RNC gerada automaticamente.").waitFor();
    await fetchReport(a, "relatorio-auditoria");
    await shot(a, "18-auditoria");
  });

  await check("dashboard, busca e trilha refletem os módulos de qualidade", async () => {
    await a.goto(`${BASE}/dashboard`);
    await a.getByRole("img", { name: "Evolução mensal de RNCs abertas e encerradas nos últimos 6 meses" }).waitFor();
    assert.equal(await a.getByText("Nenhuma RNC registrada no período").count(), 0);
    await a.getByText("1 programada(s)").or(a.getByText(/aprovadas/)).first().waitFor();
    await shot(a, "19-dashboard-qualidade");
    await a.getByLabel("Busca global").fill("Bloco cerâmico");
    await a.getByRole("option").filter({ hasText: /RNC-\d{4}-\d{4}/ }).click();
    await a.waitForURL(/\/non-conformities\//);
    await a.goto(`${BASE}/audit?entity=evidence_files`);
    await a.getByText("Arquivo: cura-implantada.png — Cura úmida implantada").first().waitFor();
    await a.goto(`${BASE}/audit?entity=non_conformities`);
    await a.getByText("RNC relatório PDF gerado").first().waitFor();
    await a.goto(`${BASE}/settings`);
    await a.getByText("Armazenamento (documentos e evidências)").waitFor();
    await a.goto(`${BASE}/audit?entity=non_conformities`);
    await a.getByText("RNC alterado(a)").first().waitFor();
    await a.getByText("Situação: Verificação de eficácia → Encerrada").first().waitFor();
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
