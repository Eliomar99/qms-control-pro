-- =============================================================================
-- QMS CONTROL PRO — 0010 · Evidências (fotos e PDFs) e cota de armazenamento (Etapa 04)
--
-- * Evidências anexadas a RNCs, itens de inspeção e constatações de auditoria.
-- * Bucket privado "evidences": caminho <org>/<tipo>/<registro>/<uuid>/<arquivo>.
--   Tipos: nc | inspection-item | audit-finding. Sem UPDATE/DELETE no Storage:
--   o arquivo enviado é preservado mesmo que o vínculo seja removido.
-- * Anexar ou remover só enquanto o registro está aberto para edição
--   (RNC não encerrada, inspeção programada/em execução, auditoria em andamento).
-- * O arquivo é verificado NO BANCO (existe, foi enviado pelo usuário, MIME
--   coerente com a extensão); tamanho e tipo vêm do Storage.
-- * Cota do plano (plans.max_storage_mb) passa a ser aplicada a documentos e
--   evidências.
-- =============================================================================

-- Chaves compostas exigidas pelas FKs por empresa.
alter table public.inspection_items add constraint inspection_items_id_org_key unique (id, organization_id);
alter table public.audit_findings add constraint audit_findings_id_org_key unique (id, organization_id);

-- -----------------------------------------------------------------------------
-- Tipos aceitos (extensão → MIME). Espelhado em src/features/evidences/file-types.ts.
-- -----------------------------------------------------------------------------
create or replace function private.evidence_mime_for_ext(p_ext text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case lower(p_ext)
    when 'jpg'  then 'image/jpeg'
    when 'jpeg' then 'image/jpeg'
    when 'png'  then 'image/png'
    when 'webp' then 'image/webp'
    when 'pdf'  then 'application/pdf'
    else null
  end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evidences', 'evidences', false, 15 * 1024 * 1024,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- -----------------------------------------------------------------------------
-- Regras de acesso por tipo de registro (usadas pelo Storage e pela tabela)
-- -----------------------------------------------------------------------------
create or replace function private.evidence_can_read(p_org uuid, p_kind text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case p_kind
    when 'nc' then private.has_permission(p_org, 'ncs.read')
    when 'inspection-item' then private.has_permission(p_org, 'inspections.read')
    when 'audit-finding' then private.has_permission(p_org, 'quality_audits.read')
    else false
  end;
$$;

/** O registro existe na empresa, está aberto e o usuário pode alterá-lo. */
create or replace function private.evidence_parent_editable(p_org uuid, p_kind text, p_parent uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case p_kind
    when 'nc' then private.can_write(p_org, 'ncs.update') and exists (
      select 1 from public.non_conformities n
      where n.id = p_parent and n.organization_id = p_org and n.status not in ('closed', 'canceled'))
    when 'inspection-item' then private.can_write(p_org, 'inspections.manage') and exists (
      select 1 from public.inspection_items i join public.inspections s on s.id = i.inspection_id
      where i.id = p_parent and i.organization_id = p_org and s.status in ('scheduled', 'in_progress'))
    when 'audit-finding' then private.can_write(p_org, 'quality_audits.manage') and exists (
      select 1 from public.audit_findings f join public.quality_audits a on a.id = f.audit_id
      where f.id = p_parent and f.organization_id = p_org and a.status = 'in_progress')
    else false
  end;
$$;

grant execute on function private.evidence_can_read(uuid, text) to authenticated, service_role;
grant execute on function private.evidence_parent_editable(uuid, text, uuid) to authenticated, service_role;

create policy "evidences: leitura" on storage.objects
  for select to authenticated
  using (bucket_id = 'evidences'
         and private.evidence_can_read(private.storage_org(name), split_part(name, '/', 2)));

create policy "evidences: envio" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'evidences'
              and private.evidence_parent_editable(private.storage_org(name), split_part(name, '/', 2),
                                                   private.try_uuid(split_part(name, '/', 3))));

-- -----------------------------------------------------------------------------
-- Cota de armazenamento do plano
-- -----------------------------------------------------------------------------
create or replace function private.org_storage_used_bytes(p_org uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint
  from storage.objects o
  where o.bucket_id in ('documents', 'evidences')
    and private.storage_org(o.name) = p_org;
$$;

/** Recusa o registro se os arquivos da empresa (incluindo o recém-enviado) excederem a cota. */
create or replace function private.enforce_storage_quota(p_org uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max integer;
begin
  select p.max_storage_mb into v_max
  from public.subscriptions s join public.plans p on p.id = s.plan_id
  where s.organization_id = p_org;
  if v_max is not null and private.org_storage_used_bytes(p_org) > v_max::bigint * 1024 * 1024 then
    raise exception 'Limite de armazenamento do plano atingido (% MB).', v_max using errcode = 'P0001';
  end if;
end;
$$;

create or replace function private.document_revision_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.storage_path is not null then
    perform private.enforce_storage_quota(new.organization_id);
  end if;
  return new;
end;
$$;

create trigger document_revisions_storage_quota
  before insert on public.document_revisions
  for each row execute function private.document_revision_quota();

create or replace function public.get_storage_usage(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org uuid := p_org;
  v_max integer;
begin
  if v_org is null or not private.is_org_member(v_org) then
    raise exception 'Organização não encontrada.' using errcode = '42501';
  end if;
  select p.max_storage_mb into v_max
  from public.subscriptions s join public.plans p on p.id = s.plan_id
  where s.organization_id = v_org;
  return jsonb_build_object('used_bytes', private.org_storage_used_bytes(v_org), 'limit_mb', v_max);
end;
$$;
revoke all on function public.get_storage_usage(uuid) from public, anon;
grant execute on function public.get_storage_usage(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- evidence_files
-- -----------------------------------------------------------------------------
create table public.evidence_files (
  id                 uuid primary key default gen_random_uuid(),
  organization_id    uuid not null references public.organizations (id) on delete cascade,
  non_conformity_id  uuid,
  inspection_item_id uuid,
  audit_finding_id   uuid,
  storage_path       text not null unique check (char_length(storage_path) <= 400),
  file_name          text not null check (char_length(btrim(file_name)) between 1 and 200),
  -- Preenchidos pelo gatilho a partir do Storage (o cliente não informa).
  mime_type          text not null default '',
  file_size_bytes    bigint not null default 0 check (file_size_bytes > 0),
  checksum_sha256    text check (checksum_sha256 ~ '^[0-9a-f]{64}$'),
  caption            text check (char_length(caption) <= 300),
  uploaded_by        uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at         timestamptz not null default now(),
  check (num_nonnulls(non_conformity_id, inspection_item_id, audit_finding_id) = 1),
  foreign key (non_conformity_id, organization_id) references public.non_conformities (id, organization_id) on delete restrict,
  foreign key (inspection_item_id, organization_id) references public.inspection_items (id, organization_id) on delete cascade,
  foreign key (audit_finding_id, organization_id) references public.audit_findings (id, organization_id) on delete cascade
);
create index evidence_files_nc_idx on public.evidence_files (non_conformity_id, created_at) where non_conformity_id is not null;
create index evidence_files_item_idx on public.evidence_files (inspection_item_id, created_at) where inspection_item_id is not null;
create index evidence_files_finding_idx on public.evidence_files (audit_finding_id, created_at) where audit_finding_id is not null;

create or replace function private.evidence_kind(e public.evidence_files)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when e.non_conformity_id is not null then 'nc'
              when e.inspection_item_id is not null then 'inspection-item'
              else 'audit-finding' end;
$$;

create or replace function private.evidence_parent(e public.evidence_files)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select coalesce(e.non_conformity_id, e.inspection_item_id, e.audit_finding_id);
$$;

create or replace function private.validate_evidence_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text := private.evidence_kind(new);
  v_parent uuid := private.evidence_parent(new);
  v_obj record;
  v_mime text;
begin
  if auth.uid() is not null and not private.evidence_parent_editable(new.organization_id, v_kind, v_parent) then
    raise exception 'Este registro não aceita novas evidências (encerrado ou sem permissão).' using errcode = '42501';
  end if;

  if (select count(*) from public.evidence_files e
      where coalesce(e.non_conformity_id, e.inspection_item_id, e.audit_finding_id) = v_parent) >= 20 then
    raise exception 'Limite de 20 evidências por registro atingido.' using errcode = 'P0001';
  end if;

  if new.storage_path !~ ('^' || new.organization_id::text || '/' || v_kind || '/' || v_parent::text
                          || '/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,150}$') then
    raise exception 'Caminho de arquivo inválido para este registro.' using errcode = '23514';
  end if;

  v_mime := private.evidence_mime_for_ext(substring(new.storage_path from '\.([A-Za-z0-9]+)$'));
  if v_mime is null then
    raise exception 'Tipo de arquivo não permitido.' using errcode = '22023';
  end if;

  select o.owner_id, o.metadata into v_obj
  from storage.objects o
  where o.bucket_id = 'evidences' and o.name = new.storage_path;
  if not found then
    raise exception 'Arquivo não encontrado no armazenamento. Envie o arquivo novamente.' using errcode = 'P0002';
  end if;
  if auth.uid() is not null and v_obj.owner_id is distinct from auth.uid()::text then
    raise exception 'O arquivo informado não foi enviado por você.' using errcode = '42501';
  end if;
  if coalesce(v_obj.metadata ->> 'mimetype', '') <> v_mime then
    raise exception 'O conteúdo enviado não corresponde ao tipo do arquivo.' using errcode = '22023';
  end if;

  perform private.enforce_storage_quota(new.organization_id);

  new.mime_type := v_mime;
  new.file_size_bytes := (v_obj.metadata ->> 'size')::bigint;
  new.caption := nullif(btrim(new.caption), '');
  if auth.uid() is not null then
    new.uploaded_by := auth.uid();
  end if;
  return new;
end;
$$;

create trigger evidence_files_validate_insert
  before insert on public.evidence_files
  for each row execute function private.validate_evidence_insert();

create trigger audit_evidence_files after insert or delete on public.evidence_files
  for each row execute function private.audit_row_change('evidence_file');

alter table public.evidence_files enable row level security;
revoke all on public.evidence_files from anon, authenticated;
grant select, delete on public.evidence_files to authenticated;
grant insert (organization_id, non_conformity_id, inspection_item_id, audit_finding_id,
              storage_path, file_name, checksum_sha256, caption)
  on public.evidence_files to authenticated;

create policy evidence_files_select on public.evidence_files for select to authenticated
  using (private.evidence_can_read(organization_id, private.evidence_kind(evidence_files)));
create policy evidence_files_insert on public.evidence_files for insert to authenticated
  with check (private.evidence_parent_editable(organization_id, private.evidence_kind(evidence_files),
                                               private.evidence_parent(evidence_files)));
-- Remover o vínculo só com o registro aberto; o arquivo permanece no Storage.
create policy evidence_files_delete on public.evidence_files for delete to authenticated
  using (private.evidence_parent_editable(organization_id, private.evidence_kind(evidence_files),
                                          private.evidence_parent(evidence_files)));
