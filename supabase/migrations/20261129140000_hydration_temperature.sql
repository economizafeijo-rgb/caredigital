-- Temperatura (°C) da hora de cada registro de líquido (água e outras bebidas), para relacionar hidratação e clima.
alter table public.care_hydration
  add column if not exists temp_c numeric(4,1) check (temp_c is null or (temp_c between -10 and 60));
alter table public.care_client_beverages
  add column if not exists temp_c numeric(4,1) check (temp_c is null or (temp_c between -10 and 60));

-- O histórico de clima pode ser gravado por quem acompanha o paciente (antes só pelo dono da conta).
drop policy if exists care_weather_hours_select on public.care_weather_hours;
drop policy if exists care_weather_hours_insert on public.care_weather_hours;
drop policy if exists care_weather_hours_update on public.care_weather_hours;
create policy care_weather_hours_select on public.care_weather_hours for select to authenticated
  using (public.care_can_access_patient(patient_id, owner_id));
create policy care_weather_hours_insert on public.care_weather_hours for insert to authenticated
  with check (public.care_can_access_patient(patient_id, owner_id));
create policy care_weather_hours_update on public.care_weather_hours for update to authenticated
  using (public.care_can_access_patient(patient_id, owner_id))
  with check (public.care_can_access_patient(patient_id, owner_id));

-- Ao salvar um líquido (por qualquer tela ou função), preenche a temperatura da hora no horário do Acre.
create or replace function public.care_fill_intake_temp()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_at timestamptz;
begin
  if new.temp_c is not null then return new; end if;
  v_at := case when tg_table_name = 'care_hydration' then new.recorded_at else new.consumed_at end;
  if v_at is null then return new; end if;
  select w.temp_c into new.temp_c
    from public.care_weather_hours w
   where w.patient_id = new.patient_id
     and w.hour = to_char(v_at at time zone 'America/Rio_Branco', 'YYYY-MM-DD"T"HH24')
   limit 1;
  return new;
end $$;

drop trigger if exists care_hydration_fill_temp on public.care_hydration;
create trigger care_hydration_fill_temp before insert or update of recorded_at on public.care_hydration
  for each row execute function public.care_fill_intake_temp();
drop trigger if exists care_beverages_fill_temp on public.care_client_beverages;
create trigger care_beverages_fill_temp before insert or update of consumed_at on public.care_client_beverages
  for each row execute function public.care_fill_intake_temp();

-- Preenche os registros antigos que já têm temperatura guardada para a hora.
update public.care_hydration h set temp_c = w.temp_c
  from public.care_weather_hours w
 where h.temp_c is null and w.patient_id = h.patient_id
   and w.hour = to_char(h.recorded_at at time zone 'America/Rio_Branco', 'YYYY-MM-DD"T"HH24');
update public.care_client_beverages b set temp_c = w.temp_c
  from public.care_weather_hours w
 where b.temp_c is null and w.patient_id = b.patient_id
   and w.hour = to_char(b.consumed_at at time zone 'America/Rio_Branco', 'YYYY-MM-DD"T"HH24');
