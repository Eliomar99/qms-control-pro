-- =============================================================================
-- QMS CONTROL PRO — 0007 · Storage
-- Convenção de caminho: <organization_id>/<...>. O primeiro segmento define o tenant.
-- Buckets privados: acesso somente via URL assinada após verificação de RLS.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('organization-logos', 'organization-logos', false, 2 * 1024 * 1024,
     array['image/png', 'image/jpeg', 'image/webp']),
  ('documents', 'documents', false, 50 * 1024 * 1024, null)
on conflict (id) do nothing;

create or replace function private.storage_org(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select private.try_uuid(split_part(p_name, '/', 1));
$$;
grant execute on function private.storage_org(text) to authenticated, service_role;

-- Logos
create policy "logos: membros leem" on storage.objects
  for select to authenticated
  using (bucket_id = 'organization-logos' and private.is_org_member(private.storage_org(name)));

create policy "logos: administradores enviam" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'organization-logos' and private.has_permission(private.storage_org(name), 'org.update'));

create policy "logos: administradores atualizam" on storage.objects
  for update to authenticated
  using (bucket_id = 'organization-logos' and private.has_permission(private.storage_org(name), 'org.update'))
  with check (bucket_id = 'organization-logos' and private.has_permission(private.storage_org(name), 'org.update'));

create policy "logos: administradores removem" on storage.objects
  for delete to authenticated
  using (bucket_id = 'organization-logos' and private.has_permission(private.storage_org(name), 'org.update'));

-- Documentos: leitura por permissão; inclusão por quem pode criar revisões.
-- Sem UPDATE/DELETE: arquivos de revisões são preservados.
create policy "documents: leitura" on storage.objects
  for select to authenticated
  using (bucket_id = 'documents' and private.has_permission(private.storage_org(name), 'documents.read'));

create policy "documents: envio" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documents' and private.can_write(private.storage_org(name), 'documents.update'));
