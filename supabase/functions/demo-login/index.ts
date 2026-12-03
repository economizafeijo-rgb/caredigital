// Entrada no modo demonstração por código, sem senha.
// Confere o link, garante a conta demo@nextvita.life com um paciente de exemplo,
// recria os dados de exemplo quando estão velhos (mais de 20 min ou de outro dia)
// e devolve um token de acesso único (magic link) para o navegador abrir a sessão.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";

const DEMO_EMAIL = "demo@nextvita.life";
const ADMIN_EMAIL = "francdenisbr@gmail.com";
const RESEED_MINUTES = 20;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Horário do Acre (UTC−5): dia d (0 = hoje, 1 = ontem…) às hh:mm.
function acre(d: number, hh: number, mm = 0) {
  const now = new Date(Date.now() - 5 * 3_600_000);
  const base = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - d, hh + 5, mm);
  return new Date(base);
}
const acreDate = (d: number) => acre(d, 12).toISOString().slice(0, 10);
let seed = 7;
const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

async function findUser(admin: SupabaseClient, email: string) {
  for (let page = 1; page <= 20; page++) {
    const { data } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    const u = data?.users.find((x) => x.email?.toLowerCase() === email);
    if (u) return u;
    if (!data || data.users.length < 200) break;
  }
  return null;
}

async function ensureDemo(admin: SupabaseClient) {
  let user = await findUser(admin, DEMO_EMAIL);
  if (!user) {
    const r = await admin.auth.admin.createUser({
      email: DEMO_EMAIL,
      email_confirm: true,
      password: crypto.randomUUID() + crypto.randomUUID(),
      user_metadata: { full_name: "Visitante (demonstração)" },
    });
    if (r.error) throw r.error;
    user = r.data.user;
  }
  const owner = await findUser(admin, ADMIN_EMAIL);
  if (!owner) throw new Error("Conta do administrador não encontrada");
  const { data: access } = await admin
    .from("care_patient_access")
    .select("patient_id")
    .eq("user_id", user.id)
    .limit(1);
  let patientId = access?.[0]?.patient_id as string | undefined;
  if (!patientId) {
    const p = await admin
      .from("care_patients")
      .insert({
        owner_id: owner.id,
        full_name: "Visitante NextVita",
        contact_email: DEMO_EMAIL,
        license_plan: "premium",
        license_status: "gratuita",
        signup_source: "demonstracao",
        birth_date: "1988-06-15",
        sex: "masculino",
        height_cm: 175,
        weight_kg: 82,
        activity_level: "moderado",
        care_goal: "Ter mais saúde e disposição",
        city: "Feijó",
        state: "AC",
        onboarding_completed_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (p.error) throw p.error;
    patientId = p.data.id as string;
    const a = await admin
      .from("care_patient_access")
      .insert({ patient_id: patientId, owner_id: owner.id, user_id: user.id });
    if (a.error) throw a.error;
  }
  return { user, ownerId: owner.id, patientId };
}

async function reseed(admin: SupabaseClient, patientId: string, ownerId: string, userId: string) {
  const { data: st } = await admin.from("care_demo_state").select("seeded_at").eq("id", 1).maybeSingle();
  const last = st?.seeded_at ? Date.parse(st.seeded_at) : 0;
  const sameDay = last && new Date(last - 5 * 3_600_000).toISOString().slice(0, 10) === acreDate(0);
  if (sameDay && Date.now() - last < RESEED_MINUTES * 60_000) return;

  const tables = [
    "care_hydration",
    "care_client_beverages",
    "care_urination_logs",
    "care_caffeine_logs",
    "care_lactose_logs",
    "care_sleep_logs",
    "care_heart_rate_sessions",
    "care_body_measurements",
    "care_activity_log",
  ];
  for (const t of tables) await admin.from(t).delete().eq("patient_id", patientId);

  seed = 7;
  const now = Date.now();
  const past = (d: Date) => d.getTime() <= now;
  const base = { owner_id: ownerId, patient_id: patientId };
  const hydration: unknown[] = [], bev: unknown[] = [], urine: unknown[] = [], lac: unknown[] = [];
  const sleep: unknown[] = [], hr: unknown[] = [], body: unknown[] = [], log: unknown[] = [];
  const meals = [
    [7, 30, "cafe_manha", "Café da manhã", ["pão francês com ovo mexido e café com leite", "tapioca com queijo e café", "cuscuz com ovo e banana", "iogurte com aveia e mamão"]],
    [12, 15, "almoco", "Almoço", ["arroz, feijão, frango grelhado e salada", "arroz, feijão, peixe assado e legumes", "macarrão com carne moída e salada", "arroz, feijão, bife acebolado e salada"]],
    [16, 0, "lanche", "Lanche", ["banana com pasta de amendoim", "pão integral com queijo branco", "açaí com granola"]],
    [19, 30, "jantar", "Jantar", ["sopa de legumes com frango", "omelete com salada", "pato no tucupi com arroz", "arroz, ovo frito e salada"]],
  ] as const;

  for (let d = 13; d >= 0; d--) {
    for (let i = 0; i < 8; i++) {
      const at = acre(d, 7 + i * 2, Math.floor(rnd() * 40));
      if (past(at) && rnd() > 0.15)
        hydration.push({ ...base, amount_ml: pick([200, 250, 300, 350, 400]), recorded_at: at.toISOString() });
    }
    for (const [h, m, name, kind, ml] of [
      [8, 0, "Café coado", "cafe", 150],
      [14, 30, "Café expresso", "cafe", 60],
      [10, 30, "Suco de laranja", "suco", 300],
      [21, 0, "Chá de camomila", "cha", 200],
    ] as const) {
      const at = acre(d, h, m + Math.floor(rnd() * 20));
      if (past(at) && (kind === "cafe" || rnd() > 0.5))
        bev.push({ ...base, recorded_by: userId, kind, name, amount_ml: ml, notes: "Demonstração", consumed_at: at.toISOString() });
    }
    for (const [h, m, kind, title, opts] of meals) {
      const at = acre(d, h, m + Math.floor(rnd() * 25));
      if (!past(at) || (kind === "lanche" && rnd() > 0.6)) continue;
      log.push({
        ...base, task_id: null, category: "refeicao", event_type: "logged", scheduled_at: null,
        happened_at: at.toISOString(), recorded_at: at.toISOString(), actor_id: userId, source: "demonstracao",
        details: { kind, title, description: pick([...opts]), unscheduled: true },
      });
    }
    const trips = 5 + Math.floor(rnd() * 3);
    for (let i = 0; i < trips; i++) {
      const at = acre(d, 6 + Math.round((i * 16) / trips), Math.floor(rnd() * 50));
      if (past(at)) urine.push({ ...base, at: at.toISOString(), volume: pick(["pouco", "moderado", "moderado", "muito"]), ml: pick([180, 220, 250, 300, 350, 400]), notes: "" });
    }
    if (rnd() > 0.8) {
      const at = acre(d, 9, 10);
      if (past(at)) lac.push({ ...base, at: at.toISOString(), severity: 1, symptoms: "Inchaço", notes: "Depois do café com leite" });
    }
    if (d % 2 === 0) {
      const at = acre(d, 6, 15);
      if (past(at))
        log.push({
          ...base, task_id: null, category: "atividade", event_type: "logged", scheduled_at: null,
          happened_at: at.toISOString(), recorded_at: at.toISOString(), actor_id: userId, source: "demonstracao",
          details: { activity_type: "caminhada", title: "Caminhada", duration_minutes: pick([30, 35, 40, 45]), distance_km: pick([2.5, 3, 3.5]), intensity: "moderada", notes: "" },
        });
    }
    if (d >= 1 || past(acre(0, 6, 30))) {
      const bedH = pick([22, 22, 23, 23]);
      const bed = acre(d + 1, bedH, pick([0, 15, 30, 45]));
      const wake = new Date(bed.getTime() + (6.5 + rnd() * 1.8) * 3_600_000);
      sleep.push({
        patient_id: patientId, owner_id: ownerId, recorded_by: userId, sleep_date: acreDate(d),
        bed_at: bed.toISOString(), wake_at: wake.toISOString(), quality: pick([3, 4, 4, 5]),
        awakenings: pick([0, 1, 1, 2]), source: "manual",
        notes: "Ao acordar: " + pick(["Descansado", "Muito descansado", "Normal", "Cansado"]),
      });
    }
    if (d % 3 === 0)
      body.push({ patient_id: patientId, owner_id: ownerId, recorded_by: userId, recorded_on: acreDate(d), weight_kg: +(80.6 + d * 0.12).toFixed(1), height_cm: 175 });
    if (d % 4 === 1) {
      const s = acre(d, 18, 0);
      hr.push({ patient_id: patientId, owner_id: ownerId, recorded_by: userId, device_name: "Pulseira (demonstração)", started_at: s.toISOString(), ended_at: new Date(s.getTime() + 20 * 60_000).toISOString(), avg_bpm: 74, min_bpm: 61, max_bpm: 112 });
    }
  }
  const put = async (t: string, rows: unknown[]) => {
    if (!rows.length) return;
    const r = await admin.from(t).insert(rows);
    if (r.error) console.error("seed", t, r.error.message);
  };
  await put("care_hydration", hydration);
  await put("care_client_beverages", bev);
  await put("care_urination_logs", urine);
  await put("care_lactose_logs", lac);
  await put("care_sleep_logs", sleep);
  await put("care_heart_rate_sessions", hr);
  await put("care_body_measurements", body);
  await put("care_activity_log", log);
  await admin.from("care_demo_state").upsert({ id: 1, patient_id: patientId, seeded_at: new Date().toISOString() });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const code = String(body.code ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    const peek = body.peek === true;
    if (!code) return json({ error: "Informe o código." }, 400);
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    });
    const { data: link } = await admin
      .from("care_demo_links")
      .select("id,code,active,expires_at,session_minutes,opens,label")
      .eq("code", code)
      .maybeSingle();
    if (!link || !link.active) return json({ error: "Código inválido ou desativado." }, 404);
    if (Date.parse(link.expires_at) <= Date.now()) return json({ error: "Este link de demonstração expirou." }, 410);
    if (peek) return json({ ok: true, expires_at: link.expires_at, session_minutes: link.session_minutes });

    const { user, ownerId, patientId } = await ensureDemo(admin);
    await reseed(admin, patientId, ownerId, user.id);
    await admin
      .from("care_demo_links")
      .update({ opens: (link.opens ?? 0) + 1, last_open_at: new Date().toISOString() })
      .eq("id", link.id);
    const gl = await admin.auth.admin.generateLink({ type: "magiclink", email: DEMO_EMAIL });
    if (gl.error) throw gl.error;
    return json({
      token_hash: gl.data.properties.hashed_token,
      email: DEMO_EMAIL,
      session_minutes: link.session_minutes,
      expires_at: link.expires_at,
    });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erro ao abrir a demonstração." }, 500);
  }
});
