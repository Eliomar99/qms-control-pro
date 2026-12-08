-- =============================================================================
-- QMS CONTROL PRO — 0008 · Arquivos de revisão e fluxo documental (Etapa 02)
--
-- * O arquivo de uma revisão é verificado NO BANCO: o objeto precisa existir no
--   Storage, ter sido enviado pelo próprio usuário e estar na pasta do documento.
--   Tamanho e tipo são lidos do Storage (não confiamos no que o cliente informa).
-- * Somente um ciclo de revisão aberto (rascunho ou em análise) por documento.
-- * Revisões abertas podem ser canceladas (o registro permanece no histórico).
-- * Documentos obsoletos tornam-se somente leitura.
-- * Envio para análise exige arquivo anexado; aprovadores são notificados.
-- * Downloads de arquivos são registrados na trilha de auditoria.
-- =============================================================================

-- Novo estado de revisão: cancelada (rascunho ou análise interrompidos).
alter type public.revision_status add value if not exists 'canceled';

-- -----------------------------------------------------------------------------
-- Tipos de arquivo aceitos (extensão → MIME). Fonte única para banco e Storage.
-- -----------------------------------------------------------------------------
create or replace function private.document_mime_for_ext(p_ext text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case lower(p_ext)
    when 'pdf'  then 'application/pdf'
    when 'doc'  then 'application/msword'
    when 'docx' then 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    when 'xls'  then 'application/vnd.ms-excel'
    when 'xlsx' then 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    when 'ppt'  then 'application/vnd.ms-powerpoint'
    when 'pptx' then 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    when 'png'  then 'image/png'
    when 'jpg'  then 'image/jpeg'
    when 'jpeg' then 'image/jpeg'
    when 'webp' then 'image/webp'
    when 'dwg'  then 'image/vnd.dwg'
    when 'dxf'  then 'image/vnd.dxf'
    when 'zip'  then 'application/zip'
    else null
  end;
$$;

update storage.buckets
set file_size_limit = 50 * 1024 * 1024,
    allowed_mime_types = array[
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/png', 'image/jpeg', 'image/webp',
      'image/vnd.dwg', 'image/vnd.dxf',
      'application/zip'
    ]
where id = 'documents';

-- -----------------------------------------------------------------------------
-- Storage: o envio só é aceito na pasta de um documento existente da empresa.
-- Caminho: <organization_id>/<document_id>/<uuid>/<arquivo>
-- -----------------------------------------------------------------------------
drop policy if exists "documents: envio" on storage.objects;
create policy "documents: envio" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'documents'
    and private.can_write(private.storage_org(name), 'documents.update')
    and exists (
      select 1 from public.documents d
      where d.id = private.try_uuid(split_part(name, '/', 2))
        and d.organization_id = private.storage_org(name)
        and d.status <> 'obsolete'
    )
  );

-- -----------------------------------------------------------------------------
-- Revisões: regras de inclusão
-- -----------------------------------------------------------------------------
create unique index if not exists document_revisions_storage_path_key
  on public.document_revisions (storage_path) where storage_path is not null;

create index if not exists document_revisions_document_idx
  on public.document_revisions (document_id, revision_number desc);

create or replace function private.validate_revision_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doc public.documents;
  v_obj record;
  v_ext text;
  v_mime text;
begin
  select * into v_doc from public.documents where id = new.document_id;
  if found and v_doc.status = 'obsolete' then
    raise exception 'Documento obsoleto não aceita novas revisões.' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.document_revisions r
    where r.document_id = new.document_id and r.status in ('draft', 'in_review')
  ) then
    raise exception 'Já existe uma revisão em andamento para este documento. Conclua ou cancele-a antes de criar outra.'
      using errcode = 'P0001';
  end if;

  if new.storage_path is null then
    new.file_name := null;
    new.mime_type := null;
    new.file_size_bytes := null;
    new.checksum_sha256 := null;
    return new;
  end if;

  -- Pasta da empresa (verificada também pela CHECK constraint) e do documento.
  if new.storage_path !~ ('^' || new.organization_id::text || '/' || new.document_id::text
                          || '/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,150}$') then
    raise exception 'Caminho de arquivo inválido para este documento.' using errcode = '23514';
  end if;

  v_ext := lower(substring(new.storage_path from '\.([A-Za-z0-9]+)$'));
  v_mime := private.document_mime_for_ext(v_ext);
  if v_mime is null then
    raise exception 'Tipo de arquivo não permitido.' using errcode = '22023';
  end if;

  select o.owner_id, o.metadata into v_obj
  from storage.objects o
  where o.bucket_id = 'documents' and o.name = new.storage_path;
  if not found then
    raise exception 'Arquivo não encontrado no armazenamento. Envie o arquivo novamente.' using errcode = 'P0002';
  end if;
  if auth.uid() is not null and v_obj.owner_id is distinct from auth.uid()::text then
    raise exception 'O arquivo informado não foi enviado por você.' using errcode = '42501';
  end if;
  if coalesce(v_obj.metadata ->> 'mimetype', '') <> v_mime then
    raise exception 'O conteúdo enviado não corresponde ao tipo do arquivo.' using errcode = '22023';
  end if;

  -- Metadados confiáveis vêm do Storage, não do cliente.
  new.mime_type := v_mime;
  new.file_size_bytes := (v_obj.metadata ->> 'size')::bigint;
  new.file_name := coalesce(nullif(btrim(new.file_name), ''), split_part(new.storage_path, '/', 4));
  return new;
end;
$$;

create trigger document_revisions_validate_insert
  before insert on public.document_revisions
  for each row execute function private.validate_revision_insert();

-- -----------------------------------------------------------------------------
-- Documentos obsoletos são somente leitura (dados cadastrais).
-- -----------------------------------------------------------------------------
create or replace function private.protect_obsolete_document()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'obsolete' and (
       new.code is distinct from old.code or new.title is distinct from old.title
       or new.description is distinct from old.description or new.document_type is distinct from old.document_type
       or new.project_id is distinct from old.project_id or new.status is distinct from old.status
       or new.current_revision_id is distinct from old.current_revision_id) then
    raise exception 'Documento obsoleto não pode ser alterado.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger documents_protect_obsolete
  before update on public.documents
  for each row execute function private.protect_obsolete_document();

-- -----------------------------------------------------------------------------
-- Fluxo de aprovação (substitui as versões da 0006)
-- -----------------------------------------------------------------------------
create or replace function public.submit_revision_for_review(p_revision_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_auth();
  v_rev public.document_revisions;
  v_doc public.documents;
  v_approver uuid;
begin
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
  if v_rev.storage_path is null then
    raise exception 'Anexe o arquivo da revisão antes de enviá-la para análise.' using errcode = 'P0001';
  end if;
  select * into v_doc from public.documents where id = v_rev.document_id;
  if v_doc.status = 'obsolete' then
    raise exception 'Documento obsoleto não aceita revisões.' using errcode = 'P0001';
  end if;

  update public.document_revisions set status = 'in_review', submitted_at = now() where id = p_revision_id;
  update public.documents set status = 'in_review'
  where id = v_rev.document_id and current_revision_id is null;

  -- Notifica quem pode aprovar (exceto o autor, que não pode aprovar a própria revisão).
  for v_approver in
    select m.user_id
    from public.memberships m
    join public.role_permissions rp on rp.role = m.role and rp.permission = 'documents.approve'
    where m.organization_id = v_rev.organization_id and m.status = 'active'
      and m.user_id is distinct from v_rev.created_by and m.user_id <> v_uid
  loop
    perform private.notify(v_rev.organization_id, v_approver, 'document.review_requested',
      'Revisão aguardando aprovação',
      left(v_doc.code || ' · ' || v_doc.title || ' — Rev. ' || lpad(v_rev.revision_number::text, 2, '0'), 300),
      '/documents/' || v_rev.document_id::text);
  end loop;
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
  v_doc public.documents;
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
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
  if not p_approve and v_notes is null then
    raise exception 'Informe o motivo da reprovação.' using errcode = '22023';
  end if;
  if char_length(coalesce(v_notes, '')) > 2000 then
    raise exception 'O parecer deve ter no máximo 2000 caracteres.' using errcode = '22023';
  end if;
  select * into v_doc from public.documents where id = v_rev.document_id for update;
  if v_doc.status = 'obsolete' then
    raise exception 'Documento obsoleto não aceita revisões.' using errcode = 'P0001';
  end if;

  if p_approve then
    update public.document_revisions set status = 'superseded'
    where document_id = v_rev.document_id and status = 'approved';

    update public.document_revisions
    set status = 'approved', reviewed_by = v_uid, reviewed_at = now(), review_notes = v_notes
    where id = p_revision_id;

    update public.documents set status = 'approved', current_revision_id = p_revision_id
    where id = v_rev.document_id;
  else
    update public.document_revisions
    set status = 'rejected', reviewed_by = v_uid, reviewed_at = now(), review_notes = v_notes
    where id = p_revision_id;

    update public.documents set status = 'rejected'
    where id = v_rev.document_id and current_revision_id is null;
  end if;

  if v_rev.created_by is not null then
    perform private.notify(v_rev.organization_id, v_rev.created_by,
      case when p_approve then 'document.approved' else 'document.rejected' end,
      case when p_approve then 'Revisão aprovada' else 'Revisão reprovada' end,
      left(v_doc.code || ' · ' || v_doc.title || ' — Rev. ' || lpad(v_rev.revision_number::text, 2, '0'), 300),
      '/documents/' || v_rev.document_id::text);
  end if;
end;
$$;

-- Cancela uma revisão aberta. Permitido ao autor (com documents.update) ou a quem aprova.
create or replace function public.cancel_document_revision(p_revision_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_auth();
  v_rev public.document_revisions;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  select * into v_rev from public.document_revisions where id = p_revision_id for update;
  if not found or not private.has_permission(v_rev.organization_id, 'documents.read') then
    raise exception 'Revisão não encontrada.' using errcode = 'P0002';
  end if;
  if not (
    private.can_write(v_rev.organization_id, 'documents.approve')
    or (v_rev.created_by = v_uid and private.can_write(v_rev.organization_id, 'documents.update'))
  ) then
    raise exception 'Somente o autor da revisão ou um aprovador pode cancelá-la.' using errcode = '42501';
  end if;
  if v_rev.status not in ('draft', 'in_review') then
    raise exception 'Somente revisões em rascunho ou em análise podem ser canceladas.' using errcode = 'P0001';
  end if;
  if char_length(v_reason) < 3 or char_length(v_reason) > 2000 then
    raise exception 'Informe o motivo do cancelamento (3 a 2000 caracteres).' using errcode = '22023';
  end if;

  update public.document_revisions
  set status = 'canceled', reviewed_by = v_uid, reviewed_at = now(), review_notes = v_reason
  where id = p_revision_id;

  -- Sem revisão vigente, o documento volta a ser rascunho.
  update public.documents set status = 'draft'
  where id = v_rev.document_id and current_revision_id is null and status in ('in_review', 'rejected');
end;
$$;

-- Registra o download de um arquivo antes de a aplicação emitir a URL assinada.
create or replace function public.log_document_download(p_revision_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rev public.document_revisions;
begin
  perform private.require_auth();
  select * into v_rev from public.document_revisions where id = p_revision_id;
  if not found or not private.has_permission(v_rev.organization_id, 'documents.read') then
    raise exception 'Revisão não encontrada.' using errcode = 'P0002';
  end if;
  if v_rev.storage_path is null then
    raise exception 'Esta revisão não possui arquivo.' using errcode = 'P0002';
  end if;
  perform private.write_audit_log(v_rev.organization_id, 'document_revision.downloaded', 'document_revisions',
    v_rev.id::text, null, null,
    jsonb_build_object('document_id', v_rev.document_id, 'revision_number', v_rev.revision_number,
                       'file_name', v_rev.file_name));
end;
$$;

revoke all on function public.cancel_document_revision(uuid, text) from public, anon;
revoke all on function public.log_document_download(uuid) from public, anon;
revoke all on function public.submit_revision_for_review(uuid) from public, anon;
revoke all on function public.review_document_revision(uuid, boolean, text) from public, anon;
grant execute on function public.cancel_document_revision(uuid, text) to authenticated, service_role;
grant execute on function public.log_document_download(uuid) to authenticated, service_role;
grant execute on function public.submit_revision_for_review(uuid) to authenticated, service_role;
grant execute on function public.review_document_revision(uuid, boolean, text) to authenticated, service_role;

revoke all on all functions in schema private from public, anon;
grant execute on function private.document_mime_for_ext(text) to authenticated, service_role;
