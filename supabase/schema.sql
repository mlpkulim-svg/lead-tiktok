-- Skema pangkalan data Funnel lead TikTok (Supabase / Postgres).
-- Jadual dikunci dengan RLS tanpa polisi: pelayar tidak boleh baca/tulis terus.
-- Pelayan Vercel memanggil fungsi app_* dengan SUPABASE_RPC_SECRET (sama dengan private.app_config).

create table if not exists public.leads (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.projects (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.rate_limits (key text primary key, hits int not null default 0, reset_at timestamptz not null);
alter table public.leads enable row level security;
alter table public.projects enable row level security;
alter table public.rate_limits enable row level security;
create table if not exists public.push_subs (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
alter table public.push_subs enable row level security;
create table if not exists public.agents (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
alter table public.agents enable row level security;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.app_config (id int primary key default 1 check (id = 1), rpc_secret text not null);
insert into private.app_config (id, rpc_secret) values (1, encode(extensions.gen_random_bytes(32), 'hex')) on conflict (id) do nothing;
-- Rahsia: select rpc_secret from private.app_config;  -> letak sebagai SUPABASE_RPC_SECRET di Vercel

create or replace function private.check_secret(p_secret text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_secret is null or p_secret <> (select rpc_secret from private.app_config where id = 1) then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
end $$;

create or replace function private.check_table(p_table text) returns void language plpgsql set search_path = '' as $$
begin
  if p_table not in ('leads', 'projects', 'push_subs', 'agents') then raise exception 'invalid table' using errcode = '22023'; end if;
end $$;

create or replace function public.app_list(p_secret text, p_table text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform private.check_secret(p_secret); perform private.check_table(p_table);
  execute format('select coalesce(jsonb_agg(data order by id), ''[]''::jsonb) from public.%I', p_table) into v;
  return v;
end $$;

create or replace function public.app_get(p_secret text, p_table text, p_id text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform private.check_secret(p_secret); perform private.check_table(p_table);
  execute format('select data from public.%I where id = $1', p_table) into v using p_id;
  return v;
end $$;

create or replace function public.app_put(p_secret text, p_table text, p_items jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_secret(p_secret); perform private.check_table(p_table);
  execute format('insert into public.%I (id, data, updated_at) select x->>''id'', x, now() from jsonb_array_elements($1) x where coalesce(x->>''id'', '''') <> ''''
    on conflict (id) do update set data = excluded.data, updated_at = now()', p_table) using p_items;
end $$;

create or replace function public.app_del(p_secret text, p_table text, p_id text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_secret(p_secret); perform private.check_table(p_table);
  execute format('delete from public.%I where id = $1', p_table) using p_id;
end $$;

create or replace function public.app_rate_limit(p_secret text, p_key text, p_max int, p_seconds int) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_hits int;
begin
  perform private.check_secret(p_secret);
  insert into public.rate_limits as r (key, hits, reset_at) values (p_key, 1, now() + make_interval(secs => p_seconds))
  on conflict (key) do update
    set hits = case when r.reset_at < now() then 1 else r.hits + 1 end,
        reset_at = case when r.reset_at < now() then now() + make_interval(secs => p_seconds) else r.reset_at end
  returning hits into v_hits;
  return v_hits <= p_max;
end $$;

revoke all on function private.check_secret(text) from public, anon, authenticated;
revoke all on function private.check_table(text) from public, anon, authenticated;
revoke all on function public.app_list(text, text) from public, authenticated;
revoke all on function public.app_get(text, text, text) from public, authenticated;
revoke all on function public.app_put(text, text, jsonb) from public, authenticated;
revoke all on function public.app_del(text, text, text) from public, authenticated;
revoke all on function public.app_rate_limit(text, text, int, int) from public, authenticated;
grant execute on function public.app_list(text, text) to anon;
grant execute on function public.app_get(text, text, text) to anon;
grant execute on function public.app_put(text, text, jsonb) to anon;
grant execute on function public.app_del(text, text, text) to anon;
grant execute on function public.app_rate_limit(text, text, int, int) to anon;
