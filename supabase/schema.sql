-- Skema pangkalan data Funnel lead TikTok (Supabase / Postgres).
-- Setiap lead & projek disimpan sebagai satu baris JSON. Hanya pelayan (service role) boleh akses.

create table if not exists public.leads (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.rate_limits (
  key text primary key,
  hits int not null default 0,
  reset_at timestamptz not null
);

-- Kunci semua jadual: tiada akses dari pelayar (anon/authenticated). API Vercel guna service role.
alter table public.leads enable row level security;
alter table public.projects enable row level security;
alter table public.rate_limits enable row level security;

-- Had permintaan atomik untuk borang awam.
create or replace function public.hit_rate_limit(p_key text, p_max int, p_seconds int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare v_hits int;
begin
  insert into rate_limits as r (key, hits, reset_at)
  values (p_key, 1, now() + make_interval(secs => p_seconds))
  on conflict (key) do update
    set hits = case when r.reset_at < now() then 1 else r.hits + 1 end,
        reset_at = case when r.reset_at < now() then now() + make_interval(secs => p_seconds) else r.reset_at end
  returning hits into v_hits;
  return v_hits <= p_max;
end;
$$;

revoke all on function public.hit_rate_limit(text, int, int) from public, anon, authenticated;
