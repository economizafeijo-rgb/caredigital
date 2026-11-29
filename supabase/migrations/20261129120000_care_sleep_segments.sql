-- Sono extra do dia: "voltou a dormir" depois de acordar (soma na noite) e cochilos (sesta, após o almoço etc.).
create table if not exists public.care_sleep_segments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.care_patients(id) on delete cascade,
  owner_id uuid not null,
  recorded_by uuid not null default auth.uid(),
  kind text not null check (kind in ('back','nap')),
  sleep_date date not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  notes text check (notes is null or char_length(notes) <= 300),
  created_at timestamptz not null default now(),
  check (end_at > start_at and end_at - start_at <= interval '8 hours')
);
create index if not exists care_sleep_segments_patient_date_idx on public.care_sleep_segments(patient_id, sleep_date desc);
alter table public.care_sleep_segments enable row level security;
drop policy if exists sleep_segments_all on public.care_sleep_segments;
create policy sleep_segments_all on public.care_sleep_segments for all to authenticated
  using (public.care_can_access_patient(patient_id, owner_id))
  with check (public.care_can_access_patient(patient_id, owner_id));
