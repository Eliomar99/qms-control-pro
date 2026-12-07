-- =============================================================================
-- QMS CONTROL PRO — 0001 · Fundação
-- Schemas, tipos enumerados e funções utilitárias.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- Schema privado: funções auxiliares de segurança NÃO expostas pelo PostgREST.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type public.org_role as enum ('owner', 'admin', 'quality_manager', 'editor', 'viewer');
create type public.membership_status as enum ('active', 'suspended');
create type public.organization_segment as enum ('construction', 'industry', 'engineering', 'energy', 'other');
create type public.subscription_status as enum ('trialing', 'active', 'past_due', 'canceled', 'incomplete');
create type public.project_status as enum ('planning', 'active', 'paused', 'completed', 'canceled');
create type public.document_status as enum ('draft', 'in_review', 'approved', 'rejected', 'obsolete');
create type public.revision_status as enum ('draft', 'in_review', 'approved', 'rejected', 'superseded');

-- -----------------------------------------------------------------------------
-- Utilitários
-- -----------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Converte texto em uuid sem lançar erro (usado em políticas do Storage).
create or replace function private.try_uuid(p_value text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p_value::uuid;
exception when others then
  return null;
end;
$$;

-- Hierarquia de papéis: quanto maior, mais privilégios.
create or replace function private.role_rank(p_role public.org_role)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_role
    when 'owner' then 100
    when 'admin' then 80
    when 'quality_manager' then 60
    when 'editor' then 40
    when 'viewer' then 20
  end;
$$;

grant execute on function private.try_uuid(text) to authenticated, service_role;
grant execute on function private.role_rank(public.org_role) to authenticated, service_role;

-- Validação de CNPJ (numérico e alfanumérico — IN RFB nº 2.229/2024, vigente desde 07/2026).
-- Formato normalizado: 12 caracteres [A-Z0-9] + 2 dígitos verificadores numéricos.
create or replace function private.is_valid_cnpj(p_cnpj text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := upper(p_cnpj);
  w1 int[] := array[5,4,3,2,9,8,7,6,5,4,3,2];
  w2 int[] := array[6,5,4,3,2,9,8,7,6,5,4,3,2];
  s int := 0;
  r int;
  d1 int;
  d2 int;
begin
  if v is null or v !~ '^[A-Z0-9]{12}[0-9]{2}$' or v ~ '^(.)\1{13}$' then
    return false;
  end if;
  for i in 1..12 loop
    s := s + (ascii(substr(v, i, 1)) - 48) * w1[i];
  end loop;
  r := s % 11;
  d1 := case when r < 2 then 0 else 11 - r end;
  s := 0;
  for i in 1..13 loop
    s := s + (case when i = 13 then d1 else ascii(substr(v, i, 1)) - 48 end) * w2[i];
  end loop;
  r := s % 11;
  d2 := case when r < 2 then 0 else 11 - r end;
  return substr(v, 13, 1)::int = d1 and substr(v, 14, 1)::int = d2;
end;
$$;

grant execute on function private.is_valid_cnpj(text) to authenticated, service_role;
