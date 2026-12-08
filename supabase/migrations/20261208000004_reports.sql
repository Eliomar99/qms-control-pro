-- =============================================================================
-- QMS CONTROL PRO — 0011 · Relatórios em PDF (Etapa 04)
-- A exportação de um relatório é registrada na trilha de auditoria. A função
-- confere que o registro existe na empresa e que o usuário pode lê-lo.
-- =============================================================================

create or replace function public.log_report_generated(p_org uuid, p_entity text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_auth();
  v_code text;
  v_table text;
begin
  case p_entity
    when 'non_conformity' then
      if not private.has_permission(p_org, 'ncs.read') then raise exception 'Sem permissão.' using errcode = '42501'; end if;
      select code into v_code from public.non_conformities where id = p_id and organization_id = p_org;
      v_table := 'non_conformities';
    when 'inspection' then
      if not private.has_permission(p_org, 'inspections.read') then raise exception 'Sem permissão.' using errcode = '42501'; end if;
      select code into v_code from public.inspections where id = p_id and organization_id = p_org;
      v_table := 'inspections';
    when 'quality_audit' then
      if not private.has_permission(p_org, 'quality_audits.read') then raise exception 'Sem permissão.' using errcode = '42501'; end if;
      select code into v_code from public.quality_audits where id = p_id and organization_id = p_org;
      v_table := 'quality_audits';
    else
      raise exception 'Tipo de relatório inválido.' using errcode = '22023';
  end case;
  if v_code is null then
    raise exception 'Registro não encontrado.' using errcode = 'P0002';
  end if;
  perform private.write_audit_log(p_org, p_entity || '.report_generated', v_table, p_id::text, null, null,
                                  jsonb_build_object('code', v_code));
end;
$$;

revoke all on function public.log_report_generated(uuid, text, uuid) from public, anon;
grant execute on function public.log_report_generated(uuid, text, uuid) to authenticated;
