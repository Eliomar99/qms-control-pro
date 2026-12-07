-- =============================================================================
-- QMS CONTROL PRO — 0004 · Obras, documentos e revisões
-- Chaves estrangeiras compostas (id, organization_id) garantem que um registro
-- filho NUNCA aponte para um registro de outra empresa.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- projects (obras / empreendimentos)
-- -----------------------------------------------------------------------------
create table public.projects (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  code            text not null check (char_length(btrim(code)) between 1 and 40),
  name            text not null check (char_length(btrim(name)) between 2 and 160),
  description     text check (char_length(description) <= 4000),
  client_name     text check (char_length(client_name) <= 160),
  location        text check (char_length(location) <= 200),
  city            text check (char_length(city) <= 100),
  state           text check (state ~ '^[A-Z]{2}$'),
  status          public.project_status not null default 'planning',
  start_date      date,
  end_date        date,
  manager_id      uuid references public.profiles (id) on delete set null,
  created_by      uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, code),
  unique (id, organization_id),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create index projects_org_status_idx on public.projects (organization_id, status);
create index projects_manager_idx on public.projects (manager_id);
create index projects_org_created_idx on public.projects (organization_id, created_at desc);

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function private.set_updated_at();

-- O responsável pela obra precisa ser membro ativo da mesma empresa.
create or replace function private.ensure_project_manager_is_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.manager_id is not null and not exists (
    select 1 from public.memberships m
    where m.organization_id = new.organization_id and m.user_id = new.manager_id and m.status = 'active'
  ) then
    raise exception 'O responsável precisa ser membro ativo da empresa.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger projects_manager_is_member
  before insert or update of manager_id on public.projects
  for each row execute function private.ensure_project_manager_is_member();

-- Limite de obras do plano.
create or replace function private.enforce_project_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max integer;
  v_count integer;
begin
  select p.max_projects into v_max
  from public.subscriptions s join public.plans p on p.id = s.plan_id
  where s.organization_id = new.organization_id;

  if v_max is not null then
    select count(*) into v_count from public.projects where organization_id = new.organization_id;
    if v_count >= v_max then
      raise exception 'Limite de obras do plano atingido (%).', v_max using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

create trigger projects_enforce_limit
  before insert on public.projects
  for each row execute function private.enforce_project_limit();

-- -----------------------------------------------------------------------------
-- documents
-- -----------------------------------------------------------------------------
create table public.documents (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations (id) on delete cascade,
  project_id          uuid,
  code                text not null check (char_length(btrim(code)) between 1 and 60),
  title               text not null check (char_length(btrim(title)) between 2 and 200),
  description         text check (char_length(description) <= 4000),
  document_type       text not null default 'other' check (document_type in (
                        'procedure', 'work_instruction', 'form', 'record', 'manual', 'policy',
                        'plan', 'specification', 'drawing', 'report', 'other')),
  status              public.document_status not null default 'draft',
  current_revision_id uuid,
  created_by          uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (organization_id, code),
  unique (id, organization_id),
  foreign key (project_id, organization_id) references public.projects (id, organization_id) on delete restrict
);
create index documents_org_status_idx on public.documents (organization_id, status);
create index documents_project_idx on public.documents (project_id);
create index documents_org_created_idx on public.documents (organization_id, created_at desc);

create trigger documents_set_updated_at
  before update on public.documents
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- document_revisions (histórico imutável)
-- -----------------------------------------------------------------------------
create table public.document_revisions (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  document_id     uuid not null,
  revision_number integer not null default 0 check (revision_number >= 0), -- atribuído por trigger
  change_summary  text not null check (char_length(btrim(change_summary)) between 3 and 2000),
  storage_path    text check (char_length(storage_path) <= 500),
  file_name       text check (char_length(file_name) <= 255),
  mime_type       text check (char_length(mime_type) <= 120),
  file_size_bytes bigint check (file_size_bytes >= 0),
  checksum_sha256 text check (checksum_sha256 ~ '^[a-f0-9]{64}$'),
  status          public.revision_status not null default 'draft',
  created_by      uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now(),
  submitted_at    timestamptz,
  reviewed_by     uuid references public.profiles (id) on delete set null,
  reviewed_at     timestamptz,
  review_notes    text check (char_length(review_notes) <= 2000),
  unique (document_id, revision_number),
  unique (id, document_id),
  foreign key (document_id, organization_id) references public.documents (id, organization_id) on delete restrict,
  -- arquivos sempre dentro da pasta da própria empresa no Storage
  check (storage_path is null or storage_path like organization_id::text || '/%')
);
create index document_revisions_org_idx on public.document_revisions (organization_id, created_at desc);
create index document_revisions_reviewed_idx on public.document_revisions (organization_id, reviewed_at) where reviewed_at is not null;

alter table public.documents
  add constraint documents_current_revision_fk
  foreign key (current_revision_id, id) references public.document_revisions (id, document_id)
  deferrable initially deferred;

-- Numeração sequencial automática (Rev. 00, 01, ...); o cliente não escolhe o número.
create or replace function private.assign_revision_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.documents d where d.id = new.document_id for update;
  select coalesce(max(r.revision_number) + 1, 0) into new.revision_number
  from public.document_revisions r where r.document_id = new.document_id;
  new.status := 'draft';
  new.created_by := coalesce(auth.uid(), new.created_by);
  new.submitted_at := null;
  new.reviewed_by := null;
  new.reviewed_at := null;
  new.review_notes := null;
  return new;
end;
$$;

create trigger document_revisions_assign_number
  before insert on public.document_revisions
  for each row execute function private.assign_revision_number();

-- Preservação de histórico: conteúdo da revisão é imutável e nada é apagado.
create or replace function private.protect_revision_history()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if coalesce(current_setting('qms.allow_history_purge', true), '') <> 'on' then
      raise exception 'Revisões de documentos não podem ser excluídas (histórico preservado).' using errcode = '42501';
    end if;
    return old;
  end if;

  if new.organization_id is distinct from old.organization_id
     or new.document_id is distinct from old.document_id
     or new.revision_number is distinct from old.revision_number
     or new.change_summary is distinct from old.change_summary
     or new.storage_path is distinct from old.storage_path
     or new.file_name is distinct from old.file_name
     or new.mime_type is distinct from old.mime_type
     or new.file_size_bytes is distinct from old.file_size_bytes
     or new.checksum_sha256 is distinct from old.checksum_sha256
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'O conteúdo de uma revisão é imutável. Crie uma nova revisão.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger document_revisions_protect_history
  before update or delete on public.document_revisions
  for each row execute function private.protect_revision_history();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.projects enable row level security;
alter table public.documents enable row level security;
alter table public.document_revisions enable row level security;

revoke all on public.projects, public.documents, public.document_revisions from anon, authenticated;

grant select, delete on public.projects to authenticated;
grant insert (organization_id, code, name, description, client_name, location, city, state,
              status, start_date, end_date, manager_id)
  on public.projects to authenticated;
-- organization_id não pode ser alterado após a criação
grant update (code, name, description, client_name, location, city, state, status,
              start_date, end_date, manager_id)
  on public.projects to authenticated;

grant select on public.documents to authenticated;
grant insert (organization_id, project_id, code, title, description, document_type)
  on public.documents to authenticated;
-- status e current_revision_id mudam apenas pelas RPCs do fluxo de aprovação
grant update (project_id, code, title, description, document_type)
  on public.documents to authenticated;

grant select on public.document_revisions to authenticated;
grant insert (organization_id, document_id, change_summary, storage_path, file_name,
              mime_type, file_size_bytes, checksum_sha256)
  on public.document_revisions to authenticated;

-- projects
create policy projects_select on public.projects
  for select to authenticated
  using (private.has_permission(organization_id, 'projects.read'));
create policy projects_insert on public.projects
  for insert to authenticated
  with check (private.can_write(organization_id, 'projects.create'));
create policy projects_update on public.projects
  for update to authenticated
  using (private.can_write(organization_id, 'projects.update'))
  with check (private.can_write(organization_id, 'projects.update'));
create policy projects_delete on public.projects
  for delete to authenticated
  using (private.can_write(organization_id, 'projects.delete'));

-- documents (sem DELETE: documentos são tornados obsoletos, nunca apagados)
create policy documents_select on public.documents
  for select to authenticated
  using (private.has_permission(organization_id, 'documents.read'));
create policy documents_insert on public.documents
  for insert to authenticated
  with check (private.can_write(organization_id, 'documents.create'));
create policy documents_update on public.documents
  for update to authenticated
  using (private.can_write(organization_id, 'documents.update'))
  with check (private.can_write(organization_id, 'documents.update'));

-- document_revisions (somente leitura e inclusão)
create policy document_revisions_select on public.document_revisions
  for select to authenticated
  using (private.has_permission(organization_id, 'documents.read'));
create policy document_revisions_insert on public.document_revisions
  for insert to authenticated
  with check (private.can_write(organization_id, 'documents.update'));
