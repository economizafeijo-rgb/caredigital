-- Entrada na demonstração só com SQL (sem Edge Function).
-- care_demo_enter(código): confere o link, garante a conta demo@nextvita.life e o paciente de exemplo,
-- refaz os dados de exemplo quando têm mais de 20 min, troca a senha da conta por uma nova e a devolve
-- para o navegador entrar. A conta é somente leitura (políticas da migração anterior).

create or replace function public.care_demo_seed(p_patient uuid, p_owner uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  d int;
  today date := (now() at time zone 'America/Rio_Branco')::date;
  v_day date;
  i int;
  v_at timestamptz;
  bed timestamptz;
begin
  delete from public.care_hydration where patient_id = p_patient;
  delete from public.care_client_beverages where patient_id = p_patient;
  delete from public.care_urination_logs where patient_id = p_patient;
  delete from public.care_caffeine_logs where patient_id = p_patient;
  delete from public.care_lactose_logs where patient_id = p_patient;
  delete from public.care_sleep_logs where patient_id = p_patient;
  delete from public.care_heart_rate_sessions where patient_id = p_patient;
  delete from public.care_body_measurements where patient_id = p_patient;
  delete from public.care_activity_log where patient_id = p_patient;

  for d in 0..13 loop
    v_day := today - d;

    -- Água: 6 a 8 copos entre 7h e 21h
    for i in 0..7 loop
      v_at := (v_day + make_time(7 + i * 2, (d * 7 + i * 11) % 45, 0)) at time zone 'America/Rio_Branco';
      if v_at <= now() and (d + i) % 7 <> 3 then
        insert into public.care_hydration(owner_id, patient_id, amount_ml, recorded_at)
        values (p_owner, p_patient, (array[200,250,300,350,400])[1 + (d + i) % 5], v_at);
      end if;
    end loop;

    -- Bebidas: café da manhã e da tarde, suco e chá em dias alternados
    v_at := (v_day + time '08:05') at time zone 'America/Rio_Branco';
    if v_at <= now() then
      insert into public.care_client_beverages(owner_id, patient_id, recorded_by, kind, name, amount_ml, notes, consumed_at)
      values (p_owner, p_patient, p_user, 'cafe', 'Café coado', 150, 'Demonstração', v_at);
    end if;
    v_at := (v_day + time '14:40') at time zone 'America/Rio_Branco';
    if v_at <= now() then
      insert into public.care_client_beverages(owner_id, patient_id, recorded_by, kind, name, amount_ml, notes, consumed_at)
      values (p_owner, p_patient, p_user, 'cafe', 'Café expresso', 60, 'Demonstração', v_at);
    end if;
    if d % 2 = 0 then
      v_at := (v_day + time '10:30') at time zone 'America/Rio_Branco';
      if v_at <= now() then
        insert into public.care_client_beverages(owner_id, patient_id, recorded_by, kind, name, amount_ml, notes, consumed_at)
        values (p_owner, p_patient, p_user, 'suco', 'Suco de laranja', 300, 'Demonstração', v_at);
      end if;
      v_at := (v_day + time '21:10') at time zone 'America/Rio_Branco';
      if v_at <= now() then
        insert into public.care_client_beverages(owner_id, patient_id, recorded_by, kind, name, amount_ml, notes, consumed_at)
        values (p_owner, p_patient, p_user, 'cha', 'Chá de camomila', 200, 'Demonstração', v_at);
      end if;
    end if;

    -- Refeições
    v_at := (v_day + time '07:30') at time zone 'America/Rio_Branco';
    if v_at <= now() then
      insert into public.care_activity_log(owner_id, patient_id, task_id, category, event_type, scheduled_at, happened_at, recorded_at, actor_id, source, details)
      values (p_owner, p_patient, null, 'refeicao', 'logged', null, v_at, v_at, p_user, 'demonstracao',
        jsonb_build_object('kind','cafe_manha','title','Café da manhã','unscheduled',true,'description',
          (array['pão francês com ovo mexido e café com leite','tapioca com queijo e café','cuscuz com ovo e banana','iogurte com aveia e mamão'])[1 + d % 4]));
    end if;
    v_at := (v_day + time '12:15') at time zone 'America/Rio_Branco';
    if v_at <= now() then
      insert into public.care_activity_log(owner_id, patient_id, task_id, category, event_type, scheduled_at, happened_at, recorded_at, actor_id, source, details)
      values (p_owner, p_patient, null, 'refeicao', 'logged', null, v_at, v_at, p_user, 'demonstracao',
        jsonb_build_object('kind','almoco','title','Almoço','unscheduled',true,'description',
          (array['arroz, feijão, frango grelhado e salada','arroz, feijão, peixe assado e legumes','macarrão com carne moída e salada','arroz, feijão, bife acebolado e salada'])[1 + d % 4]));
    end if;
    if d % 3 <> 1 then
      v_at := (v_day + time '16:00') at time zone 'America/Rio_Branco';
      if v_at <= now() then
        insert into public.care_activity_log(owner_id, patient_id, task_id, category, event_type, scheduled_at, happened_at, recorded_at, actor_id, source, details)
        values (p_owner, p_patient, null, 'refeicao', 'logged', null, v_at, v_at, p_user, 'demonstracao',
          jsonb_build_object('kind','lanche','title','Lanche','unscheduled',true,'description',
            (array['banana com pasta de amendoim','pão integral com queijo branco','açaí com granola'])[1 + d % 3]));
      end if;
    end if;
    v_at := (v_day + time '19:30') at time zone 'America/Rio_Branco';
    if v_at <= now() then
      insert into public.care_activity_log(owner_id, patient_id, task_id, category, event_type, scheduled_at, happened_at, recorded_at, actor_id, source, details)
      values (p_owner, p_patient, null, 'refeicao', 'logged', null, v_at, v_at, p_user, 'demonstracao',
        jsonb_build_object('kind','jantar','title','Jantar','unscheduled',true,'description',
          (array['sopa de legumes com frango','omelete com salada','pato no tucupi com arroz','arroz, ovo frito e salada'])[1 + d % 4]));
    end if;

    -- Micção: 5 a 7 idas
    for i in 0..(4 + d % 3) loop
      v_at := (v_day + make_time(6 + (i * 16) / (5 + d % 3), (d * 13 + i * 17) % 50, 0)) at time zone 'America/Rio_Branco';
      if v_at <= now() then
        insert into public.care_urination_logs(owner_id, patient_id, at, volume, ml, notes)
        values (p_owner, p_patient, v_at, (array['pouco','moderado','moderado','muito'])[1 + (d + i) % 4],
          (array[180,220,250,300,350,400])[1 + (d * 3 + i) % 6], '');
      end if;
    end loop;

    -- Lactose: um sintoma leve de vez em quando
    if d % 5 = 2 then
      v_at := (v_day + time '09:10') at time zone 'America/Rio_Branco';
      if v_at <= now() then
        insert into public.care_lactose_logs(owner_id, patient_id, at, severity, symptoms, notes)
        values (p_owner, p_patient, v_at, 1, 'Inchaço', 'Depois do café com leite');
      end if;
    end if;

    -- Caminhada em dias alternados
    if d % 2 = 0 then
      v_at := (v_day + time '06:15') at time zone 'America/Rio_Branco';
      if v_at <= now() then
        insert into public.care_activity_log(owner_id, patient_id, task_id, category, event_type, scheduled_at, happened_at, recorded_at, actor_id, source, details)
        values (p_owner, p_patient, null, 'atividade', 'logged', null, v_at, v_at, p_user, 'demonstracao',
          jsonb_build_object('activity_type','caminhada','title','Caminhada','duration_minutes',(array[30,35,40,45])[1 + d % 4],
            'distance_km',(array[2.5,3,3.5])[1 + d % 3],'intensity','moderada','notes',''));
      end if;
    end if;

    -- Sono da noite anterior
    bed := ((v_day - 1) + make_time((array[22,22,23,23])[1 + d % 4], (array[0,15,30,45])[1 + d % 4], 0)) at time zone 'America/Rio_Branco';
    if bed + interval '7 hours' <= now() then
      insert into public.care_sleep_logs(patient_id, owner_id, recorded_by, sleep_date, bed_at, wake_at, quality, awakenings, source, notes)
      values (p_patient, p_owner, p_user, v_day, bed, bed + make_interval(mins => 390 + (d * 37) % 110),
        (array[3,4,4,5])[1 + d % 4], (array[0,1,1,2])[1 + d % 4], 'manual',
        'Ao acordar: ' || (array['Descansado','Muito descansado','Normal','Cansado'])[1 + d % 4])
      on conflict (patient_id, sleep_date) do nothing;
    end if;

    -- Peso a cada 3 dias
    if d % 3 = 0 then
      insert into public.care_body_measurements(patient_id, owner_id, recorded_by, recorded_on, weight_kg, height_cm)
      values (p_patient, p_owner, p_user, v_day, round((80.6 + d * 0.12)::numeric, 1), 175)
      on conflict (patient_id, recorded_on) do nothing;
    end if;

    -- Batimentos com sensor
    if d % 4 = 1 then
      v_at := (v_day + time '18:00') at time zone 'America/Rio_Branco';
      insert into public.care_heart_rate_sessions(patient_id, owner_id, recorded_by, device_name, started_at, ended_at, avg_bpm, min_bpm, max_bpm)
      values (p_patient, p_owner, p_user, 'Pulseira (demonstração)', v_at, v_at + interval '20 minutes', 74, 61, 112);
    end if;
  end loop;

  insert into public.care_demo_state(id, patient_id, seeded_at) values (1, p_patient, now())
  on conflict (id) do update set patient_id = excluded.patient_id, seeded_at = excluded.seeded_at;
end $$;
revoke all on function public.care_demo_seed(uuid, uuid, uuid) from public, anon, authenticated;

create or replace function public.care_demo_enter(p_code text, p_peek boolean default false)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_link public.care_demo_links%rowtype;
  v_email constant text := 'demo@nextvita.life';
  v_user uuid;
  v_owner uuid;
  v_patient uuid;
  v_pass text;
  v_seeded timestamptz;
begin
  select * into v_link from public.care_demo_links where code = v_code;
  if not found or not v_link.active then
    return jsonb_build_object('error', 'Código inválido ou desativado.');
  end if;
  if v_link.expires_at <= now() then
    return jsonb_build_object('error', 'Este link de demonstração expirou.');
  end if;
  if p_peek then
    return jsonb_build_object('ok', true, 'expires_at', v_link.expires_at, 'session_minutes', v_link.session_minutes);
  end if;

  select id into v_owner from auth.users where lower(email) = 'francdenisbr@gmail.com' limit 1;
  if v_owner is null then return jsonb_build_object('error', 'Conta do administrador não encontrada.'); end if;

  -- Senha nova a cada entrada: quem tiver uma antiga não entra mais sem um link válido.
  v_pass := encode(gen_random_bytes(18), 'base64');
  select id into v_user from auth.users where lower(email) = v_email limit 1;
  if v_user is null then
    v_user := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token)
    values ('00000000-0000-0000-0000-000000000000', v_user, 'authenticated', 'authenticated', v_email,
      crypt(v_pass, gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Visitante (demonstração)"}'::jsonb,
      now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_user, v_user::text,
      jsonb_build_object('sub', v_user::text, 'email', v_email, 'email_verified', true),
      'email', now(), now(), now());
  else
    update auth.users set encrypted_password = crypt(v_pass, gen_salt('bf')), updated_at = now(),
      email_confirmed_at = coalesce(email_confirmed_at, now()), banned_until = null
    where id = v_user;
  end if;

  select patient_id into v_patient from public.care_patient_access where user_id = v_user limit 1;
  if v_patient is null then
    insert into public.care_patients (owner_id, full_name, contact_email, license_plan, license_status,
      signup_source, birth_date, sex, height_cm, weight_kg, activity_level, care_goal, city, state, onboarding_completed_at)
    values (v_owner, 'Visitante NextVita', v_email, 'premium', 'gratuita', 'demonstracao', date '1988-06-15',
      'masculino', 175, 82, 'moderado', 'Ter mais saúde e disposição', 'Feijó', 'AC', now())
    returning id into v_patient;
    insert into public.care_patient_access (patient_id, owner_id, user_id) values (v_patient, v_owner, v_user);
  end if;

  select seeded_at into v_seeded from public.care_demo_state where id = 1;
  if v_seeded is null or v_seeded < now() - interval '20 minutes'
     or (v_seeded at time zone 'America/Rio_Branco')::date <> (now() at time zone 'America/Rio_Branco')::date then
    perform public.care_demo_seed(v_patient, v_owner, v_user);
  end if;

  update public.care_demo_links set opens = opens + 1, last_open_at = now() where id = v_link.id;
  return jsonb_build_object('email', v_email, 'password', v_pass,
    'session_minutes', v_link.session_minutes, 'expires_at', v_link.expires_at);
end $$;
revoke all on function public.care_demo_enter(text, boolean) from public;
grant execute on function public.care_demo_enter(text, boolean) to anon, authenticated;
