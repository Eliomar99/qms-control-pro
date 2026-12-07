# QMS CONTROL PRO

Plataforma SaaS multiempresa de gestão da qualidade para construtoras, indústrias, engenharia e energia.

**Status: Etapa 01 — Fundação.** Autenticação, empresas (tenants), usuários, permissões, dashboard executivo, configurações e trilha de auditoria. Os módulos operacionais (Obras, Documentos, RNC, Inspeções, Auditorias) chegam nas próximas etapas. O banco já tem as tabelas de obras, documentos e revisões, com RLS e testes.

| Camada | Tecnologia |
|---|---|
| Front-end | Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4, Lucide, Recharts |
| Formulários | React Hook Form + Zod (os mesmos schemas validam no navegador e no servidor) |
| Back-end | Supabase: PostgreSQL 17, Auth, Storage, Row Level Security |
| Testes | Vitest (unitários e integração contra a API real), Playwright (ponta a ponta) |
| Deploy | Vercel (aplicação) + Supabase Cloud (banco) |

---

## Executar localmente

Pré-requisitos: **Node 20.9+** e **Docker** em execução.

```bash
npm install
```

```bash
npx supabase start
```

O comando sobe Postgres, Auth, Storage e Mailpit, e aplica as migrations de `supabase/migrations`. No final ele imprime as chaves locais. Copie o arquivo de exemplo:

```bash
cp .env.example .env.local
```

Preencha `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` com a `PUBLISHABLE_KEY` exibida (`npx supabase status` mostra de novo). Depois:

```bash
npm run dev
```

Acesse http://localhost:3000, crie uma conta e cadastre sua empresa.

- **E-mails locais** (recuperação de senha, confirmações): Mailpit em http://127.0.0.1:54324
- **Recriar o banco do zero**: `npm run db:reset`
- **Regenerar os tipos TypeScript após mudar o schema**: `npm run db:types`

> Se o Docker Hub limitar downloads, use `SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io npx supabase start` ou tente novamente após alguns minutos.

## Testes

| Comando | O que valida | Requer |
|---|---|---|
| `npm run test:unit` | CNPJ (numérico e alfanumérico), schemas Zod | nada |
| `npm run test:integration` | Isolamento entre empresas, RBAC, convites, histórico de documentos, auditoria imutável, bloqueio por assinatura, Storage | Supabase local + `.env.test.local` |
| `npm run test:e2e` | 22 verificações no navegador: cadastro, onboarding, convite, permissões, notificações, busca, auditoria, logo, recuperação de senha, mobile | Supabase local + app rodando (`npm run build && npm start`) |
| `npm run typecheck` / `npm run lint` | Tipos e regras do React Compiler | nada |

Para os testes de integração, crie `.env.test.local` (modelo em `.env.example`) com a `SECRET_KEY` local. Ela é usada **apenas** para criar usuários de teste. A aplicação nunca lê essa chave.

Resultado da última execução: **67 testes unitários/integração (57 de isolamento e permissões contra a API real) + 22 verificações E2E, todos aprovados.**

## Estrutura de pastas

```
supabase/
  config.toml                    # stack local
  migrations/                    # migrations versionadas (fonte de verdade da segurança)
    ..._foundation.sql           # schemas, enums, utilitários, validação de CNPJ
    ..._tenancy.sql              # profiles, organizations, memberships, permissões, RLS
    ..._billing_invitations.sql  # plans, subscriptions, invitations
    ..._projects_documents.sql   # projects, documents, document_revisions (histórico imutável)
    ..._audit_notifications.sql  # audit_logs (append-only), triggers de auditoria, notifications
    ..._rpc.sql                  # operações de negócio (convites, papéis, aprovação, dashboard, busca)
    ..._storage.sql              # buckets privados e políticas por tenant
src/
  proxy.ts                       # renovação de sessão + proteção de rotas (antigo middleware)
  app/                           # camada de apresentação (rotas)
    (auth)/                      # login, cadastro, recuperação de senha
    (app)/                       # área autenticada: dashboard, members, permissions, audit, settings, account
    onboarding/ select-organization/ invite/[token]/ reset-password/
    auth/callback/               # retorno dos links de e-mail (PKCE / token_hash)
    api/search/                  # busca global
  features/<módulo>/             # por módulo: schemas.ts (Zod), actions.ts (Server Actions), components/
  server/
    auth/                        # sessão, contexto da empresa ativa, autorização
    repositories/                # acesso a dados (Supabase), um arquivo por agregado
  components/ui|layout/          # design system e shell (sidebar, topbar, busca, notificações)
  lib/                           # env, clientes Supabase, erros, formatação, papéis, validações
  types/database.ts              # tipos gerados do banco
tests/
  unit/ integration/ e2e/ helpers/
docs/
  ARQUITETURA.md                 # decisões técnicas e modelo de segurança
  screenshots/                   # capturas geradas pelo teste E2E
```

## Deploy (Vercel + Supabase Cloud)

1. Crie um projeto no Supabase e aplique as migrations: `npx supabase link --project-ref <ref>` e depois `npx supabase db push`.
2. No Supabase, em **Authentication → URL Configuration**:
   - Site URL: `https://seu-dominio`
   - Redirect URLs: `https://seu-dominio/**`
3. Ative **Confirm email** e configure um **SMTP próprio**. O SMTP padrão do Supabase tem limite baixo e não serve para produção.
4. Na Vercel, configure apenas `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e `NEXT_PUBLIC_SITE_URL`. **Não** configure a secret/service_role key.
5. Revise preços e limites dos planos na migration `..._billing_invitations.sql`. Os valores são configuração inicial e precisam ser validados pelo time comercial.

Veja as decisões técnicas e o modelo de segurança em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md).
