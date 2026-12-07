-- =============================================================================
-- QMS CONTROL PRO — 0006 · Operações de negócio (RPC)
-- Operações administrativas são SECURITY DEFINER com autorização explícita.
-- Nenhuma delas confia em parâmetros de identidade: o ator é sempre auth.uid().
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Helpers internos
-- -----------------------------------------------------------------------------
create or replace function private.require_auth()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Autenticação necessária.' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

create or replace function private.slugify(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select left(
    trim(both '-' from regexp_replace(
      lower(translate(btrim(coalesce(p_text, '')),
        'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
        'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN')),
      '[^a-z0-9]+', '-', 'g')),
    48);
$$;

create or replace function private.hash_token(p_token text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex');
$$;

-- Usuários ocupando licença: vínculos existentes + convites pendentes válidos.
create or replace function private.seats_in_use(p_org uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select (select count(*) from public.memberships m where m.organization_id = p_org)::int
       + (select count(*) from public.invitations i
          where i.organization_id = p_org and i.accepted_at is null
            and i.revoked_at is null and i.expires_at > now())::int;
$$;

create or replace function private.plan_max_users(p_org uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select p.max_users from public.subscriptions s join public.plans p on p.id = s.plan_id
  where s.organization_id = p_org;
$$;

-- Regras de hierarquia para gerenciar outro membro.
-- Retorna o vínculo alvo (bloqueado) se o ator puder gerenciá-lo; caso contrário, erro.
create or replace function private.authorize_member_management(p_membership_id uuid)
returns public.memberships
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_auth();
  v_target public.memberships;
  v_actor_role public.org_role;
begin
  select * into v_target from public.memberships where id = p_membership_id for update;
  if not found then
    raise exception 'Vínculo não encontrado.' using errcode = 'P0002';
  end if;

  if not private.has_permission(v_target.organization_id, 'members.manage') then
    raise exception 'Você não tem permissão para gerenciar usuários.' using errcode = '42501';
  end if;

  if v_target.user_id = v_uid then
    raise exception 'Você não pode alterar o seu próprio nível de acesso.' using errcode = '42501';
  end if;

  v_actor_role := private.current_org_role(v_target.organization_id);
  if v_actor_role <> 'owner' and private.role_rank(v_target.role) >= private.role_rank(v_actor_role) then
    raise exception 'Você só pode gerenciar usuários com perfil inferior ao seu.' using errcode = '42501';
  end if;

  return v_target;
end;
$$;

create or replace function private.other_active_owner_exists(p_org uuid, p_except_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships
    where organization_id = p_org and role = 'owner' and status = 'active' and user_id <> p_except_user
  );
$$;

-- -----------------------------------------------------------------------------
-- Empresas
-- -----------------------------------------------------------------------------
create or replace function public.create_organization(
  p_name text,
  p_segment public.organization_segment default 'other',
  p_legal_name text default null,
  p_tax_id text default null,
  p_email text default null,
  p_phone text default null,
  p_city text default null,
  p_state text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_auth();
  v_org uuid;
  v_base text;
  v_plan public.plans;
  v_tax_id text := nullif(upper(regexp_replace(coalesce(p_tax_id, ''), '[^A-Za-z0-9]', '', 'g')), '');
begin
  if (select count(*) from public.organizations where created_by = v_uid) >= 10 then
    raise exception 'Limite de empresas criadas por usuário atingido.' using errcode = 'P0001';
  end if;

  if v_tax_id is not null and not private.is_valid_cnpj(v_tax_id) then
    raise exception 'CNPJ inválido.' using errcode = '22023';
  end if;

  if v_tax_id is not null and exists (select 1 from public.organizations where tax_id = v_tax_id) then
    raise exception 'Já existe uma empresa cadastrada com este CNPJ.' using errcode = '23505';
  end if;

  select * into v_plan from public.plans where code = 'starter' and is_active;
  if not found then
    raise exception 'Plano inicial não configurado.' using errcode = 'P0001';
  end if;

  v_base := private.slugify(p_name);
  if char_length(v_base) < 3 then
    v_base := 'empresa';
  end if;

  insert into public.organizations (name, legal_name, slug, tax_id, segment, email, phone, city, state, created_by)
  values (
    btrim(p_name),
    nullif(btrim(p_legal_name), ''),
    v_base || '-' || encode(extensions.gen_random_bytes(3), 'hex'),
    v_tax_id,
    coalesce(p_segment, 'other'),
    nullif(lower(btrim(p_email)), ''),
    nullif(btrim(p_phone), ''),
    nullif(btrim(p_city), ''),
    nullif(upper(btrim(p_state)), ''),
    v_uid
  )
  returning id into v_org;

  insert into public.memberships (organization_id, user_id, role, status)
  values (v_org, v_uid, 'owner', 'active');

  insert into public.subscriptions (organization_id, plan_id, status, trial_ends_at, current_period_start, current_period_end)
  values (v_org, v_plan.id, 'trialing', now() + make_interval(days => v_plan.trial_days),
          now(), now() + make_interval(days => v_plan.trial_days));

  update public.profiles set last_organization_id = v_org where id = v_uid;

  return v_org;
end;
$$;

-- -----------------------------------------------------------------------------
-- Convites
-- -----------------------------------------------------------------------------
create or replace function public.create_invitation(p_org uuid, p_email text, p_role public.org_role)
returns table (invitation_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_auth();
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_actor_role public.org_role;
  v_token text;
  v_inv public.invitations;
  v_max integer;
  v_existing_user uuid;
  v_org_name text;
begin
  if not private.has_permission(p_org, 'members.invite') then
    raise exception 'Você não tem permissão para convidar usuários.' using errcode = '42501';
  end if;
  if not private.org_is_writable(p_org) then
    raise exception 'A assinatura da empresa não está ativa.' using errcode = '42501';
  end if;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 200 then
    raise exception 'E-mail inválido.' using errcode = '22023';
  end if;
  if p_role = 'owner' then
    raise exception 'Não é possível convidar diretamente como proprietário.' using errcode = '42501';
  end if;

  v_actor_role := private.current_org_role(p_org);
  if v_actor_role <> 'owner' and private.role_rank(p_role) >= private.role_rank(v_actor_role) then
    raise exception 'Você só pode convidar usuários com perfil inferior ao seu.' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.memberships m join public.profiles p on p.id = m.user_id
    where m.organization_id = p_org and lower(p.email) = v_email
  ) then
    raise exception 'Este usuário já faz parte da empresa.' using errcode = '23505';
  end if;

  -- Reenvio: o convite pendente anterior é revogado.
  update public.invitations i set revoked_at = now()
  where i.organization_id = p_org and i.email = v_email
    and i.accepted_at is null and i.revoked_at is null;

  v_max := private.plan_max_users(p_org);
  if v_max is not null and private.seats_in_use(p_org) >= v_max then
    raise exception 'Limite de usuários do plano atingido (%).', v_max using errcode = 'P0001';
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');

  insert into public.invitations (organization_id, email, role, token_hash, invited_by)
  values (p_org, v_email, p_role, private.hash_token(v_token), v_uid)
  returning * into v_inv;

  -- Se o convidado já tem conta, recebe uma notificação no sistema.
  select id into v_existing_user from public.profiles where lower(email) = v_email;
  if v_existing_user is not null then
    select name into v_org_name from public.organizations where id = p_org;
    perform private.notify(null, v_existing_user, 'invitation.received',
      'Convite para ' || v_org_name,
      'Você foi convidado para participar da empresa ' || v_org_name || '.',
      '/invite/' || v_token);
  end if;

  return query select v_inv.id, v_token, v_inv.expires_at;
end;
$$;

create or replace function public.revoke_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invitations;
begin
  perform private.require_auth();
  select * into v_inv from public.invitations where id = p_invitation_id for update;
  if not found or not private.has_permission(v_inv.organization_id, 'members.invite') then
    raise exception 'Convite não encontrado.' using errcode = 'P0002';
  end if;
  if v_inv.accepted_at is not null or v_inv.revoked_at is not null then
    raise exception 'Este convite não está mais pendente.' using errcode = 'P0001';
  end if;
  update public.invitations set revoked_at = now() where id = p_invitation_id;
end;
$$;

-- Pré-visualização pública (por token) — exibe apenas o necessário para o aceite.
create or replace function public.get_invitation_preview(p_token text)
returns table (organization_name text, email text, role public.org_role, expires_at timestamptz, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name, i.email, i.role, i.expires_at,
         case
           when i.revoked_at is not null then 'revoked'
           when i.accepted_at is not null then 'accepted'
           when i.expires_at <= now() then 'expired'
           else 'pending'
         end
  from public.invitations i
  join public.organizations o on o.id = i.organization_id
  where i.token_hash = private.hash_token(p_token);
$$;

create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_auth();
  v_inv public.invitations;
  v_email text;
  v_confirmed timestamptz;
  v_max integer;
  v_name text;
begin
  select lower(u.email), u.email_confirmed_at into v_email, v_confirmed from auth.users u where u.id = v_uid;

  select * into v_inv from public.invitations where token_hash = private.hash_token(p_token) for update;
  if not found then
    raise exception 'Convite inválido.' using errcode = 'P0002';
  end if;
  if v_inv.revoked_at is not null then
    raise exception 'Este convite foi revogado.' using errcode = 'P0001';
  end if;
  if v_inv.accepted_at is not null then
    raise exception 'Este convite já foi utilizado.' using errcode = 'P0001';
  end if;
  if v_inv.expires_at <= now() then
    raise exception 'Este convite expirou. Solicite um novo convite.' using errcode = 'P0001';
  end if;
  if v_inv.email <> v_email then
    raise exception 'Este convite foi enviado para outro e-mail.' using errcode = '42501';
  end if;
  if v_confirmed is null then
    raise exception 'Confirme seu e-mail antes de aceitar o convite.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.memberships where organization_id = v_inv.organization_id and user_id = v_uid) then
    v_max := private.plan_max_users(v_inv.organization_id);
    if v_max is not null and (select count(*) from public.memberships where organization_id = v_inv.organization_id) >= v_max then
      raise exception 'Limite de usuários do plano atingido.' using errcode = 'P0001';
    end if;

    insert into public.memberships (organization_id, user_id, role, status, invited_by)
    values (v_inv.organization_id, v_uid, v_inv.role, 'active', v_inv.invited_by);
  end if;

  update public.invitations set accepted_at = now(), accepted_by = v_uid where id = v_inv.id;
  update public.profiles set last_organization_id = v_inv.organization_id where id = v_uid;

  if v_inv.invited_by is not null and v_inv.invited_by <> v_uid then
    select coalesce(nullif(full_name, ''), email) into v_name from public.profiles where id = v_uid;
    perform private.notify(v_inv.organization_id, v_inv.invited_by, 'member.joined',
      'Novo usuário na empresa', v_name || ' aceitou o convite e entrou na empresa.', '/members');
  end if;

  return v_inv.organization_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Gestão de membros
-- -----------------------------------------------------------------------------
create or replace function public.update_member_role(p_membership_id uuid, p_role public.org_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.memberships := private.authorize_member_management(p_membership_id);
  v_actor_role public.org_role := private.current_org_role(v_target.organization_id);
begin
  if v_target.role = p_role then
    return;
  end if;
  if v_actor_role <> 'owner' and private.role_rank(p_role) >= private.role_rank(v_actor_role) then
    raise exception 'Você não pode atribuir um perfil igual ou superior ao seu.' using errcode = '42501';
  end if;
  if v_target.role = 'owner' and not private.other_active_owner_exists(v_target.organization_id, v_target.user_id) then
    raise exception 'A empresa precisa ter ao menos um proprietário ativo.' using errcode = 'P0001';
  end if;

  update public.memberships set role = p_role where id = p_membership_id;

  perform private.notify(v_target.organization_id, v_target.user_id, 'member.role_changed',
    'Seu perfil de acesso foi alterado', 'Novo perfil: ' || p_role::text || '.', '/dashboard');
end;
$$;

create or replace function public.set_member_status(p_membership_id uuid, p_status public.membership_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.memberships := private.authorize_member_management(p_membership_id);
begin
  if v_target.status = p_status then
    return;
  end if;
  if p_status = 'suspended' and v_target.role = 'owner'
     and not private.other_active_owner_exists(v_target.organization_id, v_target.user_id) then
    raise exception 'A empresa precisa ter ao menos um proprietário ativo.' using errcode = 'P0001';
  end if;
  update public.memberships set status = p_status where id = p_membership_id;
end;
$$;

create or replace function public.remove_member(p_membership_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.memberships := private.authorize_member_management(p_membership_id);
  v_org_name text;
begin
  if v_target.role = 'owner' and not private.other_active_owner_exists(v_target.organization_id, v_target.user_id) then
    raise exception 'A empresa precisa ter ao menos um proprietário ativo.' using errcode = 'P0001';
  end if;

  delete from public.memberships where id = p_membership_id;
  update public.profiles set last_organization_id = null
  where id = v_target.user_id and last_organization_id = v_target.organization_id;

  select name into v_org_name from public.organizations where id = v_target.organization_id;
  perform private.notify(null, v_target.user_id, 'member.removed',
    'Acesso removido', 'Seu acesso à empresa ' || v_org_name || ' foi removido.', '/select-organization');
end;
$$;

create or replace function public.leave_organization(p_org uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_auth();
  v_m public.memberships;
begin
  select * into v_m from public.memberships where organization_id = p_org and user_id = v_uid for update;
  if not found then
    raise exception 'Você não faz parte desta empresa.' using errcode = 'P0002';
  end if;
  if v_m.role = 'owner' and not private.other_active_owner_exists(p_org, v_uid) then
    raise exception 'Transfira a propriedade antes de sair da empresa.' using errcode = 'P0001';
  end if;
  delete from public.memberships where id = v_m.id;
  update public.profiles set last_organization_id = null where id = v_uid and last_organization_id = p_org;
end;
$$;

-- -----------------------------------------------------------------------------
-- Permissões do usuário atual
-- -----------------------------------------------------------------------------
create or replace function public.get_my_permissions(p_org uuid)
returns text[]
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(array_agg(rp.permission order by rp.permission), '{}')
  from public.memberships m
  join public.role_permissions rp on rp.role = m.role
  where m.organization_id = p_org and m.user_id = (select auth.uid()) and m.status = 'active';
$$;

-- -----------------------------------------------------------------------------
-- Fluxo de aprovação de documentos (preserva histórico)
-- -----------------------------------------------------------------------------
create or replace function public.submit_revision_for_review(p_revision_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rev public.document_revisions;
begin
  perform private.require_auth();
  select * into v_rev from public.document_revisions where id = p_revision_id for update;
  if not found or not private.has_permission(v_rev.organization_id, 'documents.read') then
    raise exception 'Revisão não encontrada.' using errcode = 'P0002';
  end if;
  if not private.can_write(v_rev.organization_id, 'documents.update') then
    raise exception 'Você não tem permissão para enviar revisões para análise.' using errcode = '42501';
  end if;
  if v_rev.status <> 'draft' then
    raise exception 'Somente revisões em rascunho podem ser enviadas para análise.' using errcode = 'P0001';
  end if;

  update public.document_revisions set status = 'in_review', submitted_at = now() where id = p_revision_id;
  update public.documents set status = 'in_review'
  where id = v_rev.document_id and current_revision_id is null and status <> 'obsolete';
end;
$$;

create or replace function public.review_document_revision(p_revision_id uuid, p_approve boolean, p_notes text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_auth();
  v_rev public.document_revisions;
begin
  select * into v_rev from public.document_revisions where id = p_revision_id for update;
  if not found or not private.has_permission(v_rev.organization_id, 'documents.read') then
    raise exception 'Revisão não encontrada.' using errcode = 'P0002';
  end if;
  if not private.can_write(v_rev.organization_id, 'documents.approve') then
    raise exception 'Você não tem permissão para aprovar documentos.' using errcode = '42501';
  end if;
  if v_rev.status <> 'in_review' then
    raise exception 'Somente revisões em análise podem ser aprovadas ou reprovadas.' using errcode = 'P0001';
  end if;
  if v_rev.created_by = v_uid then
    raise exception 'O autor da revisão não pode aprová-la (segregação de funções).' using errcode = '42501';
  end if;

  if p_approve then
    update public.document_revisions set status = 'superseded'
    where document_id = v_rev.document_id and status = 'approved';

    update public.document_revisions
    set status = 'approved', reviewed_by = v_uid, reviewed_at = now(), review_notes = nullif(btrim(p_notes), '')
    where id = p_revision_id;

    update public.documents set status = 'approved', current_revision_id = p_revision_id
    where id = v_rev.document_id;
  else
    update public.document_revisions
    set status = 'rejected', reviewed_by = v_uid, reviewed_at = now(), review_notes = nullif(btrim(p_notes), '')
    where id = p_revision_id;

    update public.documents set status = 'rejected'
    where id = v_rev.document_id and current_revision_id is null;
  end if;

  if v_rev.created_by is not null then
    perform private.notify(v_rev.organization_id, v_rev.created_by,
      case when p_approve then 'document.approved' else 'document.rejected' end,
      case when p_approve then 'Revisão aprovada' else 'Revisão reprovada' end,
      null, '/dashboard');
  end if;
end;
$$;

create or replace function public.set_document_obsolete(p_document_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doc public.documents;
begin
  perform private.require_auth();
  select * into v_doc from public.documents where id = p_document_id for update;
  if not found or not private.has_permission(v_doc.organization_id, 'documents.read') then
    raise exception 'Documento não encontrado.' using errcode = 'P0002';
  end if;
  if not private.can_write(v_doc.organization_id, 'documents.approve') then
    raise exception 'Você não tem permissão para tornar documentos obsoletos.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Informe o motivo da obsolescência.' using errcode = '22023';
  end if;
  update public.documents set status = 'obsolete' where id = p_document_id;
  perform private.write_audit_log(v_doc.organization_id, 'document.obsoleted', 'documents', p_document_id::text,
    null, null, jsonb_build_object('reason', btrim(p_reason)));
end;
$$;

-- -----------------------------------------------------------------------------
-- Dashboard executivo (SECURITY INVOKER: respeita RLS do usuário)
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
  v_result jsonb;
begin
  if not private.is_org_member(p_org) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;

  select timezone into v_tz from public.organizations where id = p_org;

  with
  months as (
    select generate_series(
      date_trunc('month', now() at time zone v_tz) - interval '5 months',
      date_trunc('month', now() at time zone v_tz),
      interval '1 month') as month
  ),
  docs as (
    select status, created_at from public.documents where organization_id = p_org
  ),
  approvals as (
    select reviewed_at from public.document_revisions
    where organization_id = p_org and status in ('approved', 'superseded') and reviewed_at is not null
  ),
  projs as (
    select status from public.projects where organization_id = p_org
  )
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
    -- Indicador geral (etapa 01): % de documentos vigentes aprovados.
    -- Será recomposto com RNCs, inspeções e auditorias nos próximos módulos.
    'quality_index',       (select case when count(*) filter (where status <> 'obsolete') = 0 then null
                                    else round(100.0 * count(*) filter (where status = 'approved')
                                               / count(*) filter (where status <> 'obsolete'), 1) end
                            from docs),
    'members_total',       (select count(*) from public.memberships where organization_id = p_org and status = 'active'),
    'generated_at',        now()
  ) into v_result;

  return v_result;
end;
$$;

-- -----------------------------------------------------------------------------
-- Busca global (SECURITY INVOKER: respeita RLS)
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
  (select 'member'::text, pr.id, coalesce(nullif(pr.full_name, ''), pr.email), pr.email, '/members'
     from public.memberships m join public.profiles pr on pr.id = m.user_id
    where m.organization_id = p_org and (pr.full_name ilike v_pattern or pr.email ilike v_pattern)
    order by pr.full_name limit 5);
end;
$$;

-- -----------------------------------------------------------------------------
-- Evento de auditoria emitido pela aplicação (ex.: troca de empresa ativa)
-- -----------------------------------------------------------------------------
create or replace function public.log_app_event(p_org uuid, p_action text, p_metadata jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_auth();
  if p_action not in ('session.organization_selected', 'session.signed_in', 'session.signed_out') then
    raise exception 'Evento não permitido.' using errcode = '22023';
  end if;
  if p_org is not null and not private.is_org_member(p_org) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  if pg_column_size(p_metadata) > 2048 then
    raise exception 'Metadados muito grandes.' using errcode = '22023';
  end if;
  perform private.write_audit_log(p_org, p_action, 'session', auth.uid()::text, null, null, coalesce(p_metadata, '{}'::jsonb));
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
    'public.create_organization(text, public.organization_segment, text, text, text, text, text, text)',
    'public.create_invitation(uuid, text, public.org_role)',
    'public.revoke_invitation(uuid)',
    'public.get_invitation_preview(text)',
    'public.accept_invitation(text)',
    'public.update_member_role(uuid, public.org_role)',
    'public.set_member_status(uuid, public.membership_status)',
    'public.remove_member(uuid)',
    'public.leave_organization(uuid)',
    'public.get_my_permissions(uuid)',
    'public.submit_revision_for_review(uuid)',
    'public.review_document_revision(uuid, boolean, text)',
    'public.set_document_obsolete(uuid, text)',
    'public.get_dashboard_metrics(uuid)',
    'public.global_search(uuid, text)',
    'public.log_app_event(uuid, text, jsonb)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end;
$$;

grant execute on function public.get_invitation_preview(text) to anon;

-- Funções internas: nunca executáveis diretamente por clientes.
revoke all on all functions in schema private from public, anon;
grant execute on function private.require_auth() to authenticated, service_role;
