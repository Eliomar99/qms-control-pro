-- =============================================================================
-- QMS CONTROL PRO — 0003 · Planos, assinaturas e convites
-- =============================================================================

-- -----------------------------------------------------------------------------
-- plans (catálogo comercial global)
-- -----------------------------------------------------------------------------
create table public.plans (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique check (code ~ '^[a-z0-9_]+$'),
  name             text not null check (char_length(name) between 2 and 60),
  description      text check (char_length(description) <= 500),
  price_cents      integer not null check (price_cents >= 0),
  currency         char(3) not null default 'BRL',
  billing_interval text not null default 'month' check (billing_interval in ('month', 'year')),
  max_users        integer check (max_users > 0),         -- null = ilimitado
  max_projects     integer check (max_projects > 0),      -- null = ilimitado
  max_storage_mb   integer check (max_storage_mb > 0),    -- null = ilimitado
  trial_days       integer not null default 14 check (trial_days >= 0),
  features         jsonb not null default '[]'::jsonb check (jsonb_typeof(features) = 'array'),
  is_active        boolean not null default true,
  sort_order       integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create trigger plans_set_updated_at
  before update on public.plans
  for each row execute function private.set_updated_at();

-- Catálogo inicial. Valores comerciais são configuração e devem ser revisados
-- pelo time comercial antes do lançamento (ver docs/DECISOES-TECNICAS.md).
insert into public.plans (code, name, description, price_cents, max_users, max_projects, max_storage_mb, sort_order, features) values
  ('starter',      'Starter',      'Para equipes de qualidade iniciando a digitalização.', 29900,  5,    5,    5120,   1,
     '["Gestão de usuários e permissões", "Dashboard executivo", "Trilha de auditoria"]'),
  ('professional', 'Professional', 'Para empresas com múltiplas obras e equipes.',          79900,  25,   50,   51200,  2,
     '["Tudo do Starter", "Fluxo de aprovação de documentos", "Relatórios avançados"]'),
  ('enterprise',   'Enterprise',   'Para grandes operações com requisitos corporativos.',   249900, null, null, 512000, 3,
     '["Tudo do Professional", "Usuários e obras ilimitados", "Suporte prioritário"]');

-- -----------------------------------------------------------------------------
-- subscriptions (uma assinatura vigente por empresa)
-- -----------------------------------------------------------------------------
create table public.subscriptions (
  id                       uuid primary key default gen_random_uuid(),
  organization_id          uuid not null unique references public.organizations (id) on delete cascade,
  plan_id                  uuid not null references public.plans (id),
  status                   public.subscription_status not null default 'trialing',
  trial_ends_at            timestamptz,
  current_period_start     timestamptz,
  current_period_end       timestamptz,
  cancel_at_period_end     boolean not null default false,
  provider                 text check (char_length(provider) <= 40),
  provider_customer_id     text check (char_length(provider_customer_id) <= 200),
  provider_subscription_id text unique check (char_length(provider_subscription_id) <= 200),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  check (status <> 'trialing' or trial_ends_at is not null)
);
create index subscriptions_plan_id_idx on public.subscriptions (plan_id);

create trigger subscriptions_set_updated_at
  before update on public.subscriptions
  for each row execute function private.set_updated_at();

-- A empresa pode gravar dados operacionais? (assinatura vigente)
create or replace function private.org_is_writable(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.subscriptions s
    where s.organization_id = p_org
      and (
        s.status in ('active', 'past_due')
        or (s.status = 'trialing' and s.trial_ends_at > now())
      )
  );
$$;

-- Permissão + assinatura vigente: usada em toda operação de escrita operacional.
create or replace function private.can_write(p_org uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_permission(p_org, p_permission) and private.org_is_writable(p_org);
$$;

grant execute on function private.org_is_writable(uuid) to authenticated, service_role;
grant execute on function private.can_write(uuid, text) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- invitations
-- O token em texto puro nunca é armazenado: apenas seu SHA-256.
-- -----------------------------------------------------------------------------
create table public.invitations (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email           text not null
                  check (email = lower(email) and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  role            public.org_role not null check (role <> 'owner'),
  token_hash      text not null unique,
  invited_by      uuid references public.profiles (id) on delete set null,
  expires_at      timestamptz not null default now() + interval '7 days',
  accepted_at     timestamptz,
  accepted_by     uuid references public.profiles (id) on delete set null,
  revoked_at      timestamptz,
  created_at      timestamptz not null default now()
);
create unique index invitations_pending_unique
  on public.invitations (organization_id, email)
  where accepted_at is null and revoked_at is null;
create index invitations_org_idx on public.invitations (organization_id, created_at desc);

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.invitations enable row level security;

revoke all on public.plans, public.subscriptions, public.invitations from anon, authenticated;
grant select on public.plans to authenticated;
grant select on public.subscriptions to authenticated;   -- escrita: somente backend de cobrança (service_role)
-- token_hash nunca é legível pelo cliente
grant select (id, organization_id, email, role, invited_by, expires_at, accepted_at, accepted_by, revoked_at, created_at)
  on public.invitations to authenticated;

create policy plans_select on public.plans
  for select to authenticated using (is_active);

create policy subscriptions_select on public.subscriptions
  for select to authenticated
  using (private.has_permission(organization_id, 'billing.read'));

create policy invitations_select on public.invitations
  for select to authenticated
  using (private.has_permission(organization_id, 'members.invite'));
