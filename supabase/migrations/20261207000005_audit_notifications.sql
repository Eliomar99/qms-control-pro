-- =============================================================================
-- QMS CONTROL PRO — 0005 · Auditoria e notificações
-- audit_logs é append-only: ninguém (nem service_role) altera ou apaga registros.
-- =============================================================================

create table public.audit_logs (
  id              bigint generated always as identity primary key,
  -- Sem FK proposital: o registro sobrevive à exclusão da empresa/usuário.
  organization_id uuid,
  actor_id        uuid,
  actor_email     text,
  action          text not null check (action ~ '^[a-z_]+\.[a-z_]+$'),
  entity_type     text not null check (char_length(entity_type) <= 60),
  entity_id       text check (char_length(entity_id) <= 100),
  old_data        jsonb,
  new_data        jsonb,
  metadata        jsonb not null default '{}'::jsonb,
  ip_address      text check (char_length(ip_address) <= 64),
  user_agent      text check (char_length(user_agent) <= 500),
  created_at      timestamptz not null default now()
);
create index audit_logs_org_created_idx on public.audit_logs (organization_id, created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index audit_logs_org_action_idx on public.audit_logs (organization_id, action);

create or replace function private.protect_audit_logs()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'A trilha de auditoria é imutável.' using errcode = '42501';
end;
$$;

create trigger audit_logs_immutable
  before update or delete on public.audit_logs
  for each row execute function private.protect_audit_logs();

create trigger audit_logs_no_truncate
  before truncate on public.audit_logs
  for each statement execute function private.protect_audit_logs();

-- Contexto da requisição (IP / user-agent repassados pelo servidor Next.js).
create or replace function private.request_header(p_name text)
returns text
language sql
stable
set search_path = ''
as $$
  select nullif(current_setting('request.headers', true), '')::json ->> p_name;
$$;

-- Registro central de eventos de auditoria.
create or replace function private.write_audit_log(
  p_org uuid,
  p_action text,
  p_entity_type text,
  p_entity_id text,
  p_old jsonb default null,
  p_new jsonb default null,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ip text;
begin
  v_ip := coalesce(private.request_header('x-qms-client-ip'),
                   split_part(private.request_header('x-forwarded-for'), ',', 1));
  insert into public.audit_logs (organization_id, actor_id, actor_email, action, entity_type, entity_id,
                                 old_data, new_data, metadata, ip_address, user_agent)
  values (
    p_org,
    auth.uid(),
    nullif(auth.jwt() ->> 'email', ''),
    p_action,
    p_entity_type,
    p_entity_id,
    p_old,
    p_new,
    coalesce(p_metadata, '{}'::jsonb),
    left(nullif(btrim(v_ip), ''), 64),
    left(coalesce(private.request_header('x-qms-user-agent'), private.request_header('user-agent')), 500)
  );
end;
$$;

-- Trigger genérico: registra INSERT/UPDATE/DELETE com diff dos campos alterados.
-- TG_ARGV[0] = nome da entidade usado no código da ação (ex.: 'project').
create or replace function private.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_row jsonb;
  v_org uuid;
  v_action text;
  v_ignored text[] := array['updated_at', 'token_hash'];
begin
  if tg_op = 'INSERT' then
    v_new := to_jsonb(new) - v_ignored;
    v_row := v_new;
    v_action := tg_argv[0] || '.created';
  elsif tg_op = 'DELETE' then
    v_old := to_jsonb(old) - v_ignored;
    v_row := v_old;
    v_action := tg_argv[0] || '.deleted';
  else
    select jsonb_object_agg(o.key, o.value), jsonb_object_agg(o.key, n.value)
      into v_old, v_new
    from jsonb_each(to_jsonb(old) - v_ignored) o
    join jsonb_each(to_jsonb(new) - v_ignored) n on n.key = o.key
    where o.value is distinct from n.value;

    if v_new is null then
      return new;  -- nada relevante mudou
    end if;
    v_row := to_jsonb(new);
    v_action := tg_argv[0] || '.updated';
  end if;

  v_org := case when tg_table_name = 'organizations'
                then (v_row ->> 'id')::uuid
                else (v_row ->> 'organization_id')::uuid end;

  perform private.write_audit_log(v_org, v_action, tg_table_name, v_row ->> 'id', v_old, v_new, '{}'::jsonb);
  return coalesce(new, old);
end;
$$;

create trigger audit_organizations after insert or update or delete on public.organizations
  for each row execute function private.audit_row_change('organization');
create trigger audit_memberships after insert or update or delete on public.memberships
  for each row execute function private.audit_row_change('membership');
create trigger audit_subscriptions after insert or update or delete on public.subscriptions
  for each row execute function private.audit_row_change('subscription');
create trigger audit_invitations after insert or update or delete on public.invitations
  for each row execute function private.audit_row_change('invitation');
create trigger audit_projects after insert or update or delete on public.projects
  for each row execute function private.audit_row_change('project');
create trigger audit_documents after insert or update or delete on public.documents
  for each row execute function private.audit_row_change('document');
create trigger audit_document_revisions after insert or update or delete on public.document_revisions
  for each row execute function private.audit_row_change('document_revision');

-- -----------------------------------------------------------------------------
-- notifications
-- -----------------------------------------------------------------------------
create table public.notifications (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  type            text not null check (type ~ '^[a-z_]+\.[a-z_]+$'),
  title           text not null check (char_length(title) between 1 and 200),
  body            text check (char_length(body) <= 1000),
  link            text check (link ~ '^/[^/]' and char_length(link) <= 300),
  read_at         timestamptz,
  created_at      timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_user_unread_idx on public.notifications (user_id) where read_at is null;
create index notifications_org_idx on public.notifications (organization_id);

create or replace function private.notify(
  p_org uuid, p_user uuid, p_type text, p_title text, p_body text default null, p_link text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (organization_id, user_id, type, title, body, link)
  values (p_org, p_user, p_type, p_title, p_body, p_link);
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.audit_logs enable row level security;
alter table public.notifications enable row level security;

revoke all on public.audit_logs, public.notifications from anon, authenticated;
grant select on public.audit_logs to authenticated;          -- inserção apenas via funções internas
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy audit_logs_select on public.audit_logs
  for select to authenticated
  using (
    (organization_id is not null and private.has_permission(organization_id, 'audit.read'))
    or (organization_id is null and actor_id = (select auth.uid()))
  );

create policy notifications_select_own on public.notifications
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and (organization_id is null or private.is_org_member(organization_id))
  );

create policy notifications_update_own on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
