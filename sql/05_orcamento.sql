-- =====================================================================
-- APRFlow · 05 · Orçamento
-- Rodar no Supabase: SQL Editor → colar tudo → Run.
-- Pode ser rodado de novo sempre que este arquivo mudar, e deve ser
-- rodado de novo depois do 02_funcoes.sql (que refaz as permissões).
-- Os dados já cadastrados não são afetados.
--
-- O que fica no banco: as empresas que emitem o orçamento (só leitura
-- pelo site) e o catálogo de produtos e preços.
-- O que NÃO fica no banco: os orçamentos e os dados dos clientes. Eles
-- existem só na tela, até o PDF ser baixado.
--
-- Só o perfil administrador passa. As empresas e os preços são
-- cadastrados por um arquivo à parte, que não vai para o GitHub.
-- =====================================================================

-- ---------- Tabelas ----------

create table if not exists public.orc_empresas (
  id        uuid primary key default gen_random_uuid(),
  ordem     int  not null default 0,
  nome      text not null,
  cnpj      text not null unique,
  telefone  text not null default '',
  email     text not null default '',
  endereco  text not null default ''
);

create table if not exists public.orc_produtos (
  id             uuid primary key default gen_random_uuid(),
  ordem          int  not null default 0,
  nome           text not null,
  preco          numeric(12,2) not null check (preco > 0),
  texto          text not null default '',
  atualizado_em  timestamptz not null default now()
);

alter table public.orc_empresas enable row level security;
alter table public.orc_produtos enable row level security;
revoke all on public.orc_empresas, public.orc_produtos from anon, authenticated;

-- ---------- Funções ----------

-- Só o administrador da plataforma
create or replace function public._orc_admin(p_token text)
returns public.usuarios language plpgsql security definer set search_path = public as $$
declare u public.usuarios := public._sessao(p_token);
begin
  if u.perfil is distinct from 'admin' then
    raise exception 'SEM_PERMISSAO' using hint = 'Seu perfil não permite esta ação.';
  end if;
  return u;
end $$;

create or replace function public._orc_produto(p public.orc_produtos)
returns jsonb language sql stable as $$
  select jsonb_build_object('id', p.id, 'nome', p.nome, 'preco', p.preco, 'texto', p.texto);
$$;

-- Empresas e produtos para montar o orçamento
create or replace function public.orc_catalogo(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u public.usuarios := public._orc_admin(p_token);
begin
  return jsonb_build_object(
    'empresas', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome, 'cnpj', e.cnpj,
                   'tel', e.telefone, 'email', e.email, 'end', e.endereco) order by e.ordem, e.nome), '[]'::jsonb) from orc_empresas e),
    'produtos', (select coalesce(jsonb_agg(public._orc_produto(p) order by p.ordem, p.nome), '[]'::jsonb) from orc_produtos p));
end $$;

-- Inclui (p_id nulo) ou altera um produto
create or replace function public.orc_produto_salvar(p_token text, p_id uuid, p_nome text, p_preco numeric, p_texto text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u public.usuarios := public._orc_admin(p_token); p public.orc_produtos;
        n text := btrim(coalesce(p_nome,'')); t text := btrim(coalesce(p_texto,''));
begin
  if n = '' or length(n) > 200 then
    raise exception 'DADOS_INVALIDOS' using hint = 'Informe o nome do produto (até 200 caracteres).';
  end if;
  if p_preco is null or round(p_preco, 2) <= 0 or p_preco >= 1000000000 then
    raise exception 'DADOS_INVALIDOS' using hint = 'Informe um preço válido.';
  end if;
  if length(t) > 4000 then
    raise exception 'DADOS_INVALIDOS' using hint = 'O texto da atividade é longo demais (até 4.000 caracteres).';
  end if;
  if p_id is null then
    insert into orc_produtos(ordem, nome, preco, texto)
    values ((select coalesce(max(ordem), 0) + 1 from orc_produtos), n, round(p_preco, 2), t) returning * into p;
  else
    update orc_produtos set nome = n, preco = round(p_preco, 2), texto = t, atualizado_em = now()
     where id = p_id returning * into p;
    if not found then raise exception 'PRODUTO_NAO_ENCONTRADO' using hint = 'Este produto já foi excluído. Atualize a página.'; end if;
  end if;
  return public._orc_produto(p);
end $$;

create or replace function public.orc_produto_excluir(p_token text, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare u public.usuarios := public._orc_admin(p_token);
begin
  delete from orc_produtos where id = p_id;
end $$;

-- ---------- Permissões de execução ----------
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prokind = 'f' and (p.proname like 'orc\_%' or p.proname like '\_orc\_%') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
grant execute on function public.orc_catalogo(text)                                  to anon;
grant execute on function public.orc_produto_salvar(text, uuid, text, numeric, text) to anon;
grant execute on function public.orc_produto_excluir(text, uuid)                     to anon;
