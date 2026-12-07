-- =============================================================================
-- QMS CONTROL PRO — 0002 · Multi-tenancy
-- profiles, organizations, memberships, permissões e funções de autorização.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- profiles (1:1 com auth.users)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id                   uuid primary key references auth.users (id) on delete cascade,
  email                text not null,
  full_name            text not null default '' check (char_length(full_name) <= 120),
  job_title            text check (char_length(job_title) <= 120),
  phone                text check (char_length(phone) <= 30),
  avatar_url           text check (char_length(avatar_url) <= 500),
  last_organization_id uuid,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (lower(email));

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- Cria o profile automaticamente quando um usuário se cadastra.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    lower(new.email),
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Mantém o e-mail do profile sincronizado com o Auth.
create or replace function private.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = lower(new.email) where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.handle_user_email_change();

-- -----------------------------------------------------------------------------
-- organizations (tenant)
-- -----------------------------------------------------------------------------
create table public.organizations (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(btrim(name)) between 2 and 120),
  legal_name   text check (char_length(legal_name) <= 200),
  slug         text not null unique
               check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 64),
  tax_id       text check (tax_id is null or (tax_id = upper(tax_id) and private.is_valid_cnpj(tax_id))),
  segment      public.organization_segment not null default 'other',
  email        text check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  phone        text check (char_length(phone) <= 30),
  website      text check (char_length(website) <= 200),
  address_line text check (char_length(address_line) <= 200),
  city         text check (char_length(city) <= 100),
  state        text check (state ~ '^[A-Z]{2}$'),
  postal_code  text check (postal_code ~ '^[0-9]{8}$'),
  country      text not null default 'BR' check (country ~ '^[A-Z]{2}$'),
  timezone     text not null default 'America/Sao_Paulo' check (char_length(timezone) <= 64),
  logo_path    text check (char_length(logo_path) <= 300),
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index organizations_tax_id_key on public.organizations (tax_id) where tax_id is not null;
create index organizations_created_by_idx on public.organizations (created_by);

create trigger organizations_set_updated_at
  before update on public.organizations
  for each row execute function private.set_updated_at();

alter table public.profiles
  add constraint profiles_last_organization_fk
  foreign key (last_organization_id) references public.organizations (id) on delete set null;

-- -----------------------------------------------------------------------------
-- memberships (usuário ↔ empresa)
-- -----------------------------------------------------------------------------
create table public.memberships (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  role            public.org_role not null default 'viewer',
  status          public.membership_status not null default 'active',
  invited_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index memberships_user_id_idx on public.memberships (user_id);
create index memberships_org_role_idx on public.memberships (organization_id, role);

create trigger memberships_set_updated_at
  before update on public.memberships
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Catálogo de permissões (somente leitura para clientes)
-- -----------------------------------------------------------------------------
create table public.permissions (
  key         text primary key check (key ~ '^[a-z_]+\.[a-z_]+$'),
  module      text not null,
  description text not null
);

create table public.role_permissions (
  role       public.org_role not null,
  permission text not null references public.permissions (key) on delete cascade,
  primary key (role, permission)
);

insert into public.permissions (key, module, description) values
  ('org.read',          'organization', 'Visualizar dados da empresa'),
  ('org.update',        'organization', 'Editar configurações da empresa'),
  ('org.delete',        'organization', 'Excluir a empresa'),
  ('members.read',      'members',      'Visualizar usuários da empresa'),
  ('members.invite',    'members',      'Convidar novos usuários'),
  ('members.manage',    'members',      'Alterar perfil, suspender e remover usuários'),
  ('projects.read',     'projects',     'Visualizar obras'),
  ('projects.create',   'projects',     'Cadastrar obras'),
  ('projects.update',   'projects',     'Editar obras'),
  ('projects.delete',   'projects',     'Excluir obras'),
  ('documents.read',    'documents',    'Visualizar documentos'),
  ('documents.create',  'documents',    'Cadastrar documentos'),
  ('documents.update',  'documents',    'Editar documentos e criar revisões'),
  ('documents.approve', 'documents',    'Aprovar, reprovar e tornar documentos obsoletos'),
  ('audit.read',        'audit',        'Consultar trilha de auditoria'),
  ('billing.read',      'billing',      'Visualizar plano e assinatura'),
  ('billing.manage',    'billing',      'Gerenciar plano e assinatura');

-- owner: tudo
insert into public.role_permissions (role, permission)
select 'owner', key from public.permissions;

-- admin: tudo, exceto excluir empresa e gerenciar cobrança
insert into public.role_permissions (role, permission)
select 'admin', key from public.permissions where key not in ('org.delete', 'billing.manage');

insert into public.role_permissions (role, permission) values
  ('quality_manager', 'org.read'),
  ('quality_manager', 'members.read'),
  ('quality_manager', 'projects.read'),
  ('quality_manager', 'projects.create'),
  ('quality_manager', 'projects.update'),
  ('quality_manager', 'documents.read'),
  ('quality_manager', 'documents.create'),
  ('quality_manager', 'documents.update'),
  ('quality_manager', 'documents.approve'),
  ('quality_manager', 'audit.read'),
  ('editor', 'org.read'),
  ('editor', 'members.read'),
  ('editor', 'projects.read'),
  ('editor', 'documents.read'),
  ('editor', 'documents.create'),
  ('editor', 'documents.update'),
  ('viewer', 'org.read'),
  ('viewer', 'members.read'),
  ('viewer', 'projects.read'),
  ('viewer', 'documents.read');

-- -----------------------------------------------------------------------------
-- Funções de autorização (SECURITY DEFINER: evitam recursão de RLS)
-- Todas consideram apenas vínculos ATIVOS do usuário autenticado.
-- -----------------------------------------------------------------------------
create or replace function private.is_org_member(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.organization_id = p_org
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  );
$$;

create or replace function private.current_org_role(p_org uuid)
returns public.org_role
language sql
stable
security definer
set search_path = ''
as $$
  select m.role from public.memberships m
  where m.organization_id = p_org
    and m.user_id = (select auth.uid())
    and m.status = 'active';
$$;

create or replace function private.has_permission(p_org uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    join public.role_permissions rp on rp.role = m.role
    where m.organization_id = p_org
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and rp.permission = p_permission
  );
$$;

-- Dois usuários compartilham ao menos uma empresa (para visibilidade de perfis).
create or replace function private.shares_org_with(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships mine
    join public.memberships theirs on theirs.organization_id = mine.organization_id
    where mine.user_id = (select auth.uid())
      and mine.status = 'active'
      and theirs.user_id = p_other
  );
$$;

grant execute on function private.is_org_member(uuid) to authenticated, service_role;
grant execute on function private.current_org_role(uuid) to authenticated, service_role;
grant execute on function private.has_permission(uuid, text) to authenticated, service_role;
grant execute on function private.shares_org_with(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;

-- Privilégios de tabela: começa negando tudo e libera somente o necessário.
revoke all on public.profiles, public.organizations, public.memberships,
              public.permissions, public.role_permissions from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, job_title, phone, avatar_url, last_organization_id) on public.profiles to authenticated;

grant select on public.organizations to authenticated;
-- id, slug, created_by e datas nunca são alterados por clientes.
grant update (name, legal_name, tax_id, segment, email, phone, website, address_line,
              city, state, postal_code, country, timezone, logo_path)
  on public.organizations to authenticated;

grant select on public.memberships to authenticated;  -- escrita somente via RPC
grant select on public.permissions, public.role_permissions to authenticated;

-- profiles
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or private.shares_org_with(id));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (
    id = (select auth.uid())
    and (last_organization_id is null or private.is_org_member(last_organization_id))
  );

-- organizations
create policy organizations_select_member on public.organizations
  for select to authenticated
  using (private.is_org_member(id));

create policy organizations_update_admin on public.organizations
  for update to authenticated
  using (private.has_permission(id, 'org.update'))
  with check (private.has_permission(id, 'org.update'));

-- memberships: membros veem os vínculos da própria empresa; o usuário sempre vê os seus.
create policy memberships_select on public.memberships
  for select to authenticated
  using (user_id = (select auth.uid()) or private.is_org_member(organization_id));

-- catálogo
create policy permissions_select on public.permissions
  for select to authenticated using (true);
create policy role_permissions_select on public.role_permissions
  for select to authenticated using (true);
