-- Correção: a função única lia new.recorded_at também na tabela de bebidas (que não tem esse campo)
-- e quebrava o registro de bebidas. Agora cada tabela tem sua função.
create or replace function public.care_fill_hydration_temp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.temp_c is null and new.recorded_at is not null then
    select w.temp_c into new.temp_c from public.care_weather_hours w
     where w.patient_id = new.patient_id
       and w.hour = to_char(new.recorded_at at time zone 'America/Rio_Branco', 'YYYY-MM-DD"T"HH24')
     limit 1;
  end if;
  return new;
end $$;

create or replace function public.care_fill_beverage_temp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.temp_c is null and new.consumed_at is not null then
    select w.temp_c into new.temp_c from public.care_weather_hours w
     where w.patient_id = new.patient_id
       and w.hour = to_char(new.consumed_at at time zone 'America/Rio_Branco', 'YYYY-MM-DD"T"HH24')
     limit 1;
  end if;
  return new;
end $$;

drop trigger if exists care_hydration_fill_temp on public.care_hydration;
create trigger care_hydration_fill_temp before insert or update of recorded_at on public.care_hydration
  for each row execute function public.care_fill_hydration_temp();
drop trigger if exists care_beverages_fill_temp on public.care_client_beverages;
create trigger care_beverages_fill_temp before insert or update of consumed_at on public.care_client_beverages
  for each row execute function public.care_fill_beverage_temp();
drop function if exists public.care_fill_intake_temp();
