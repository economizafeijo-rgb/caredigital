-- Modo demonstração: links com código, sem senha, só leitura.
-- O administrador cria, prorroga e desativa os links. A conta demo@nextvita.life não grava nada.

create table if not exists public.care_demo_links (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{4,12}$'),
  label text not null default '' check (char_length(label) <= 80),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  session_minutes smallint not null default 20 check (session_minutes between 5 and 240),
  active boolean not null default true,
  opens integer not null default 0,
  last_open_at timestamptz
);
alter table public.care_demo_links enable row level security;
revoke all on public.care_demo_links from anon;
grant select, insert, update, delete on public.care_demo_links to authenticated;
drop policy if exists "platform admin manages demo links" on public.care_demo_links;
create policy "platform admin manages demo links" on public.care_demo_links
  for all to authenticated
  using (public.is_nextvita_platform_admin())
  with check (public.is_nextvita_platform_admin());

-- Controle de quando os dados de exemplo foram recriados (só a função do servidor usa).
create table if not exists public.care_demo_state (
  id smallint primary key default 1 check (id = 1),
  patient_id uuid,
  seeded_at timestamptz
);
alter table public.care_demo_state enable row level security;
revoke all on public.care_demo_state from anon, authenticated;

create or replace function public.care_is_demo_user()
returns boolean language sql stable security definer set search_path = public
as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) = 'demo@nextvita.life'; $$;
revoke all on function public.care_is_demo_user() from public, anon;
grant execute on function public.care_is_demo_user() to authenticated;

-- Somente leitura: em toda tabela com RLS, a conta de demonstração não insere, altera nem apaga.
do $$
declare r record;
begin
  for r in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
  loop
    execute format('drop policy if exists "demo somente leitura insert" on public.%I', r.relname);
    execute format('drop policy if exists "demo somente leitura update" on public.%I', r.relname);
    execute format('drop policy if exists "demo somente leitura delete" on public.%I', r.relname);
    execute format('create policy "demo somente leitura insert" on public.%I as restrictive for insert to authenticated with check (not public.care_is_demo_user())', r.relname);
    execute format('create policy "demo somente leitura update" on public.%I as restrictive for update to authenticated using (not public.care_is_demo_user())', r.relname);
    execute format('create policy "demo somente leitura delete" on public.%I as restrictive for delete to authenticated using (not public.care_is_demo_user())', r.relname);
  end loop;
end $$;
