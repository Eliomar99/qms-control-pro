-- =============================================================================
-- QMS CONTROL PRO — 0009 · RNC, inspeções e auditorias internas (Etapa 03)
--
-- * Códigos sequenciais por empresa e ano (RNC-2026-0001, INS-2026-0001, AUD-2026-0001).
-- * RNC com fluxo controlado no banco: aberta → análise → plano de ação →
--   verificação de eficácia → encerrada (ou volta ao plano, se ineficaz).
--   Quem verifica a eficácia não pode ser o responsável pela ação.
--   Linha do tempo imutável (non_conformity_events).
-- * Inspeções com checklist; ao concluir, cada item não conforme gera uma RNC.
-- * Auditorias internas com constatações; ao concluir, cada não conformidade
--   gera uma RNC.
-- * Registros concluídos/encerrados/cancelados ficam somente leitura.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type public.nc_origin as enum ('inspection', 'audit', 'internal', 'customer_complaint', 'supplier', 'other');
create type public.nc_severity as enum ('minor', 'major', 'critical');
create type public.nc_status as enum ('open', 'analysis', 'action_plan', 'verification', 'closed', 'canceled');
create type public.inspection_status as enum ('scheduled', 'in_progress', 'completed', 'canceled');
create type public.inspection_result as enum ('approved', 'rejected');
create type public.inspection_item_result as enum ('pending', 'conforming', 'nonconforming', 'not_applicable');
create type public.quality_audit_status as enum ('planned', 'in_progress', 'completed', 'canceled');
create type public.quality_audit_type as enum ('internal', 'supplier', 'certification', 'client');
create type public.audit_finding_type as enum ('major_nc', 'minor_nc', 'observation', 'opportunity');

-- -----------------------------------------------------------------------------
-- Permissões
-- -----------------------------------------------------------------------------
insert into public.permissions (key, module, description) values
  ('ncs.read',              'ncs',            'Visualizar não conformidades (RNC)'),
  ('ncs.create',            'ncs',            'Registrar não conformidades'),
  ('ncs.update',            'ncs',            'Tratar RNC: análise de causa e plano de ação'),
  ('ncs.close',             'ncs',            'Verificar eficácia, encerrar e cancelar RNC'),
  ('inspections.read',      'inspections',    'Visualizar inspeções'),
  ('inspections.manage',    'inspections',    'Programar, executar e concluir inspeções'),
  ('quality_audits.read',   'quality_audits', 'Visualizar auditorias internas'),
  ('quality_audits.manage', 'quality_audits', 'Planejar, executar e concluir auditorias internas');

insert into public.role_permissions (role, permission)
select r.role, p.key
from (values ('owner'::public.org_role), ('admin'::public.org_role)) r(role)
cross join public.permissions p
where p.module in ('ncs', 'inspections', 'quality_audits');

insert into public.role_permissions (role, permission) values
  ('quality_manager', 'ncs.read'), ('quality_manager', 'ncs.create'), ('quality_manager', 'ncs.update'), ('quality_manager', 'ncs.close'),
  ('quality_manager', 'inspections.read'), ('quality_manager', 'inspections.manage'),
  ('quality_manager', 'quality_audits.read'), ('quality_manager', 'quality_audits.manage'),
  ('editor', 'ncs.read'), ('editor', 'ncs.create'), ('editor', 'ncs.update'),
  ('editor', 'inspections.read'), ('editor', 'inspections.manage'),
  ('editor', 'quality_audits.read'),
  ('viewer', 'ncs.read'), ('viewer', 'inspections.read'), ('viewer', 'quality_audits.read');

-- -----------------------------------------------------------------------------
-- Utilitários
-- -----------------------------------------------------------------------------
create table private.org_sequences (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  prefix          text not null,
  year            integer not null,
  value           integer not null,
  primary key (organization_id, prefix, year)
);
revoke all on private.org_sequences from public, anon, authenticated;

create or replace function private.today_in_org(p_org uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (now() at time zone coalesce((select timezone from public.organizations where id = p_org), 'America/Sao_Paulo'))::date;
$$;

-- Próximo código do tipo PREFIXO-AAAA-NNNN (concorrência resolvida pelo upsert).
create or replace function private.next_code(p_org uuid, p_prefix text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year integer := extract(year from private.today_in_org(p_org))::integer;
  v_value integer;
begin
  insert into private.org_sequences as s (organization_id, prefix, year, value)
  values (p_org, p_prefix, v_year, 1)
  on conflict (organization_id, prefix, year) do update set value = s.value + 1
  returning value into v_value;
  return p_prefix || '-' || v_year || '-' || lpad(v_value::text, 4, '0');
end;
$$;

-- Gatilho genérico: código sequencial + autor. Argumento: prefixo.
create or replace function private.assign_record_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.code := private.next_code(new.organization_id, tg_argv[0]);
  new.created_by := coalesce(auth.uid(), new.created_by);
  return new;
end;
$$;

-- Gatilho genérico: a coluna indicada (argumento) precisa ser membro ativo.
create or replace function private.ensure_member_column()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (to_jsonb(new) ->> tg_argv[0])::uuid;
begin
  if v_user is not null and not exists (
    select 1 from public.memberships m
    where m.organization_id = new.organization_id and m.user_id = v_user and m.status = 'active'
  ) then
    raise exception 'O usuário indicado precisa ser membro ativo da empresa.' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Gatilho genérico: registros somente de inclusão.
create or replace function private.block_modification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Este registro é imutável.' using errcode = '42501';
end;
$$;

-- Usuário ativo com a permissão informada (para atribuições automáticas).
create or replace function private.active_member_or_null(p_org uuid, p_user uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id from public.memberships m
  where m.organization_id = p_org and m.user_id = p_user and m.status = 'active';
$$;

-- -----------------------------------------------------------------------------
-- Inspeções
-- -----------------------------------------------------------------------------
create table public.inspections (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  code            text not null default '',
  project_id      uuid not null,
  title           text not null check (char_length(btrim(title)) between 3 and 200),
  inspection_type text not null default 'other' check (inspection_type in (
                    'concrete', 'formwork', 'reinforcement', 'masonry', 'finishing', 'waterproofing',
                    'electrical', 'plumbing', 'safety', 'materials', 'other')),
  status          public.inspection_status not null default 'scheduled',
  result          public.inspection_result,
  scheduled_date  date not null,
  started_at      timestamptz,
  completed_at    timestamptz,
  inspector_id    uuid references public.profiles (id) on delete set null,
  notes           text check (char_length(notes) <= 4000),
  conclusion      text check (char_length(conclusion) <= 4000),
  created_by      uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, code),
  unique (id, organization_id),
  foreign key (project_id, organization_id) references public.projects (id, organization_id) on delete restrict
);
create index inspections_org_status_idx on public.inspections (organization_id, status, scheduled_date);
create index inspections_project_idx on public.inspections (project_id);

-- -----------------------------------------------------------------------------
-- Auditorias internas
-- -----------------------------------------------------------------------------
create table public.quality_audits (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  code            text not null default '',
  title           text not null check (char_length(btrim(title)) between 3 and 200),
  audit_type      public.quality_audit_type not null default 'internal',
  standard        text check (char_length(standard) <= 120),
  scope           text not null check (char_length(btrim(scope)) between 3 and 4000),
  project_id      uuid,
  lead_auditor_id uuid references public.profiles (id) on delete set null,
  planned_date    date not null,
  started_at      timestamptz,
  completed_at    timestamptz,
  status          public.quality_audit_status not null default 'planned',
  summary         text check (char_length(summary) <= 4000),
  created_by      uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, code),
  unique (id, organization_id),
  foreign key (project_id, organization_id) references public.projects (id, organization_id) on delete restrict
);
create index quality_audits_org_status_idx on public.quality_audits (organization_id, status, planned_date);

-- -----------------------------------------------------------------------------
-- Não conformidades (RNC)
-- -----------------------------------------------------------------------------
create table public.non_conformities (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations (id) on delete cascade,
  code              text not null default '',
  title             text not null check (char_length(btrim(title)) between 3 and 200),
  description       text not null check (char_length(btrim(description)) between 3 and 4000),
  origin            public.nc_origin not null default 'internal',
  severity          public.nc_severity not null default 'minor',
  status            public.nc_status not null default 'open',
  project_id        uuid,
  document_id       uuid,
  inspection_id     uuid,
  audit_id          uuid,
  detected_at       date not null default current_date,
  due_date          date,
  responsible_id    uuid references public.profiles (id) on delete set null,
  immediate_action  text check (char_length(immediate_action) <= 4000),
  root_cause        text check (char_length(root_cause) <= 4000),
  corrective_action text check (char_length(corrective_action) <= 4000),
  closed_at         timestamptz,
  closed_by         uuid references public.profiles (id) on delete set null,
  created_by        uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (organization_id, code),
  unique (id, organization_id),
  check (due_date is null or due_date >= detected_at),
  foreign key (project_id, organization_id) references public.projects (id, organization_id) on delete restrict,
  foreign key (document_id, organization_id) references public.documents (id, organization_id) on delete restrict,
  foreign key (inspection_id, organization_id) references public.inspections (id, organization_id) on delete restrict,
  foreign key (audit_id, organization_id) references public.quality_audits (id, organization_id) on delete restrict
);
create index non_conformities_org_status_idx on public.non_conformities (organization_id, status);
create index non_conformities_responsible_idx on public.non_conformities (responsible_id);
create index non_conformities_project_idx on public.non_conformities (project_id);
create index non_conformities_inspection_idx on public.non_conformities (inspection_id);
create index non_conformities_audit_idx on public.non_conformities (audit_id);

create table public.non_conformity_events (
  id                 bigint generated always as identity primary key,
  organization_id    uuid not null,
  non_conformity_id  uuid not null,
  from_status        public.nc_status,
  to_status          public.nc_status not null,
  notes              text check (char_length(notes) <= 2000),
  actor_id           uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  foreign key (non_conformity_id, organization_id) references public.non_conformities (id, organization_id) on delete cascade
);
create index non_conformity_events_nc_idx on public.non_conformity_events (non_conformity_id, created_at);

-- -----------------------------------------------------------------------------
-- Itens de checklist e constatações (vinculam a RNC gerada)
-- -----------------------------------------------------------------------------
create table public.inspection_items (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  inspection_id   uuid not null,
  position        integer not null default 0 check (position between 0 and 10000),
  description     text not null check (char_length(btrim(description)) between 3 and 500),
  criterion       text check (char_length(criterion) <= 500),
  result          public.inspection_item_result not null default 'pending',
  notes           text check (char_length(notes) <= 2000),
  non_conformity_id uuid,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  foreign key (inspection_id, organization_id) references public.inspections (id, organization_id) on delete cascade,
  foreign key (non_conformity_id, organization_id) references public.non_conformities (id, organization_id) on delete restrict
);
create index inspection_items_inspection_idx on public.inspection_items (inspection_id, position);

create table public.audit_findings (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null,
  audit_id          uuid not null,
  finding_type      public.audit_finding_type not null,
  clause            text check (char_length(clause) <= 40),
  description       text not null check (char_length(btrim(description)) between 3 and 4000),
  evidence          text check (char_length(evidence) <= 4000),
  non_conformity_id uuid,
  created_by        uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  foreign key (audit_id, organization_id) references public.quality_audits (id, organization_id) on delete cascade,
  foreign key (non_conformity_id, organization_id) references public.non_conformities (id, organization_id) on delete restrict
);
create index audit_findings_audit_idx on public.audit_findings (audit_id, created_at);

-- -----------------------------------------------------------------------------
-- Gatilhos: códigos, membros, updated_at
-- -----------------------------------------------------------------------------
create trigger non_conformities_code before insert on public.non_conformities
  for each row execute function private.assign_record_code('RNC');
create trigger inspections_code before insert on public.inspections
  for each row execute function private.assign_record_code('INS');
create trigger quality_audits_code before insert on public.quality_audits
  for each row execute function private.assign_record_code('AUD');

create trigger non_conformities_responsible_member before insert or update of responsible_id on public.non_conformities
  for each row execute function private.ensure_member_column('responsible_id');
create trigger inspections_inspector_member before insert or update of inspector_id on public.inspections
  for each row execute function private.ensure_member_column('inspector_id');
create trigger quality_audits_lead_member before insert or update of lead_auditor_id on public.quality_audits
  for each row execute function private.ensure_member_column('lead_auditor_id');

create trigger non_conformities_set_updated_at before update on public.non_conformities
  for each row execute function private.set_updated_at();
create trigger inspections_set_updated_at before update on public.inspections
  for each row execute function private.set_updated_at();
create trigger inspection_items_set_updated_at before update on public.inspection_items
  for each row execute function private.set_updated_at();
create trigger quality_audits_set_updated_at before update on public.quality_audits
  for each row execute function private.set_updated_at();
create trigger audit_findings_set_updated_at before update on public.audit_findings
  for each row execute function private.set_updated_at();

create trigger non_conformity_events_immutable before update or delete on public.non_conformity_events
  for each row execute function private.block_modification();

-- RNC: estado inicial controlado e evento de abertura.
create or replace function private.nc_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.status := 'open';
  new.closed_at := null;
  new.closed_by := null;
  if tg_op = 'INSERT' and new.detected_at is null then
    new.detected_at := private.today_in_org(new.organization_id);
  end if;
  return new;
end;
$$;
create trigger non_conformities_initial_state before insert on public.non_conformities
  for each row execute function private.nc_before_insert();

create or replace function private.nc_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.non_conformity_events (organization_id, non_conformity_id, from_status, to_status, notes, actor_id)
  values (new.organization_id, new.id, null, 'open', null, auth.uid());
  return new;
end;
$$;
create trigger non_conformities_opened after insert on public.non_conformities
  for each row execute function private.nc_after_insert();

-- RNC encerrada/cancelada fica somente leitura.
create or replace function private.nc_protect_closed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status in ('closed', 'canceled') then
    raise exception 'RNC encerrada ou cancelada não pode ser alterada.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger non_conformities_protect_closed before update on public.non_conformities
  for each row execute function private.nc_protect_closed();

-- Notifica o responsável quando é atribuído (exceto quando ele mesmo se atribui).
create or replace function private.nc_notify_responsible()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.responsible_id is not null and new.responsible_id is distinct from auth.uid()
     and (tg_op = 'INSERT' or new.responsible_id is distinct from old.responsible_id) then
    perform private.notify(new.organization_id, new.responsible_id, 'nc.assigned',
      'Você é responsável por uma RNC', left(new.code || ' · ' || new.title, 300),
      '/non-conformities/' || new.id::text);
  end if;
  return new;
end;
$$;
create trigger non_conformities_notify_responsible after insert or update of responsible_id on public.non_conformities
  for each row execute function private.nc_notify_responsible();

-- Inspeção/auditoria concluída ou cancelada fica somente leitura.
create or replace function private.inspection_protect_finished()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status in ('completed', 'canceled')
     and coalesce(current_setting('qms.workflow', true), '') <> 'on' then
    raise exception 'Inspeção concluída ou cancelada não pode ser alterada.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger inspections_protect_finished before update on public.inspections
  for each row execute function private.inspection_protect_finished();

create or replace function private.audit_protect_finished()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status in ('completed', 'canceled')
     and coalesce(current_setting('qms.workflow', true), '') <> 'on' then
    raise exception 'Auditoria concluída ou cancelada não pode ser alterada.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger quality_audits_protect_finished before update on public.quality_audits
  for each row execute function private.audit_protect_finished();

-- Checklist: só muda enquanto a inspeção está aberta; resultado só em execução.
create or replace function private.inspection_items_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.inspection_status;
  v_row public.inspection_items := coalesce(new, old);
begin
  if coalesce(current_setting('qms.workflow', true), '') = 'on' then
    return coalesce(new, old);
  end if;
  select status into v_status from public.inspections where id = v_row.inspection_id;
  if v_status in ('completed', 'canceled') then
    raise exception 'O checklist de uma inspeção concluída ou cancelada não pode ser alterado.' using errcode = 'P0001';
  end if;
  if tg_op = 'INSERT' then
    new.result := 'pending';
    new.non_conformity_id := null;
  elsif tg_op = 'UPDATE' then
    if new.non_conformity_id is distinct from old.non_conformity_id then
      raise exception 'Vínculo com RNC é definido pela conclusão da inspeção.' using errcode = '42501';
    end if;
    if new.result is distinct from old.result and v_status <> 'in_progress' then
      raise exception 'Inicie a inspeção para registrar os resultados.' using errcode = 'P0001';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;
create trigger inspection_items_guard before insert or update or delete on public.inspection_items
  for each row execute function private.inspection_items_guard();

-- Constatações: só durante a execução da auditoria.
create or replace function private.audit_findings_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.quality_audit_status;
  v_row public.audit_findings := coalesce(new, old);
begin
  if coalesce(current_setting('qms.workflow', true), '') = 'on' then
    return coalesce(new, old);
  end if;
  select status into v_status from public.quality_audits where id = v_row.audit_id;
  if v_status <> 'in_progress' then
    raise exception 'Constatações só podem ser registradas com a auditoria em execução.' using errcode = 'P0001';
  end if;
  if tg_op = 'INSERT' then
    new.non_conformity_id := null;
    new.created_by := coalesce(auth.uid(), new.created_by);
  elsif tg_op = 'UPDATE' and new.non_conformity_id is distinct from old.non_conformity_id then
    raise exception 'Vínculo com RNC é definido pela conclusão da auditoria.' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger audit_findings_guard before insert or update or delete on public.audit_findings
  for each row execute function private.audit_findings_guard();

-- Estado inicial de inspeções e auditorias.
create or replace function private.reset_workflow_state()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_table_name = 'inspections' then
    new.status := 'scheduled';
    new.result := null;
    new.conclusion := null;
  else
    new.status := 'planned';
    new.summary := null;
  end if;
  new.started_at := null;
  new.completed_at := null;
  return new;
end;
$$;
create trigger inspections_initial_state before insert on public.inspections
  for each row execute function private.reset_workflow_state();
create trigger quality_audits_initial_state before insert on public.quality_audits
  for each row execute function private.reset_workflow_state();

-- Auditoria de alterações (trilha)
create trigger audit_non_conformities after insert or update or delete on public.non_conformities
  for each row execute function private.audit_row_change('non_conformity');
create trigger audit_inspections after insert or update or delete on public.inspections
  for each row execute function private.audit_row_change('inspection');
create trigger audit_inspection_items after insert or update or delete on public.inspection_items
  for each row execute function private.audit_row_change('inspection_item');
create trigger audit_quality_audits after insert or update or delete on public.quality_audits
  for each row execute function private.audit_row_change('quality_audit');
create trigger audit_audit_findings after insert or update or delete on public.audit_findings
  for each row execute function private.audit_row_change('audit_finding');

-- -----------------------------------------------------------------------------
-- RLS e privilégios por coluna
-- -----------------------------------------------------------------------------
alter table public.non_conformities enable row level security;
alter table public.non_conformity_events enable row level security;
alter table public.inspections enable row level security;
alter table public.inspection_items enable row level security;
alter table public.quality_audits enable row level security;
alter table public.audit_findings enable row level security;

revoke all on public.non_conformities, public.non_conformity_events, public.inspections,
  public.inspection_items, public.quality_audits, public.audit_findings from anon, authenticated;

grant select on public.non_conformities to authenticated;
grant insert (organization_id, title, description, origin, severity, project_id, document_id,
              detected_at, due_date, responsible_id, immediate_action)
  on public.non_conformities to authenticated;
-- status, origem e vínculos com inspeção/auditoria mudam somente pelas funções do fluxo
grant update (title, description, severity, project_id, document_id, due_date, responsible_id,
              immediate_action, root_cause, corrective_action)
  on public.non_conformities to authenticated;
grant select on public.non_conformity_events to authenticated;

grant select on public.inspections to authenticated;
grant insert (organization_id, project_id, title, inspection_type, scheduled_date, inspector_id, notes)
  on public.inspections to authenticated;
grant update (title, inspection_type, scheduled_date, inspector_id, notes) on public.inspections to authenticated;

grant select, delete on public.inspection_items to authenticated;
grant insert (organization_id, inspection_id, position, description, criterion) on public.inspection_items to authenticated;
grant update (position, description, criterion, result, notes) on public.inspection_items to authenticated;

grant select on public.quality_audits to authenticated;
grant insert (organization_id, title, audit_type, standard, scope, project_id, lead_auditor_id, planned_date)
  on public.quality_audits to authenticated;
grant update (title, audit_type, standard, scope, project_id, lead_auditor_id, planned_date)
  on public.quality_audits to authenticated;

grant select, delete on public.audit_findings to authenticated;
grant insert (organization_id, audit_id, finding_type, clause, description, evidence) on public.audit_findings to authenticated;
grant update (finding_type, clause, description, evidence) on public.audit_findings to authenticated;

-- RNC (sem DELETE: RNCs são canceladas com motivo, nunca apagadas)
create policy non_conformities_select on public.non_conformities for select to authenticated
  using (private.has_permission(organization_id, 'ncs.read'));
create policy non_conformities_insert on public.non_conformities for insert to authenticated
  with check (private.can_write(organization_id, 'ncs.create'));
create policy non_conformities_update on public.non_conformities for update to authenticated
  using (private.can_write(organization_id, 'ncs.update'))
  with check (private.can_write(organization_id, 'ncs.update'));
create policy non_conformity_events_select on public.non_conformity_events for select to authenticated
  using (private.has_permission(organization_id, 'ncs.read'));

-- Inspeções (sem DELETE: canceladas com motivo)
create policy inspections_select on public.inspections for select to authenticated
  using (private.has_permission(organization_id, 'inspections.read'));
create policy inspections_insert on public.inspections for insert to authenticated
  with check (private.can_write(organization_id, 'inspections.manage'));
create policy inspections_update on public.inspections for update to authenticated
  using (private.can_write(organization_id, 'inspections.manage'))
  with check (private.can_write(organization_id, 'inspections.manage'));

create policy inspection_items_select on public.inspection_items for select to authenticated
  using (private.has_permission(organization_id, 'inspections.read'));
create policy inspection_items_insert on public.inspection_items for insert to authenticated
  with check (private.can_write(organization_id, 'inspections.manage'));
create policy inspection_items_update on public.inspection_items for update to authenticated
  using (private.can_write(organization_id, 'inspections.manage'))
  with check (private.can_write(organization_id, 'inspections.manage'));
create policy inspection_items_delete on public.inspection_items for delete to authenticated
  using (private.can_write(organization_id, 'inspections.manage'));

-- Auditorias internas
create policy quality_audits_select on public.quality_audits for select to authenticated
  using (private.has_permission(organization_id, 'quality_audits.read'));
create policy quality_audits_insert on public.quality_audits for insert to authenticated
  with check (private.can_write(organization_id, 'quality_audits.manage'));
create policy quality_audits_update on public.quality_audits for update to authenticated
  using (private.can_write(organization_id, 'quality_audits.manage'))
  with check (private.can_write(organization_id, 'quality_audits.manage'));

create policy audit_findings_select on public.audit_findings for select to authenticated
  using (private.has_permission(organization_id, 'quality_audits.read'));
create policy audit_findings_insert on public.audit_findings for insert to authenticated
  with check (private.can_write(organization_id, 'quality_audits.manage'));
create policy audit_findings_update on public.audit_findings for update to authenticated
  using (private.can_write(organization_id, 'quality_audits.manage'))
  with check (private.can_write(organization_id, 'quality_audits.manage'));
create policy audit_findings_delete on public.audit_findings for delete to authenticated
  using (private.can_write(organization_id, 'quality_audits.manage'));

-- -----------------------------------------------------------------------------
-- Fluxo da RNC
-- -----------------------------------------------------------------------------
create or replace function public.transition_non_conformity(p_id uuid, p_to public.nc_status, p_notes text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_auth();
  v_nc public.non_conformities;
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_perm text;
begin
  select * into v_nc from public.non_conformities where id = p_id for update;
  if not found or not private.has_permission(v_nc.organization_id, 'ncs.read') then
    raise exception 'RNC não encontrada.' using errcode = 'P0002';
  end if;
  if v_nc.status in ('closed', 'canceled') then
    raise exception 'RNC encerrada ou cancelada não pode ser alterada.' using errcode = 'P0001';
  end if;
  if char_length(coalesce(v_notes, '')) > 2000 then
    raise exception 'O texto deve ter no máximo 2000 caracteres.' using errcode = '22023';
  end if;

  if v_nc.status = 'open' and p_to = 'analysis' then
    v_perm := 'ncs.update';
  elsif v_nc.status = 'analysis' and p_to = 'action_plan' then
    v_perm := 'ncs.update';
    if nullif(btrim(coalesce(v_nc.root_cause, '')), '') is null then
      raise exception 'Registre a análise de causa raiz antes de definir o plano de ação.' using errcode = 'P0001';
    end if;
  elsif v_nc.status = 'action_plan' and p_to = 'verification' then
    v_perm := 'ncs.update';
    if nullif(btrim(coalesce(v_nc.corrective_action, '')), '') is null then
      raise exception 'Registre a ação corretiva antes de enviar para verificação de eficácia.' using errcode = 'P0001';
    end if;
  elsif v_nc.status = 'verification' and p_to in ('closed', 'action_plan') then
    v_perm := 'ncs.close';
    if v_notes is null or char_length(v_notes) < 3 then
      raise exception 'Registre a evidência da verificação de eficácia.' using errcode = '22023';
    end if;
    if v_nc.responsible_id = v_uid then
      raise exception 'O responsável pela ação não pode verificar a própria eficácia (segregação de funções).' using errcode = '42501';
    end if;
  elsif p_to = 'canceled' then
    v_perm := 'ncs.close';
    if v_notes is null or char_length(v_notes) < 3 then
      raise exception 'Informe o motivo do cancelamento.' using errcode = '22023';
    end if;
  else
    raise exception 'Transição de status não permitida.' using errcode = 'P0001';
  end if;

  if not private.can_write(v_nc.organization_id, v_perm) then
    raise exception 'Você não tem permissão para esta etapa da RNC.' using errcode = '42501';
  end if;

  update public.non_conformities
  set status = p_to,
      closed_at = case when p_to in ('closed', 'canceled') then now() end,
      closed_by = case when p_to in ('closed', 'canceled') then v_uid end
  where id = p_id;

  insert into public.non_conformity_events (organization_id, non_conformity_id, from_status, to_status, notes, actor_id)
  values (v_nc.organization_id, p_id, v_nc.status, p_to, v_notes, v_uid);

  if v_nc.responsible_id is not null and v_nc.responsible_id <> v_uid then
    perform private.notify(v_nc.organization_id, v_nc.responsible_id, 'nc.status_changed',
      case p_to
        when 'closed' then 'RNC encerrada'
        when 'canceled' then 'RNC cancelada'
        when 'action_plan' then case when v_nc.status = 'verification' then 'Ação considerada ineficaz' else 'RNC em plano de ação' end
        else 'RNC atualizada' end,
      left(v_nc.code || ' · ' || v_nc.title, 300),
      '/non-conformities/' || p_id::text);
  end if;
end;
$$;

-- RNC gerada automaticamente por inspeção ou auditoria.
create or replace function private.create_generated_nc(
  p_org uuid, p_origin public.nc_origin, p_severity public.nc_severity, p_title text, p_description text,
  p_project uuid, p_inspection uuid, p_audit uuid, p_responsible uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.non_conformities (organization_id, title, description, origin, severity, project_id,
                                       inspection_id, audit_id, responsible_id, detected_at)
  values (p_org, left(p_title, 200), left(coalesce(nullif(btrim(p_description), ''), p_title), 4000),
          p_origin, p_severity, p_project, p_inspection, p_audit,
          private.active_member_or_null(p_org, p_responsible), private.today_in_org(p_org))
  returning id into v_id;
  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Fluxo da inspeção
-- -----------------------------------------------------------------------------
create or replace function public.start_inspection(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ins public.inspections;
begin
  perform private.require_auth();
  select * into v_ins from public.inspections where id = p_id for update;
  if not found or not private.has_permission(v_ins.organization_id, 'inspections.read') then
    raise exception 'Inspeção não encontrada.' using errcode = 'P0002';
  end if;
  if not private.can_write(v_ins.organization_id, 'inspections.manage') then
    raise exception 'Você não tem permissão para executar inspeções.' using errcode = '42501';
  end if;
  if v_ins.status <> 'scheduled' then
    raise exception 'Somente inspeções programadas podem ser iniciadas.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.inspection_items where inspection_id = p_id) then
    raise exception 'Adicione ao menos um item ao checklist antes de iniciar.' using errcode = 'P0001';
  end if;
  update public.inspections set status = 'in_progress', started_at = now() where id = p_id;
end;
$$;

create or replace function public.complete_inspection(p_id uuid, p_conclusion text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ins public.inspections;
  v_project public.projects;
  v_item record;
  v_nc uuid;
  v_count integer := 0;
  v_result public.inspection_result;
  v_conclusion text := nullif(btrim(coalesce(p_conclusion, '')), '');
begin
  perform private.require_auth();
  select * into v_ins from public.inspections where id = p_id for update;
  if not found or not private.has_permission(v_ins.organization_id, 'inspections.read') then
    raise exception 'Inspeção não encontrada.' using errcode = 'P0002';
  end if;
  if not private.can_write(v_ins.organization_id, 'inspections.manage') then
    raise exception 'Você não tem permissão para concluir inspeções.' using errcode = '42501';
  end if;
  if v_ins.status <> 'in_progress' then
    raise exception 'Somente inspeções em execução podem ser concluídas.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.inspection_items where inspection_id = p_id and result = 'pending') then
    raise exception 'Avalie todos os itens do checklist antes de concluir.' using errcode = 'P0001';
  end if;
  if char_length(coalesce(v_conclusion, '')) > 4000 then
    raise exception 'A conclusão deve ter no máximo 4000 caracteres.' using errcode = '22023';
  end if;

  select * into v_project from public.projects where id = v_ins.project_id;
  v_result := case when exists (select 1 from public.inspection_items where inspection_id = p_id and result = 'nonconforming')
                   then 'rejected' else 'approved' end;

  perform set_config('qms.workflow', 'on', true);
  for v_item in
    select * from public.inspection_items where inspection_id = p_id and result = 'nonconforming' order by position, created_at
  loop
    v_nc := private.create_generated_nc(v_ins.organization_id, 'inspection', 'minor',
      'Inspeção ' || v_ins.code || ': ' || v_item.description,
      concat_ws(E'\n', 'Item: ' || v_item.description,
                case when v_item.criterion is not null then 'Critério: ' || v_item.criterion end,
                case when v_item.notes is not null then 'Observação: ' || v_item.notes end),
      v_ins.project_id, p_id, null, v_project.manager_id);
    update public.inspection_items set non_conformity_id = v_nc where id = v_item.id;
    v_count := v_count + 1;
  end loop;

  update public.inspections
  set status = 'completed', completed_at = now(), result = v_result, conclusion = v_conclusion
  where id = p_id;
  perform set_config('qms.workflow', 'off', true);

  return jsonb_build_object('result', v_result, 'non_conformities_created', v_count);
end;
$$;

create or replace function public.cancel_inspection(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ins public.inspections;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  perform private.require_auth();
  select * into v_ins from public.inspections where id = p_id for update;
  if not found or not private.has_permission(v_ins.organization_id, 'inspections.read') then
    raise exception 'Inspeção não encontrada.' using errcode = 'P0002';
  end if;
  if not private.can_write(v_ins.organization_id, 'inspections.manage') then
    raise exception 'Você não tem permissão para cancelar inspeções.' using errcode = '42501';
  end if;
  if v_ins.status in ('completed', 'canceled') then
    raise exception 'Inspeção concluída ou cancelada não pode ser alterada.' using errcode = 'P0001';
  end if;
  if char_length(v_reason) < 3 or char_length(v_reason) > 2000 then
    raise exception 'Informe o motivo do cancelamento (3 a 2000 caracteres).' using errcode = '22023';
  end if;
  update public.inspections set status = 'canceled', completed_at = now(), conclusion = 'Cancelada: ' || v_reason where id = p_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Fluxo da auditoria interna
-- -----------------------------------------------------------------------------
create or replace function public.start_quality_audit(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_aud public.quality_audits;
begin
  perform private.require_auth();
  select * into v_aud from public.quality_audits where id = p_id for update;
  if not found or not private.has_permission(v_aud.organization_id, 'quality_audits.read') then
    raise exception 'Auditoria não encontrada.' using errcode = 'P0002';
  end if;
  if not private.can_write(v_aud.organization_id, 'quality_audits.manage') then
    raise exception 'Você não tem permissão para executar auditorias.' using errcode = '42501';
  end if;
  if v_aud.status <> 'planned' then
    raise exception 'Somente auditorias planejadas podem ser iniciadas.' using errcode = 'P0001';
  end if;
  update public.quality_audits set status = 'in_progress', started_at = now() where id = p_id;
end;
$$;

create or replace function public.complete_quality_audit(p_id uuid, p_summary text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_aud public.quality_audits;
  v_f record;
  v_nc uuid;
  v_count integer := 0;
  v_summary text := btrim(coalesce(p_summary, ''));
begin
  perform private.require_auth();
  select * into v_aud from public.quality_audits where id = p_id for update;
  if not found or not private.has_permission(v_aud.organization_id, 'quality_audits.read') then
    raise exception 'Auditoria não encontrada.' using errcode = 'P0002';
  end if;
  if not private.can_write(v_aud.organization_id, 'quality_audits.manage') then
    raise exception 'Você não tem permissão para concluir auditorias.' using errcode = '42501';
  end if;
  if v_aud.status <> 'in_progress' then
    raise exception 'Somente auditorias em execução podem ser concluídas.' using errcode = 'P0001';
  end if;
  if char_length(v_summary) < 3 or char_length(v_summary) > 4000 then
    raise exception 'Registre o resumo da auditoria (3 a 4000 caracteres).' using errcode = '22023';
  end if;

  perform set_config('qms.workflow', 'on', true);
  for v_f in
    select * from public.audit_findings where audit_id = p_id and finding_type in ('major_nc', 'minor_nc') order by created_at
  loop
    v_nc := private.create_generated_nc(v_aud.organization_id, 'audit',
      case when v_f.finding_type = 'major_nc' then 'major'::public.nc_severity else 'minor'::public.nc_severity end,
      'Auditoria ' || v_aud.code || coalesce(' · ' || v_f.clause, '') || ': ' || v_f.description,
      concat_ws(E'\n', v_f.description, case when v_f.evidence is not null then 'Evidência: ' || v_f.evidence end),
      v_aud.project_id, null, p_id, null);
    update public.audit_findings set non_conformity_id = v_nc where id = v_f.id;
    v_count := v_count + 1;
  end loop;

  update public.quality_audits set status = 'completed', completed_at = now(), summary = v_summary where id = p_id;
  perform set_config('qms.workflow', 'off', true);

  return jsonb_build_object('non_conformities_created', v_count);
end;
$$;

create or replace function public.cancel_quality_audit(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_aud public.quality_audits;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  perform private.require_auth();
  select * into v_aud from public.quality_audits where id = p_id for update;
  if not found or not private.has_permission(v_aud.organization_id, 'quality_audits.read') then
    raise exception 'Auditoria não encontrada.' using errcode = 'P0002';
  end if;
  if not private.can_write(v_aud.organization_id, 'quality_audits.manage') then
    raise exception 'Você não tem permissão para cancelar auditorias.' using errcode = '42501';
  end if;
  if v_aud.status in ('completed', 'canceled') then
    raise exception 'Auditoria concluída ou cancelada não pode ser alterada.' using errcode = 'P0001';
  end if;
  if char_length(v_reason) < 3 or char_length(v_reason) > 2000 then
    raise exception 'Informe o motivo do cancelamento (3 a 2000 caracteres).' using errcode = '22023';
  end if;
  update public.quality_audits set status = 'canceled', completed_at = now(), summary = 'Cancelada: ' || v_reason where id = p_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Dashboard executivo (substitui a versão da 0006)
-- -----------------------------------------------------------------------------
create or replace function public.get_dashboard_metrics(p_org uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_tz text;
  v_today date;
  v_doc_index numeric;
  v_ins_index numeric;
  v_nc_index numeric;
  v_components numeric[];
  v_result jsonb;
begin
  if not private.is_org_member(p_org) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;

  select timezone into v_tz from public.organizations where id = p_org;
  v_today := (now() at time zone v_tz)::date;

  -- Componentes do indicador geral (cada um só entra se houver base de cálculo).
  select case when count(*) filter (where status <> 'obsolete') = 0 then null
              else round(100.0 * count(*) filter (where status = 'approved') / count(*) filter (where status <> 'obsolete'), 1) end
    into v_doc_index
  from public.documents where organization_id = p_org;

  select case when count(*) = 0 then null
              else round(100.0 * count(*) filter (where result = 'approved') / count(*), 1) end
    into v_ins_index
  from public.inspections where organization_id = p_org and status = 'completed';

  select case when count(*) = 0 then null
              else round(100.0 * count(*) filter (where status = 'closed') / count(*), 1) end
    into v_nc_index
  from public.non_conformities where organization_id = p_org and status <> 'canceled';

  v_components := array_remove(array[v_doc_index, v_ins_index, v_nc_index], null);

  with
  months as (
    select generate_series(
      date_trunc('month', now() at time zone v_tz) - interval '5 months',
      date_trunc('month', now() at time zone v_tz),
      interval '1 month') as month
  ),
  docs as (select status, created_at from public.documents where organization_id = p_org),
  approvals as (
    select reviewed_at from public.document_revisions
    where organization_id = p_org and status in ('approved', 'superseded') and reviewed_at is not null
  ),
  projs as (select status from public.projects where organization_id = p_org),
  ncs as (select status, severity, due_date, created_at, closed_at from public.non_conformities where organization_id = p_org),
  ins as (select status, result, completed_at from public.inspections where organization_id = p_org),
  auds as (select status, planned_date from public.quality_audits where organization_id = p_org)
  select jsonb_build_object(
    'projects_total',      (select count(*) from projs),
    'projects_active',     (select count(*) from projs where status = 'active'),
    'projects_by_status',  coalesce((select jsonb_agg(jsonb_build_object('status', status, 'count', c) order by status)
                                     from (select status, count(*) c from projs group by status) s), '[]'::jsonb),
    'documents_total',     (select count(*) from docs),
    'documents_pending',   (select count(*) from docs where status in ('draft', 'in_review')),
    'documents_approved',  (select count(*) from docs where status = 'approved'),
    'documents_by_status', coalesce((select jsonb_agg(jsonb_build_object('status', status, 'count', c) order by status)
                                     from (select status, count(*) c from docs group by status) s), '[]'::jsonb),
    'documents_monthly',   (select jsonb_agg(jsonb_build_object(
                               'month', to_char(m.month, 'YYYY-MM'),
                               'created', (select count(*) from docs d
                                           where date_trunc('month', d.created_at at time zone v_tz) = m.month),
                               'approved', (select count(*) from approvals a
                                            where date_trunc('month', a.reviewed_at at time zone v_tz) = m.month))
                             order by m.month) from months m),
    'ncs_total',           (select count(*) from ncs),
    'ncs_open',            (select count(*) from ncs where status not in ('closed', 'canceled')),
    'ncs_overdue',         (select count(*) from ncs where status not in ('closed', 'canceled') and due_date < v_today),
    'ncs_open_by_severity', coalesce((select jsonb_agg(jsonb_build_object('severity', severity, 'count', c) order by severity)
                                      from (select severity, count(*) c from ncs where status not in ('closed', 'canceled')
                                            group by severity) s), '[]'::jsonb),
    'ncs_by_status',       coalesce((select jsonb_agg(jsonb_build_object('status', status, 'count', c) order by status)
                                     from (select status, count(*) c from ncs group by status) s), '[]'::jsonb),
    'ncs_monthly',         (select jsonb_agg(jsonb_build_object(
                               'month', to_char(m.month, 'YYYY-MM'),
                               'opened', (select count(*) from ncs n where date_trunc('month', n.created_at at time zone v_tz) = m.month),
                               'closed', (select count(*) from ncs n where n.status = 'closed'
                                          and date_trunc('month', n.closed_at at time zone v_tz) = m.month))
                             order by m.month) from months m),
    'inspections_completed', (select count(*) from ins where status = 'completed'),
    'inspections_scheduled', (select count(*) from ins where status in ('scheduled', 'in_progress')),
    'inspections_approval_rate', v_ins_index,
    'audits_scheduled',    (select count(*) from auds where status in ('planned', 'in_progress')),
    'audits_next_date',    (select min(planned_date) from auds where status = 'planned' and planned_date >= v_today),
    'audits_completed',    (select count(*) from auds where status = 'completed'),
    -- Indicador geral: média dos componentes disponíveis.
    'quality_index',       case when cardinality(v_components) = 0 then null
                                else round((select avg(x) from unnest(v_components) x), 1) end,
    'quality_components',  jsonb_build_object('documents', v_doc_index, 'inspections', v_ins_index, 'non_conformities', v_nc_index),
    'members_total',       (select count(*) from public.memberships where organization_id = p_org and status = 'active'),
    'generated_at',        now()
  ) into v_result;

  return v_result;
end;
$$;

-- -----------------------------------------------------------------------------
-- Busca global (substitui a versão da 0006; SECURITY INVOKER respeita RLS)
-- -----------------------------------------------------------------------------
create or replace function public.global_search(p_org uuid, p_query text)
returns table (kind text, id uuid, title text, subtitle text, href text)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_q text := btrim(coalesce(p_query, ''));
  v_pattern text;
begin
  if char_length(v_q) < 2 or not private.is_org_member(p_org) then
    return;
  end if;
  v_pattern := '%' || replace(replace(replace(left(v_q, 80), '\', '\\'), '%', '\%'), '_', '\_') || '%';

  return query
  (select 'project'::text, p.id, p.name, p.code, '/projects/' || p.id::text
     from public.projects p
    where p.organization_id = p_org and (p.name ilike v_pattern or p.code ilike v_pattern)
    order by p.name limit 5)
  union all
  (select 'document'::text, d.id, d.title, d.code, '/documents/' || d.id::text
     from public.documents d
    where d.organization_id = p_org and (d.title ilike v_pattern or d.code ilike v_pattern)
    order by d.title limit 5)
  union all
  (select 'non_conformity'::text, n.id, n.title, n.code, '/non-conformities/' || n.id::text
     from public.non_conformities n
    where n.organization_id = p_org and (n.title ilike v_pattern or n.code ilike v_pattern)
    order by n.created_at desc limit 5)
  union all
  (select 'inspection'::text, i.id, i.title, i.code, '/inspections/' || i.id::text
     from public.inspections i
    where i.organization_id = p_org and (i.title ilike v_pattern or i.code ilike v_pattern)
    order by i.scheduled_date desc limit 5)
  union all
  (select 'quality_audit'::text, a.id, a.title, a.code, '/internal-audits/' || a.id::text
     from public.quality_audits a
    where a.organization_id = p_org and (a.title ilike v_pattern or a.code ilike v_pattern)
    order by a.planned_date desc limit 5)
  union all
  (select 'member'::text, pr.id, coalesce(nullif(pr.full_name, ''), pr.email), pr.email, '/members'
     from public.memberships m join public.profiles pr on pr.id = m.user_id
    where m.organization_id = p_org and (pr.full_name ilike v_pattern or pr.email ilike v_pattern)
    order by pr.full_name limit 5);
end;
$$;

-- -----------------------------------------------------------------------------
-- Privilégios de execução
-- -----------------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.transition_non_conformity(uuid, public.nc_status, text)',
    'public.start_inspection(uuid)',
    'public.complete_inspection(uuid, text)',
    'public.cancel_inspection(uuid, text)',
    'public.start_quality_audit(uuid)',
    'public.complete_quality_audit(uuid, text)',
    'public.cancel_quality_audit(uuid, text)',
    'public.get_dashboard_metrics(uuid)',
    'public.global_search(uuid, text)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end;
$$;

revoke all on all functions in schema private from public, anon;
grant execute on function private.today_in_org(uuid) to authenticated, service_role;
