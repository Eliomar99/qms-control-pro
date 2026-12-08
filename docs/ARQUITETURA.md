# Arquitetura e decisões técnicas — Etapa 01

## 1. Princípio central: o banco é a barreira de segurança

Toda regra de acesso é aplicada no PostgreSQL via **Row Level Security**, privilégios por coluna e funções `SECURITY DEFINER` com autorização explícita. O front-end e as Server Actions também verificam permissões, mas só para dar uma boa experiência (esconder botões, redirecionar com mensagem). Se uma dessas verificações falhar ou for contornada, chamando o PostgREST diretamente com o token do usuário, o banco ainda nega o acesso. Os testes de integração exercitam exatamente esse cenário: chamam a API sem filtro de tenant e provam que nada vaza.

A aplicação **nunca** usa a `service_role`/secret key. O cliente de servidor usa a chave publicável + a sessão do usuário (cookies). Assim, toda consulta feita pelo servidor também passa pelo RLS.

## 2. Camadas

| Camada | Local | Responsabilidade |
|---|---|---|
| Apresentação | `src/app`, `src/features/*/components`, `src/components` | Rotas, layouts, formulários, estados de carregamento, erro e vazio |
| Ações / serviços | `src/features/*/actions.ts` | Server Actions: validam com Zod, verificam autenticação e permissão, chamam repositórios, revalidam cache |
| Acesso a dados | `src/server/repositories/*` | Consultas e RPCs do Supabase; convertem erros do Postgres em `AppError` com mensagem segura |
| Autorização | `src/server/auth/session.ts` + SQL | Contexto da empresa ativa, permissões do usuário, guards de página e de ação |
| Validação | `src/features/*/schemas.ts`, constraints SQL | Mesmo schema no navegador e no servidor; constraints no banco como última defesa |
| Auditoria | triggers + `audit_logs` | Registro automático e imutável |
| Integrações | Supabase Auth, Storage, Mailpit/SMTP | Isoladas nos clientes de `src/lib/supabase` |

## 3. Multi-tenancy

- Todo registro empresarial tem `organization_id NOT NULL`, com índice.
- **Chaves estrangeiras compostas** `(id, organization_id)` impedem que um documento aponte para uma obra de outra empresa, mesmo que alguém conheça o UUID (teste: `23503`).
- `organization_id` **não tem GRANT de UPDATE**: um registro não pode ser "movido" para outra empresa.
- Funções de autorização (`private.is_org_member`, `private.has_permission`, `private.can_write`) ficam no schema `private`, que não é exposto pelo PostgREST. São `SECURITY DEFINER` para evitar recursão de RLS e só consideram vínculos **ativos**: suspender um usuário corta o acesso na próxima requisição.
- **Empresa ativa**: cookie httpOnly `qms_active_org`, sempre revalidado contra `memberships` sob RLS. Um cookie adulterado apenas cai para outra empresa do próprio usuário.
- **Storage**: buckets privados; o primeiro segmento do caminho é o `organization_id` e as políticas verificam permissão nessa empresa. Arquivos de documentos não têm políticas de UPDATE/DELETE.

## 4. Perfis e permissões (RBAC)

| Perfil | Nível | Resumo |
|---|---|---|
| Proprietário (`owner`) | 100 | Tudo, incluindo cobrança e exclusão |
| Administrador (`admin`) | 80 | Tudo, exceto cobrança e exclusão da empresa |
| Gestor da Qualidade | 60 | Obras e documentos, incluindo aprovação; lê auditoria |
| Editor | 40 | Cria e revisa documentos |
| Visualizador | 20 | Somente leitura |

A matriz fica nas tabelas `permissions` e `role_permissions`, que a tela de Permissões lê direto do banco. Regras anti-escalonamento, todas em SQL:

- Ninguém altera o próprio perfil, nem por RPC nem por UPDATE direto (sem GRANT em `memberships`).
- Só se gerencia ou convida quem tem nível **inferior** ao do ator. Só o proprietário atribui perfis de nível igual ou superior.
- Convites nunca concedem `owner`.
- A empresa sempre mantém ao menos um proprietário ativo.

## 5. Convites

- Token de 256 bits gerado no banco. **Só o SHA-256 é armazenado**, e a coluna `token_hash` não tem GRANT de leitura.
- O link é exibido uma única vez para quem convidou. Se o convidado já tem conta, ele também recebe uma notificação no sistema.
- O aceite exige: token válido, não expirado (7 dias) e não revogado, e e-mail da conta **igual** ao convidado e **confirmado**.
- Limite de usuários do plano: membros + convites pendentes válidos.
- O envio automático do convite por e-mail transacional (Resend ou SMTP) está previsto para a etapa de integrações. Hoje o link é copiado e enviado por quem convidou.

## 6. Documentos e histórico

Nesta etapa existem apenas o banco e os testes; as telas vêm na Etapa 02.

- `document_revisions` é **imutável**: um trigger bloqueia alteração de conteúdo e exclusão, inclusive pela service_role. A numeração (Rev. 00, 01…) é atribuída pelo banco.
- Status do documento e da revisão mudam **somente** pelas RPCs `submit_revision_for_review`, `review_document_revision` e `set_document_obsolete`.
- **Segregação de funções**: o autor de uma revisão não pode aprová-la.
- Uma aprovação nova marca a anterior como `superseded`; nada é apagado. Documentos não são excluídos, são tornados obsoletos, com motivo registrado.

## 7. Auditoria

- Triggers genéricos em `organizations`, `memberships`, `invitations`, `subscriptions`, `projects`, `documents` e `document_revisions` registram criação, alteração (apenas os campos que mudaram) e exclusão, com ator, e-mail, IP e user-agent. O servidor Next.js repassa IP e user-agent nos headers `x-qms-client-ip` e `x-qms-user-agent`.
- Eventos semânticos complementares: login, logout, troca de empresa e obsolescência de documento.
- `audit_logs` é append-only: triggers bloqueiam UPDATE, DELETE e TRUNCATE para qualquer papel. Não há FK para `organizations`, então o histórico sobrevive à exclusão da empresa.
- Segredos nunca entram no log (`token_hash` é removido do diff).

## 8. Assinaturas

- Toda empresa nasce com assinatura `trialing` de 14 dias no plano Starter.
- `private.can_write` exige permissão **e** assinatura vigente. Com assinatura cancelada ou trial vencido, os dados continuam legíveis, mas novos registros são bloqueados no banco.
- Limites do plano (usuários, obras) são aplicados por trigger e RPC.
- A tabela `subscriptions` só é escrita pelo backend de cobrança (webhook com service_role, etapa futura). O cliente apenas lê.

## 9. Dashboard

- `get_dashboard_metrics` é `SECURITY INVOKER`: respeita o RLS do usuário e agrega no banco, numa única ida ao servidor.
- **Sem números simulados.** Todos os KPIs vêm de registros reais; os gráficos mostram estados vazios até haver movimentação.
- **Indicador geral de qualidade (Etapa 03)**: média simples dos componentes que têm dados — (a) % de documentos vigentes com revisão aprovada, (b) % de inspeções concluídas aprovadas, (c) % de RNCs encerradas sobre as não canceladas. Componente sem registros fica fora da média (não conta como 0 nem 100); sem nenhum componente, o indicador mostra "—". O cartão exibe a composição usada.
- Meses agrupados no fuso horário da empresa (configurável).
- Paleta dos gráficos validada para contraste ≥ 3:1 e separação para daltonismo (ΔE ≥ 8). Cada gráfico tem visão em tabela.

## 10. Next.js 16

- `middleware` foi renomeado para **`proxy.ts`**. Ele renova a sessão e redireciona rotas protegidas; APIs recebem 401.
- **Cache Components** está ativo. Conteúdo autenticado fica atrás de `<Suspense>`: o esqueleto estático carrega na hora e os dados chegam em streaming. `createClient()` chama `connection()` para que dados de sessão e de tenant **nunca** sejam pré-renderizados ou armazenados em cache.
- Server Actions retornam `ActionResult` tipado. Erros de domínio do banco (códigos `P0001`, `P0002`, `22023`, `42501`) já vêm com mensagem em português. Outros erros são logados no servidor e o usuário vê uma mensagem genérica.

## 11. CNPJ alfanumérico

A validação aceita o CNPJ numérico e o **alfanumérico** (IN RFB nº 2.229/2024, vigente desde julho de 2026). O cálculo é implementado em TypeScript (formulários) e em SQL (`private.is_valid_cnpj`, constraint da tabela), e os testes cobrem os dois.

## 12. Etapa 02 — Obras e Documentos

**Rotas:** `/projects`, `/projects/[id]`, `/documents`, `/documents/[id]` (seção "Operação" do menu, exibida conforme `projects.read`/`documents.read`). A busca global agora navega para obras e documentos.

**Camadas:** `src/server/repositories/{projects,documents}.ts` (acesso sob RLS, sempre filtrado pela empresa ativa), `src/features/{projects,documents}/` (schemas Zod compartilhados, Server Actions, componentes). Migração `20261208000001_document_files_workflow.sql`.

**Envio de arquivo (fluxo em 3 barreiras):**
1. O navegador envia direto ao Storage, em `<org>/<documento>/<uuid>/<nome-seguro>`. A política de INSERT exige `documents.update`, assinatura ativa e documento existente, não obsoleto, da mesma empresa. Lista fechada de tipos MIME no bucket (PDF, Office, imagens, DWG, DXF, ZIP), limite de 50 MB. Sem UPDATE/DELETE: arquivos nunca são sobrescritos.
2. A Server Action baixa o objeto (sob RLS), confere a assinatura binária com a extensão (um executável renomeado para `.pdf` é recusado) e calcula o SHA-256 no servidor.
3. O gatilho `validate_revision_insert` confirma no banco que o objeto existe, foi enviado pelo próprio usuário (`owner_id`), está na pasta do documento e tem MIME coerente com a extensão; tamanho e tipo são lidos do Storage e sobrescrevem o que o cliente informar. Índice único impede reutilizar um arquivo em duas revisões.

Um upload recusado no passo 2 deixa um objeto órfão no Storage (o usuário não tem permissão de exclusão, por desenho). Ele não fica vinculado a nenhuma revisão e pode ser limpo por rotina administrativa futura.

**Fluxo de aprovação:**
- Somente um ciclo aberto (rascunho ou em análise) por documento; numeração Rev. 00, 01… atribuída pelo banco.
- Envio para análise exige arquivo; todos os aprovadores ativos (exceto o autor) recebem notificação com link para o documento.
- Aprovação: `documents.approve`, segregação de funções (autor não aprova), revisão vigente anterior vira "substituída".
- Reprovação exige parecer; o autor é notificado.
- Cancelamento (novo status `canceled`): permitido ao autor ou a um aprovador, com motivo. O registro permanece no histórico.
- Obsolescência: com motivo; o documento passa a ser somente leitura (gatilho `protect_obsolete_document`) e não aceita novos arquivos nem revisões.

**Downloads:** a action chama `log_document_download` (grava `document_revision.downloaded` na auditoria) **antes** de emitir uma URL assinada de 60 segundos, com o nome original do arquivo.

**Obras:** código único por empresa; responsável precisa ser membro ativo; limite de obras do plano aplicado no banco. A exclusão (somente `projects.delete`: proprietário/administrador) é bloqueada se houver documentos vinculados (FK `restrict`), e a interface orienta a concluir ou cancelar a obra.

**Testes:** `tests/integration/documents.test.ts` (25 casos: arquivos, ciclo, cancelamento, notificações, downloads auditados, isolamento no Storage, obsolescência, obras), `tests/unit/documents.test.ts` (tipos de arquivo, nomes seguros, schemas), E2E com o fluxo completo entre dois usuários (passos 19–27).

## 13. Etapa 03 — Não conformidades, inspeções e auditorias internas

**Rotas:** `/non-conformities`, `/inspections`, `/internal-audits` e seus detalhes `/[id]` (seção "Qualidade" do menu). O item "Auditoria" do menu administrativo passou a se chamar "Trilha de auditoria", para não confundir com auditorias internas da qualidade. Busca global, trilha de auditoria (rótulos e status por entidade) e dashboard integrados.

**Banco** (migração `20261208000002_quality_modules.sql`):
- Novas permissões: `ncs.read/create/update/close`, `inspections.read/manage`, `quality_audits.read/manage`. Editor registra e trata RNCs e executa inspeções, mas não encerra RNC nem gerencia auditorias; leitor só consulta.
- Códigos sequenciais por empresa e por ano (`RNC-2026-0001`, `INS-…`, `AUD-…`) atribuídos por gatilho com contador em `private.org_sequences` (sem corrida, sem lacunas por concorrência). O cliente não informa código, status, autor nem datas de fechamento: colunas sem GRANT de escrita.
- Chaves estrangeiras compostas `(id, organization_id)` em todos os vínculos (obra, documento, inspeção, auditoria, responsável), o que impede apontar para registros de outra empresa.
- Mudança de etapa **só por funções** (`transition_non_conformity`, `start/complete/cancel_inspection`, `start/complete/cancel_quality_audit`); gatilhos de guarda recusam alterações diretas de status e tornam registros encerrados/concluídos somente leitura.
- `non_conformity_events`: linha do tempo imutável (gatilho bloqueia UPDATE/DELETE) com cada transição, autor e justificativa.

**Fluxo da RNC:** Aberta → Em análise → Plano de ação (exige causa raiz) → Verificação de eficácia (exige ação corretiva) → Encerrada. A verificação exige `ncs.close`, evidência escrita e **segregação de funções**: o responsável pelo tratamento não verifica a própria ação. "Ação ineficaz" devolve ao plano de ação com justificativa. Cancelamento exige `ncs.close` e motivo; o registro permanece. O responsável é notificado ao ser designado e quando a ação é considerada ineficaz.

**Inspeções:** programada → em execução → concluída/cancelada. O checklist (itens próprios ou modelo sugerido por tipo) só recebe resultados durante a execução; item não conforme exige descrição. A conclusão exige todos os itens avaliados, calcula o resultado (aprovada/reprovada) e **gera uma RNC por item não conforme**, vinculada à inspeção e ao item e atribuída ao responsável pela obra (se for membro ativo). O vínculo item→RNC não pode ser forjado pelo cliente.

**Auditorias internas:** planejada → em andamento → concluída/cancelada. Constatações (NC maior, NC menor, observação, oportunidade de melhoria) só durante a execução. A conclusão exige resumo e gera RNCs para as constatações de NC maior (gravidade maior) e menor (gravidade menor).

**Camadas:** repositórios `src/server/repositories/{non-conformities,inspections,internal-audits}.ts`; features com schemas, actions e componentes; componentes reaproveitáveis extraídos para `src/components/ui/` (`ReasonDialog`, `ListFilters`, `DetailList`) e `TrendChart` no dashboard.

**Testes:** `tests/integration/quality.test.ts` (27 casos: permissões por perfil, isolamento entre empresas, códigos, fluxo e segregação da RNC, linha do tempo imutável, guardas de status, geração de RNC por inspeção e auditoria, notificações, busca e métricas), `tests/unit/quality.test.ts` (schemas), E2E passos 28–34 (inspeção reprovada → RNC → tratamento pelo responsável → encerramento por outro gestor; RNC manual; auditoria com constatação; dashboard, busca e trilha).

## 14. Etapa 04 — Evidências

**Onde:** galeria de evidências na RNC (card "Evidências", que também exibe as evidências do item de inspeção ou da constatação que originou a RNC), em cada item do checklist e em cada constatação de auditoria. Fotos (JPG, PNG, WebP) e PDF, até 15 MB cada, no máximo 20 por registro.

**Fluxo (mesmas 3 barreiras dos documentos):**
1. O navegador envia direto ao bucket privado `evidences`, em `<org>/<tipo>/<registro>/<uuid>/<arquivo>` (`tipo` = `nc`, `inspection-item` ou `audit-finding`). A política de INSERT só aceita se o registro existir na empresa, estiver **aberto** (RNC não encerrada/cancelada; inspeção programada ou em execução; auditoria em andamento) e o usuário tiver a permissão de escrita do módulo. Não há UPDATE/DELETE no Storage.
2. A Server Action confere a assinatura binária com a extensão e calcula o SHA-256.
3. O gatilho `validate_evidence_insert` confere pasta, autoria do upload (`owner_id`), MIME, situação do registro, limite por registro e cota; tamanho e tipo vêm do Storage (colunas sem GRANT de escrita).

**Remoção:** só enquanto o registro está aberto, e remove apenas o vínculo. O arquivo continua no Storage, e a trilha de auditoria guarda a inclusão e a remoção (`evidence_file.created/deleted`, com nome e legenda). Depois do encerramento as evidências ficam congeladas.

**Leitura:** URLs assinadas de 10 minutos emitidas no servidor sob o RLS do usuário; quem lê o módulo vê as evidências.

**Cota de armazenamento:** `plans.max_storage_mb` passou a ser aplicado. A soma dos objetos dos buckets `documents` e `evidences` da empresa é verificada ao registrar uma revisão com arquivo ou uma evidência (`private.enforce_storage_quota`); o uso aparece no card de assinatura (`get_storage_usage`). Uploads recusados contam na cota até a limpeza de órfãos.

**Correção de integridade:** `inspection_items` e `audit_findings` ganharam a chave `(id, organization_id)` usada pelas FKs compostas.

**Testes:** `tests/integration/evidences.test.ts` (13 casos), `tests/unit/evidences.test.ts`; E2E: foto anexada a item de inspeção, exibida na RNC gerada, evidência da ação anexada pelo responsável, congelamento após o encerramento, visualizador, trilha e uso de armazenamento.

## 15. Etapa 04 — Relatórios em PDF

**Onde:** botão "Relatório PDF" nos detalhes da RNC, da inspeção e da auditoria interna. Rota `GET /api/reports/{non-conformities|inspections|internal-audits}/{id}`.

**Como:** o PDF é gerado no servidor com `@react-pdf/renderer` (externalizado automaticamente pelo Next). Os dados e as fotos são lidos com o cliente do usuário, **sob RLS**: quem não pode ler o registro recebe 401/403/404. Cada geração chama `log_report_generated`, que confere permissão e empresa e grava `<entidade>.report_generated` (com o código) na trilha de auditoria. Resposta `Cache-Control: private, no-store`.

**Conteúdo:** cabeçalho com logo e dados da empresa, situação do registro, campos de identificação, tratamento (RNC: causa raiz, ação corretiva, verificação de eficácia e histórico imutável), checklist com resultados coloridos (inspeção), constatações com resumo por tipo (auditoria), registro fotográfico, conclusão, campos de assinatura e rodapé com autor, data e paginação.

**Decisões:** fontes padrão do PDF (Helvetica), sem arquivos de fonte; `pdfText` troca símbolos sem glifo (→, ≥, emojis) por equivalentes. Somente PNG e JPEG são incorporados, depois de conferida a assinatura binária (WebP e PDF aparecem pelo nome); no máximo 60 fotos por relatório. Hifenização automática desligada. Exemplos gerados pelo E2E em `docs/relatorios-exemplo/`.

**Testes:** `tests/integration/reports.test.ts` (registro, isolamento, tipo inválido, visitante), `tests/unit/reports.test.ts` (`pdfText`); E2E baixa os 3 PDFs com a sessão do usuário, confere `%PDF-` e tipo, e confirma 401 sem sessão.

## 16. Etapa 04 — Modelos de checklist por empresa

**Onde:** menu Qualidade → "Modelos de checklist" (`/checklist-templates`), e o seletor "Aplicar modelo" no checklist de inspeções programadas ou em execução. Modelos do mesmo tipo da inspeção aparecem primeiro; modelos inativos ou sem itens não são oferecidos.

**Regras:**
- Nova permissão `checklists.manage` (proprietário, administrador, gestor da qualidade). Quem lê inspeções lê os modelos; editor aplica, mas não altera modelos.
- Nome único por empresa, sem diferenciar maiúsculas e espaços; até 100 itens por modelo; ordem ajustável.
- `apply_checklist_template` (SECURITY INVOKER) **copia** os itens ao fim do checklist, passando pelo RLS e pelas guardas de `inspection_items`. Alterar ou excluir o modelo depois não muda inspeções já montadas.
- "Importar modelos sugeridos" cria modelos editáveis a partir dos checklists sugeridos por tipo (só os que ainda não existem).
- Criação, alteração e exclusão de modelos ficam na trilha de auditoria.

**Testes:** `tests/integration/checklist-templates.test.ts` (7 casos); E2E: importa sugeridos, adiciona e reordena item, aplica o modelo na inspeção.

## 17. Pendências conhecidas e próximos passos

- Programação recorrente de inspeções e plano anual de auditorias.
- Assinatura eletrônica nos relatórios e compressão de fotos no envio.
- Pré-visualização de PDF no navegador e comparação entre revisões.
- Limpeza de objetos órfãos no Storage (uploads recusados).
- E-mail transacional para convites; SMTP de produção.
- Gateway de pagamento e webhooks de assinatura.
- MFA (TOTP) e perfis personalizados.
- Os preços dos planos são configuração inicial e dependem de validação comercial.
