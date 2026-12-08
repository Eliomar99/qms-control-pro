-- =============================================================================
-- QMS CONTROL PRO — 0012 · Modelos de checklist por empresa (Etapa 04)
--
-- * Cada empresa mantém seus próprios modelos (nome, tipo de inspeção, itens).
-- * Nova permissão checklists.manage (proprietário, administrador, gestor da
--   qualidade). Quem lê inspeções lê os modelos.
-- * Aplicar um modelo COPIA os itens para a inspeção: alterar ou excluir o
--   modelo depois não muda inspeções já programadas ou concluídas.
-- =============================================================================

insert into public.permissions (key, module, description) values
  ('checklists.manage', 'inspections', 'Criar e editar modelos de checklist de inspeção');

insert into public.role_permissions (role, permission) values
  ('owner', 'checklists.manage'), ('admin', 'checklists.manage'), ('quality_manager', 'checklists.manage');

create table public.checklist_templates (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name            text not null check (char_length(btrim(name)) between 3 and 120),
  inspection_type text check (inspection_type ~ '^[a-z_]{2,40}$'),  -- null = qualquer tipo
  description     text check (char_length(description) <= 1000),
  is_active       boolean not null default true,
  created_by      uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, organization_id)
);
create unique index checklist_templates_org_name_key on public.checklist_templates (organization_id, lower(btrim(name)));

create table public.checklist_template_items (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  template_id     uuid not null,
  position        integer not null default 0 check (position between 0 and 10000),
  description     text not null check (char_length(btrim(description)) between 3 and 500),
  criterion       text check (char_length(criterion) <= 500),
  created_at      timestamptz not null default now(),
  foreign key (template_id, organization_id) references public.checklist_templates (id, organization_id) on delete cascade
);
create index checklist_template_items_template_idx on public.checklist_template_items (template_id, position);

create trigger checklist_templates_set_updated_at before update on public.checklist_templates
  for each row execute function private.set_updated_at();

-- Limite de itens por modelo.
create or replace function private.checklist_template_items_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.checklist_template_items where template_id = new.template_id) >= 100 then
    raise exception 'Um modelo pode ter no máximo 100 itens.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger checklist_template_items_limit before insert on public.checklist_template_items
  for each row execute function private.checklist_template_items_limit();

create trigger audit_checklist_templates after insert or update or delete on public.checklist_templates
  for each row execute function private.audit_row_change('checklist_template');

alter table public.checklist_templates enable row level security;
alter table public.checklist_template_items enable row level security;
revoke all on public.checklist_templates, public.checklist_template_items from anon, authenticated;

grant select, delete on public.checklist_templates to authenticated;
grant insert (organization_id, name, inspection_type, description, is_active) on public.checklist_templates to authenticated;
grant update (name, inspection_type, description, is_active) on public.checklist_templates to authenticated;
grant select, delete on public.checklist_template_items to authenticated;
grant insert (organization_id, template_id, position, description, criterion) on public.checklist_template_items to authenticated;
grant update (position, description, criterion) on public.checklist_template_items to authenticated;

create policy checklist_templates_select on public.checklist_templates for select to authenticated
  using (private.has_permission(organization_id, 'inspections.read'));
create policy checklist_templates_insert on public.checklist_templates for insert to authenticated
  with check (private.can_write(organization_id, 'checklists.manage'));
create policy checklist_templates_update on public.checklist_templates for update to authenticated
  using (private.can_write(organization_id, 'checklists.manage'))
  with check (private.can_write(organization_id, 'checklists.manage'));
create policy checklist_templates_delete on public.checklist_templates for delete to authenticated
  using (private.can_write(organization_id, 'checklists.manage'));

create policy checklist_template_items_select on public.checklist_template_items for select to authenticated
  using (private.has_permission(organization_id, 'inspections.read'));
create policy checklist_template_items_insert on public.checklist_template_items for insert to authenticated
  with check (private.can_write(organization_id, 'checklists.manage'));
create policy checklist_template_items_update on public.checklist_template_items for update to authenticated
  using (private.can_write(organization_id, 'checklists.manage'))
  with check (private.can_write(organization_id, 'checklists.manage'));
create policy checklist_template_items_delete on public.checklist_template_items for delete to authenticated
  using (private.can_write(organization_id, 'checklists.manage'));

-- -----------------------------------------------------------------------------
-- Aplicar modelo: copia os itens ao fim do checklist da inspeção.
-- SECURITY INVOKER: a inclusão passa pelo RLS e pelas guardas de inspection_items
-- (permissão inspections.manage; inspeção programada ou em execução).
-- -----------------------------------------------------------------------------
create or replace function public.apply_checklist_template(p_inspection_id uuid, p_template_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_ins public.inspections;
  v_tpl public.checklist_templates;
  v_base integer;
  v_count integer;
begin
  perform private.require_auth();
  select * into v_ins from public.inspections where id = p_inspection_id;
  if not found then
    raise exception 'Inspeção não encontrada.' using errcode = 'P0002';
  end if;
  select * into v_tpl from public.checklist_templates
  where id = p_template_id and organization_id = v_ins.organization_id;
  if not found then
    raise exception 'Modelo de checklist não encontrado.' using errcode = 'P0002';
  end if;
  if not v_tpl.is_active then
    raise exception 'Este modelo está inativo.' using errcode = 'P0001';
  end if;

  select coalesce(max(position), 0) into v_base from public.inspection_items where inspection_id = p_inspection_id;
  insert into public.inspection_items (organization_id, inspection_id, position, description, criterion)
  select v_ins.organization_id, p_inspection_id, v_base + row_number() over (order by t.position, t.created_at), t.description, t.criterion
  from public.checklist_template_items t
  where t.template_id = p_template_id;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'O modelo não tem itens.' using errcode = 'P0001';
  end if;
  return v_count;
end;
$$;

revoke all on function public.apply_checklist_template(uuid, uuid) from public, anon;
grant execute on function public.apply_checklist_template(uuid, uuid) to authenticated;
