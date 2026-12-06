-- Registrar dose tomada: quantas unidades (ex.: 2 comprimidos, 20 gotas) e de quê.
alter table public.care_client_medication_intakes
  add column if not exists quantity numeric(7,2) not null default 1,
  add column if not exists unit text;

alter table public.care_client_medication_intakes
  drop constraint if exists care_client_medication_intakes_quantity_check;
alter table public.care_client_medication_intakes
  add constraint care_client_medication_intakes_quantity_check check (quantity > 0 and quantity <= 1000);
