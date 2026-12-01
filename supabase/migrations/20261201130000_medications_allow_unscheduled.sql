-- Permite medicamentos sem horário programado (uso avulso: só registra doses tomadas).
alter table public.care_client_medications
  drop constraint if exists care_client_medications_times_check;
alter table public.care_client_medications
  add constraint care_client_medications_times_check check (cardinality(times) between 0 and 8);
