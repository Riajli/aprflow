-- =====================================================================
-- APRFlow · 04 · Formulário de abertura de CAT
-- Rodar no Supabase: SQL Editor → colar tudo → Run.
-- Pode ser rodado de novo sempre que este arquivo mudar (só acrescenta
-- tabelas que faltam e recria as funções; os dados não são afetados).
--
-- Quem acessa o quê:
--   · O formulário público (cat.aprflow.com.br) NÃO fala com o banco.
--     Ele envia para a função de servidor "cat" (Edge Function), que usa
--     a chave de serviço e chama as funções cat_checar_limite,
--     cat_validar e cat_registrar.
--   · O painel CAT do APRFlow chama cat_listar, cat_obter, cat_status e
--     cat_novas com o token de login. Só o perfil administrador passa.
--   · Ver/baixar atestado e excluir passam pela função "cat", que confere
--     o administrador com cat_arquivos e cat_excluir.
-- =====================================================================

-- ---------- Tabelas ----------

create table if not exists public.cat_solicitacoes (
  id             uuid primary key default gen_random_uuid(),
  protocolo      text not null unique,
  ano            int  not null,
  sequencia      int  not null,
  status         text not null default 'nova' check (status in ('nova','em_analise','emitida')),
  dados          jsonb not null,
  arquivos       jsonb not null default '[]'::jsonb,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  unique (ano, sequencia)
);
create index if not exists cat_solicitacoes_data on public.cat_solicitacoes(criado_em desc);

create table if not exists public.cat_contador (
  ano     int primary key,
  ultimo  int not null default 0
);

-- Envios recentes por aparelho/rede (só o resumo criptográfico do IP, nunca o IP)
create table if not exists public.cat_envios (
  id       bigint generated always as identity primary key,
  ip_hash  text not null,
  quando   timestamptz not null default now()
);
create index if not exists cat_envios_ip on public.cat_envios(ip_hash, quando desc);

alter table public.cat_solicitacoes enable row level security;
alter table public.cat_contador     enable row level security;
alter table public.cat_envios       enable row level security;
revoke all on public.cat_solicitacoes, public.cat_contador, public.cat_envios from anon, authenticated;
revoke all on sequence public.cat_envios_id_seq from anon, authenticated;

-- ---------- Armazenamento dos atestados (bucket privado) ----------
-- Sem nenhuma política: só a função de servidor (chave de serviço) grava, lê e apaga.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cat-atestados', 'cat-atestados', false, 10485760,
        array['image/jpeg','image/png','image/heic','image/heif','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
                               allowed_mime_types = excluded.allowed_mime_types;

-- ---------- Internas ----------

-- Partes do corpo (tabela 13 do eSocial): texto mostrado no formulário → código
create or replace function public._cat_partes()
returns jsonb language sql immutable as $$ select '{
  "Crânio (inclusive encéfalo)": "753030000",
  "Ouvido (externo, médio, interno, audição e equilíbrio)": "753050000",
  "Olho (inclusive nervo ótico e visão)": "753070100",
  "Nariz (inclusive fossas nasais, seios da face e olfato)": "753070300",
  "Boca (inclusive lábios, dentes, língua, garganta e paladar)": "753070500",
  "Mandíbula (inclusive queixo)": "753070700",
  "Face (qualquer combinação das partes acima)": "753070800",
  "Cabeça (qualquer combinação das partes acima)": "753080000",
  "Cabeça, não especificado": "753090000",
  "Braço (entre o punho e o ombro)": "753510000",
  "Braço (acima do cotovelo)": "753510200",
  "Pescoço": "754000000",
  "Cotovelo": "755010400",
  "Antebraço (entre o punho e o cotovelo)": "755010600",
  "Punho": "755030000",
  "Mão (exceto punho ou dedos)": "755050000",
  "Dedo": "755070000",
  "Membros superiores": "755080000",
  "Membros superiores, não especificado": "755090000",
  "Ombro": "756020000",
  "Tórax (inclusive órgãos internos)": "756030000",
  "Dorso (inclusive músculos dorsais, coluna e medula espinhal)": "756040000",
  "Abdome (inclusive órgãos internos)": "756050000",
  "Quadris (inclusive pélvis, órgãos pélvicos e nádegas)": "756060000",
  "Tronco (qualquer combinação das partes acima)": "756070000",
  "Tronco, não especificado": "756090000",
  "Perna (entre o tornozelo e a pélvis)": "757010000",
  "Coxa": "757010200",
  "Joelho": "757010400",
  "Perna (do tornozelo, exclusive, ao joelho, exclusive)": "757010600",
  "Articulação do tornozelo": "757030000",
  "Pé (exceto artelhos)": "757050000",
  "Artelho": "757070000",
  "Membros inferiores (qualquer combinação das partes acima)": "757080000",
  "Membros inferiores, não especificado": "757090000",
  "Partes múltiplas (com mais de um membro importante)": "758000000",
  "Sistema e aparelhos motores": "758500000",
  "Aparelho circulatório": "758520000",
  "Aparelho respiratório": "758530000",
  "Sistema nervoso": "758540000",
  "Aparelho digestivo": "758550000",
  "Aparelho genito-urinário": "758560000",
  "Sistema musculoesquelético": "758570000",
  "Sistemas e aparelhos, não especificado": "758590000",
  "Localização da lesão, não especificada": "759000000"
}'::jsonb $$;

-- CNPJ numérico ou alfanumérico (novo formato a partir de julho de 2026)
create or replace function public._cat_cnpj_valido(p text)
returns boolean language plpgsql immutable as $$
declare c text := upper(regexp_replace(coalesce(p,''), '[^0-9A-Za-z]', '', 'g'));
        w1 int[] := array[5,4,3,2,9,8,7,6,5,4,3,2]; w2 int[] := array[6,5,4,3,2,9,8,7,6,5,4,3,2];
        s int; r int; i int; d1 int; d2 int;
begin
  if c !~ '^[0-9A-Z]{12}[0-9]{2}$' or c ~ '^(.)\1{13}$' then return false; end if;
  s := 0; for i in 1..12 loop s := s + (ascii(substr(c,i,1)) - 48) * w1[i]; end loop;
  r := s % 11; d1 := case when r < 2 then 0 else 11 - r end;
  s := 0; for i in 1..13 loop s := s + (ascii(substr(c,i,1)) - 48) * w2[i]; end loop;
  r := s % 11; d2 := case when r < 2 then 0 else 11 - r end;
  return d1 = substr(c,13,1)::int and d2 = substr(c,14,1)::int;
end $$;

-- Hoje no horário de Brasília
create or replace function public._cat_hoje()
returns date language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

-- Confere todos os campos obrigatórios. Devolve a lista de problemas (vazia = tudo certo).
create or replace function public._cat_problemas(d jsonb)
returns text[] language plpgsql stable as $$
declare
  p text[] := '{}';
  k text;
  v text;
  dt_ac date; dt_at date; dt_ob date;
  obrig text[] := array['resp','tel','email','cnpj','razao','nome','cpf','dtac','hrac','hrtrab','tipo','parte','lado',
                        'obito','pol','desc','cep','rua','num','bairro','cidade','uf','dtat','hrat','local'];
begin
  if d is null or jsonb_typeof(d) <> 'object' then return array['dados']; end if;
  foreach k in array obrig loop
    v := btrim(coalesce(d->>k, ''));
    if v = '' or length(v) > (case when k = 'desc' then 5000 else 300 end) then p := p || k; end if;
  end loop;

  if not 'tel'   = any(p) and length(regexp_replace(d->>'tel','\D','','g')) not between 10 and 11 then p := p || 'tel'::text; end if;
  if not 'email' = any(p) and d->>'email' !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then p := p || 'email'::text; end if;
  if not 'cnpj'  = any(p) and not public._cat_cnpj_valido(d->>'cnpj') then p := p || 'cnpj'::text; end if;
  if not 'cpf'   = any(p) and not public._cpf_valido(d->>'cpf') then p := p || 'cpf'::text; end if;
  if not 'hrac'  = any(p) and d->>'hrac'   !~ '^([01]\d|2[0-3]):[0-5]\d$' then p := p || 'hrac'::text; end if;
  if not 'hrat'  = any(p) and d->>'hrat'   !~ '^([01]\d|2[0-3]):[0-5]\d$' then p := p || 'hrat'::text; end if;
  if not 'hrtrab'= any(p) and d->>'hrtrab' !~ '^([01]\d|2[0-3]):[0-5]\d$' then p := p || 'hrtrab'::text; end if;
  if not 'tipo'  = any(p) and d->>'tipo' not in ('Acidente de trabalho','Doença do trabalho','Acidente de trajeto') then p := p || 'tipo'::text; end if;
  if not 'parte' = any(p) and not (public._cat_partes() ? (d->>'parte')) then p := p || 'parte'::text; end if;
  if not 'lado'  = any(p) and d->>'lado' not in ('Direito','Esquerdo','Ambos','Não aplicável') then p := p || 'lado'::text; end if;
  if not 'obito' = any(p) and d->>'obito' not in ('Sim','Não') then p := p || 'obito'::text; end if;
  if not 'pol'   = any(p) and d->>'pol'   not in ('Sim','Não') then p := p || 'pol'::text; end if;
  if not 'desc'  = any(p) and length(btrim(d->>'desc')) < 80 then p := p || 'desc'::text; end if;
  if not 'cep'   = any(p) and length(regexp_replace(d->>'cep','\D','','g')) <> 8 then p := p || 'cep'::text; end if;
  if not 'uf'    = any(p) and upper(d->>'uf') !~ '^[A-Z]{2}$' then p := p || 'uf'::text; end if;
  if coalesce((d->>'legivel')::boolean, false) is not true then p := p || 'legivel'::text; end if;
  if coalesce((d->>'priv')::boolean, false) is not true then p := p || 'priv'::text; end if;

  -- Datas coerentes
  begin dt_ac := (d->>'dtac')::date; exception when others then dt_ac := null; end;
  begin dt_at := (d->>'dtat')::date; exception when others then dt_at := null; end;
  if dt_ac is null or dt_ac > public._cat_hoje() then p := p || 'dtac'::text; end if;
  if dt_at is null or dt_at > public._cat_hoje() or (dt_ac is not null and dt_at < dt_ac) then p := p || 'dtat'::text; end if;
  if d->>'obito' = 'Sim' then
    begin dt_ob := (d->>'dtob')::date; exception when others then dt_ob := null; end;
    if dt_ob is null or dt_ob > public._cat_hoje() or (dt_ac is not null and dt_ob < dt_ac) then p := p || 'dtob'::text; end if;
  end if;

  return (select coalesce(array_agg(distinct x), '{}') from unnest(p) x);
end $$;

-- Só o administrador da plataforma
create or replace function public._cat_admin(p_token text)
returns public.usuarios language plpgsql security definer set search_path = public as $$
declare u public.usuarios := public._sessao(p_token);
begin
  if u.perfil <> 'admin' then
    raise exception 'SEM_PERMISSAO' using hint = 'Seu perfil não permite esta ação.';
  end if;
  return u;
end $$;

create or replace function public._cat_resumo(c public.cat_solicitacoes)
returns jsonb language sql stable as $$
  select jsonb_build_object('id', c.id, 'protocolo', c.protocolo, 'status', c.status,
    'criado_em', c.criado_em, 'atualizado_em', c.atualizado_em,
    'razao', c.dados->>'razao', 'cnpj', c.dados->>'cnpj', 'acidentado', c.dados->>'nome',
    'dtac', c.dados->>'dtac', 'tipo', c.dados->>'tipo', 'obito', c.dados->>'obito',
    'n_arquivos', jsonb_array_length(c.arquivos));
$$;

-- ---------- Usadas pela função de servidor (chave de serviço) ----------

-- Limite: 5 envios por hora por rede e 40 por dia no total
create or replace function public.cat_checar_limite(p_ip_hash text)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from cat_envios where quando < now() - interval '2 days';
  if (select count(*) from cat_envios where ip_hash = p_ip_hash and quando > now() - interval '1 hour') >= 5
     or (select count(*) from cat_envios where quando > now() - interval '1 day') >= 40 then
    raise exception 'LIMITE' using hint = 'Muitos envios em pouco tempo. Aguarde alguns minutos e tente de novo.';
  end if;
end $$;

create or replace function public.cat_validar(p_dados jsonb)
returns text[] language sql stable security definer set search_path = public as $$
  select public._cat_problemas(p_dados);
$$;

create or replace function public.cat_registrar(p_id uuid, p_dados jsonb, p_arquivos jsonb, p_ip_hash text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  prob text[] := public._cat_problemas(p_dados);
  a int := extract(year from (now() at time zone 'America/Sao_Paulo'))::int;
  n int; prot text; d jsonb;
begin
  if array_length(prob, 1) > 0 then
    raise exception 'DADOS_INVALIDOS' using hint = 'Confira os campos: ' || array_to_string(prob, ', ');
  end if;
  if jsonb_typeof(p_arquivos) <> 'array' or jsonb_array_length(p_arquivos) not between 1 and 4 then
    raise exception 'ANEXO_OBRIGATORIO' using hint = 'Anexe o atestado médico (de 1 a 4 arquivos).';
  end if;

  -- Guarda só os campos do formulário, já padronizados
  d := jsonb_build_object(
    'resp', btrim(p_dados->>'resp'), 'tel', btrim(p_dados->>'tel'), 'email', lower(btrim(p_dados->>'email')),
    'cnpj', upper(btrim(p_dados->>'cnpj')), 'razao', btrim(p_dados->>'razao'),
    'nome', btrim(p_dados->>'nome'), 'cpf', public._cpf_fmt(p_dados->>'cpf'),
    'dtac', p_dados->>'dtac', 'hrac', p_dados->>'hrac', 'hrtrab', p_dados->>'hrtrab', 'tipo', p_dados->>'tipo',
    'parte', p_dados->>'parte', 'parte_cod', public._cat_partes()->>(p_dados->>'parte'), 'lado', p_dados->>'lado',
    'obito', p_dados->>'obito', 'dtob', case when p_dados->>'obito' = 'Sim' then p_dados->>'dtob' end,
    'pol', p_dados->>'pol', 'desc', btrim(p_dados->>'desc'),
    'cep', btrim(p_dados->>'cep'), 'rua', btrim(p_dados->>'rua'), 'num', btrim(p_dados->>'num'),
    'bairro', btrim(p_dados->>'bairro'), 'cidade', btrim(p_dados->>'cidade'), 'uf', upper(btrim(p_dados->>'uf')),
    'dtat', p_dados->>'dtat', 'hrat', p_dados->>'hrat', 'local', btrim(p_dados->>'local'),
    'legivel', true, 'priv', true, 'aceite_em', now());

  insert into cat_contador(ano, ultimo) values (a, 1)
  on conflict (ano) do update set ultimo = cat_contador.ultimo + 1
  returning ultimo into n;
  prot := 'CAT-' || a || '-' || lpad(n::text, 4, '0');

  insert into cat_solicitacoes(id, protocolo, ano, sequencia, dados, arquivos)
  values (p_id, prot, a, n, d, p_arquivos);
  insert into cat_envios(ip_hash) values (p_ip_hash);
  insert into atividades(acao, detalhe) values ('cat_recebida', jsonb_build_object('protocolo', prot));

  return jsonb_build_object('id', p_id, 'protocolo', prot);
end $$;

-- Arquivos de uma solicitação (para os links temporários do atestado)
create or replace function public.cat_arquivos(p_token text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u public.usuarios := public._cat_admin(p_token); c public.cat_solicitacoes;
begin
  select * into c from cat_solicitacoes where id = p_id;
  if not found then raise exception 'CAT_NAO_ENCONTRADA' using hint = 'Solicitação não encontrada.'; end if;
  return jsonb_build_object('protocolo', c.protocolo, 'arquivos', c.arquivos);
end $$;

-- Exclusão definitiva: apaga o registro e devolve os arquivos para a função apagar do armazenamento
create or replace function public.cat_excluir(p_token text, p_id uuid, p_confirmacao text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u public.usuarios := public._cat_admin(p_token); c public.cat_solicitacoes;
begin
  if upper(btrim(coalesce(p_confirmacao,''))) <> 'EXCLUIR' then
    raise exception 'CONFIRMACAO_INVALIDA' using hint = 'Digite EXCLUIR para confirmar.';
  end if;
  delete from cat_solicitacoes where id = p_id returning * into c;
  if not found then raise exception 'CAT_NAO_ENCONTRADA' using hint = 'Solicitação não encontrada.'; end if;
  perform public._log(u, 'cat_excluida', null, null, jsonb_build_object('protocolo', c.protocolo));
  return jsonb_build_object('protocolo', c.protocolo, 'arquivos', c.arquivos);
end $$;

-- ---------- Painel CAT do APRFlow (token de login, só administrador) ----------

create or replace function public.cat_listar(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u public.usuarios := public._cat_admin(p_token);
begin
  return coalesce((select jsonb_agg(public._cat_resumo(c) order by c.criado_em desc) from cat_solicitacoes c), '[]'::jsonb);
end $$;

create or replace function public.cat_obter(p_token text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u public.usuarios := public._cat_admin(p_token); c public.cat_solicitacoes;
begin
  select * into c from cat_solicitacoes where id = p_id;
  if not found then raise exception 'CAT_NAO_ENCONTRADA' using hint = 'Solicitação não encontrada.'; end if;
  return public._cat_resumo(c) || jsonb_build_object('dados', c.dados,
    'arquivos', (select coalesce(jsonb_agg(jsonb_build_object('nome', a->>'nome', 'tipo', a->>'tipo', 'tamanho', a->'tamanho') order by i), '[]'::jsonb)
                   from jsonb_array_elements(c.arquivos) with ordinality t(a, i)));
end $$;

create or replace function public.cat_status(p_token text, p_id uuid, p_status text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u public.usuarios := public._cat_admin(p_token); c public.cat_solicitacoes;
begin
  if p_status not in ('nova','em_analise','emitida') then
    raise exception 'DADOS_INVALIDOS' using hint = 'Situação inválida.';
  end if;
  update cat_solicitacoes set status = p_status, atualizado_em = now() where id = p_id returning * into c;
  if not found then raise exception 'CAT_NAO_ENCONTRADA' using hint = 'Solicitação não encontrada.'; end if;
  perform public._log(u, 'cat_status', null, null, jsonb_build_object('protocolo', c.protocolo, 'status', p_status));
  return public._cat_resumo(c);
end $$;

-- Quantas solicitações novas (número no menu). Para quem não é administrador devolve 0, sem erro.
create or replace function public.cat_novas(p_token text)
returns int language plpgsql security definer set search_path = public as $$
declare u public.usuarios := public._sessao(p_token);
begin
  if u.perfil <> 'admin' then return 0; end if;
  return (select count(*) from cat_solicitacoes where status = 'nova');
end $$;

-- ---------- Permissões de execução ----------
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prokind = 'f' and (p.proname like 'cat\_%' or p.proname like '\_cat\_%') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

-- Painel (site do APRFlow, com token de login)
grant execute on function public.cat_listar(text)             to anon;
grant execute on function public.cat_obter(text, uuid)        to anon;
grant execute on function public.cat_status(text, uuid, text) to anon;
grant execute on function public.cat_novas(text)              to anon;
-- Função de servidor "cat" (chave de serviço)
grant execute on function public.cat_checar_limite(text)                  to service_role;
grant execute on function public.cat_validar(jsonb)                       to service_role;
grant execute on function public.cat_registrar(uuid, jsonb, jsonb, text)  to service_role;
grant execute on function public.cat_arquivos(text, uuid)                 to service_role;
grant execute on function public.cat_excluir(text, uuid, text)            to service_role;
