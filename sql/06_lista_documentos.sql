-- =====================================================================
-- APRFlow · 06 · Detalhes da lista de Documentos
-- Rodar no Supabase: SQL Editor → colar tudo → Run. Uma vez basta; se
-- rodar de novo, o resultado é o mesmo.
--
-- Não cria nem altera tabelas e não mexe em nenhum documento.
-- 1) listar_documentos passa a enviar também o motivo da suspensão e se
--    o serviço encerrado foi concluído. O resto da resposta é igual.
-- 2) contar_documentos (nova): quantidade de documentos em cada filtro.
-- O acesso continua o mesmo: cada perfil só vê o que já via.
-- =====================================================================

create or replace function public.listar_documentos(p_token text, p_status text default null, p_busca text default null,
                                                   p_lixeira boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u public.usuarios := public._sessao(p_token); b text := '%' || coalesce(trim(p_busca),'') || '%';
begin
  if coalesce(p_lixeira,false) and u.perfil not in ('admin','gestor') then
    raise exception 'SEM_PERMISSAO' using hint = 'Seu perfil não acessa a lixeira.';
  end if;
  return coalesce((select jsonb_agg(x order by x->>'ordem' desc) from (
    select jsonb_build_object(
      'id', d.id, 'numero', d.numero, 'status', d.status, 'cliente_nome', c.nome,
      'empresa', d.dados#>>'{id,empresa}', 'local', d.dados#>>'{id,local}', 'servico', d.dados#>>'{id,servico}',
      'criado_em', d.criado_em, 'atualizado_em', d.atualizado_em, 'criado_por_nome', us.nome,
      'liberada_em', d.liberada_em, 'validade_fim', d.validade_fim, 'encerrada_em', d.encerrada_em,
      'excluido_em', d.excluido_em, 'excluido_por_nome', ex.nome,
      'apagar_em', d.excluido_em + interval '30 days',
      'criado_por', d.criado_por,
      'elab_assinado', coalesce(d.dados#>>'{lib,elaborador,ass}','') <> '',
      'susp_motivo', case when d.status = 'suspensa' and jsonb_typeof(d.dados->'suspensoes') = 'array'
                          then left(d.dados->'suspensoes'->-1->>'susp_motivo', 200) end,
      'enc_situacao', case when d.status = 'encerrada' then d.dados#>>'{enc,situacao}' end,
      'ordem', case when coalesce(p_lixeira,false) then d.excluido_em else d.criado_em end) x
    from documentos d join clientes c on c.id = d.cliente_id
         left join usuarios us on us.id = d.criado_por left join usuarios ex on ex.id = d.excluido_por
   where (u.perfil = 'admin' or d.cliente_id = u.cliente_id)
     and (case when coalesce(p_lixeira,false) then d.excluido_em is not null else d.excluido_em is null end)
     and (p_status is null or p_status = '' or d.status = p_status)
     and (coalesce(trim(p_busca),'') = '' or d.numero ilike b or c.nome ilike b
          or d.dados#>>'{id,servico}' ilike b or d.dados#>>'{id,local}' ilike b)
   order by d.criado_em desc
   limit 300) t), '[]'::jsonb);
end $$;

create or replace function public.contar_documentos(p_token text, p_busca text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u public.usuarios := public._sessao(p_token); b text := '%' || coalesce(trim(p_busca),'') || '%';
begin
  return (select jsonb_build_object('total', count(*),
      'rascunho',  count(*) filter (where d.status = 'rascunho'),
      'liberada',  count(*) filter (where d.status = 'liberada'),
      'suspensa',  count(*) filter (where d.status = 'suspensa'),
      'encerrada', count(*) filter (where d.status = 'encerrada'),
      'cancelada', count(*) filter (where d.status = 'cancelada'))
    from documentos d join clientes c on c.id = d.cliente_id
   where (u.perfil = 'admin' or d.cliente_id = u.cliente_id)
     and d.excluido_em is null
     and (coalesce(trim(p_busca),'') = '' or d.numero ilike b or c.nome ilike b
          or d.dados#>>'{id,servico}' ilike b or d.dados#>>'{id,local}' ilike b));
end $$;

revoke execute on function public.listar_documentos(text, text, text, boolean) from public, authenticated;
revoke execute on function public.contar_documentos(text, text)                from public, authenticated;
grant  execute on function public.listar_documentos(text, text, text, boolean) to anon;
grant  execute on function public.contar_documentos(text, text)                to anon;

-- Conferência: deve mostrar "ok"
select case when pg_get_functiondef('public.listar_documentos(text,text,text,boolean)'::regprocedure) like '%susp_motivo%'
             and has_function_privilege('anon', 'public.contar_documentos(text,text)', 'execute') then 'ok' else 'erro' end as resultado;
