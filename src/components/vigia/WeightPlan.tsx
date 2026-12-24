/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
import { Check, Dumbbell, Footprints, Moon, Scale } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { acreDateKey } from "@/lib/acre-time";
import { useDialog } from "@/lib/dialog";
import { ageFromBirth } from "@/lib/health-limits";
import { healthyWeightRange, saveWeightGoal } from "@/lib/weight-goal";
import { dayText, kgText } from "@/lib/weight-format";
import { simulateGoal } from "@/lib/weight-journey";
import {
  HABITS,
  buildWeightPlan,
  maintenanceOf,
  minKcalOf,
  sampleDay,
  type PlanInput,
} from "@/lib/weight-plan";
import { CountText } from "./CountText";
import { EvoChart } from "./EvoChart";
import { FoodCover } from "./FoodCover";
import { HowItWorks, weightHowTo } from "./HowItWorks";
import { PillTabs } from "./PillTabs";
import { WeightRuler } from "./WeightRuler";

const card = "min-w-0 rounded-2xl border border-border bg-card p-4 shadow-card";
const X = (day: string) => Date.parse(day + "T12:00:00Z");
const key = (x: number) => new Date(x).toISOString().slice(0, 10);

type Profile = {
  birth_date: string | null;
  sex: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  activity_level: string | null;
  care_goal: string | null;
  health_conditions: string[] | null;
};

export function WeightPlan({
  patientId,
  ownerId,
  currentWeight,
  target,
}: {
  patientId: string;
  ownerId: string;
  currentWeight: number | null;
  target: number | null;
}) {
  const [p, setP] = useState<Profile | null>(null);
  useEffect(() => {
    let active = true;
    const load = () =>
      void (supabase as any)
        .from("care_patients")
        .select("birth_date,sex,height_cm,weight_kg,activity_level,care_goal,health_conditions")
        .eq("id", patientId)
        .maybeSingle()
        .then(({ data }: any) => active && setP(data ?? null));
    load();
    window.addEventListener("nv-profile-changed", load);
    return () => {
      active = false;
      window.removeEventListener("nv-profile-changed", load);
    };
  }, [patientId]);

  const input: PlanInput | null = useMemo(
    () =>
      p && {
        weightKg: currentWeight || (p.weight_kg ? Number(p.weight_kg) : null),
        heightCm: p.height_cm ? Number(p.height_cm) : null,
        age: ageFromBirth(p.birth_date),
        sex: p.sex,
        activity: p.activity_level,
        conditions: p.health_conditions,
      },
    [p, currentWeight],
  );
  if (!p || !input) return null;
  const minor = input.age !== null && input.age < 18;
  const plan = buildWeightPlan(input);
  const losing = p.care_goal === "emagrecimento";

  if (minor || !input.weightKg)
    return (
      <section className={card}>
        <h3 className="text-lg font-bold">Plano de peso</h3>
        <p className="mt-1 text-sm">
          {minor
            ? "Para menores de 18 anos o acompanhamento deve ser feito com o pediatra."
            : "Registre seu peso para simular o caminho até a meta."}
        </p>
      </section>
    );

  return (
    <div className="grid grid-cols-1 gap-3">
      {plan.ok && plan.careNote && (
        <p className="rounded-2xl bg-amber-500/15 p-4 text-sm font-medium">{plan.careNote}</p>
      )}
      {losing && !plan.ok && (
        <p className="rounded-2xl bg-amber-500/15 p-4 text-sm font-medium">{plan.reason}</p>
      )}
      <Simulator
        // Remonta quando o peso ou a meta salva mudam, para partir dos novos valores.
        key={`${input.weightKg}-${target}`}
        patientId={patientId}
        ownerId={ownerId}
        input={input}
        target={target}
        ideal={plan.ok ? plan.firstGoalKg : null}
      />
      {losing && plan.ok && (
        <>
          <DayTargets plan={plan} />
          {plan.kcal && <MealsOfDay kcal={plan.kcal} />}
        </>
      )}
      <Week patientId={patientId} steps={plan.ok ? plan.steps : 8000} />
      <HowItWorks>
        {weightHowTo}
        <p>
          <strong>Simulador:</strong> 1 kg de gordura equivale a cerca de 7.700 kcal. O ritmo é uma
          porcentagem do seu peso por semana, e as calorias nunca ficam abaixo do mínimo de 1.200
          (mulheres) ou 1.500 kcal (homens). O corpo se adapta, então a data real costuma ser um
          pouco depois.
        </p>
        <p>
          Informação educativa. Não substitui médico ou nutricionista. Perder mais de 1 kg por
          semana ou sentir tontura ou fraqueza pede avaliação.
        </p>
      </HowItWorks>
    </div>
  );
}

const PACES = [
  { value: 0.0025, label: "Leve" },
  { value: 0.005, label: "Moderado" },
  { value: 0.0075, label: "Firme" },
] as const;

function Simulator({
  patientId,
  ownerId,
  input,
  target,
  ideal,
}: {
  patientId: string;
  ownerId: string;
  input: PlanInput;
  target: number | null;
  ideal: number | null;
}) {
  const dialog = useDialog();
  const now = input.weightKg!;
  const start = target ?? ideal ?? now;
  const [value, setValue] = useState(kgText(start));
  const [pace, setPace] = useState<number>(0.005);
  const [saving, setSaving] = useState(false);
  const goal = Number(value.replace(",", "."));
  const range = healthyWeightRange(input.heightCm);
  const maintenance = useMemo(() => maintenanceOf(input), [input]);
  const tooLow = Boolean(range && goal < range.min && goal < now);
  const today = acreDateKey();
  const sim = tooLow
    ? null
    : simulateGoal({
        kg: now,
        target: goal,
        pace,
        maintenance,
        minKcal: minKcalOf(input.sex),
        today,
      });
  const same = Math.abs(goal - now) < 0.1;
  const x0 = X(today);
  const x1 = sim ? X(sim.day) : x0;

  async function save() {
    setSaving(true);
    try {
      await saveWeightGoal(patientId, ownerId, goal);
      dialog.notify(`Meta atualizada para ${kgText(goal)} kg.`, "success");
    } catch (e) {
      dialog.notify(e instanceof Error ? e.message : "Não foi possível salvar a meta.", "danger");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={card} aria-label="Simulador de meta">
      <h3 className="text-lg font-bold">Simule o caminho até a meta</h3>
      <div className="mt-3 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div className="grid min-w-0 content-start gap-4">
          <WeightRuler
            label="Meta"
            unit="kg"
            value={value}
            onChange={setValue}
            min={35}
            max={250}
            step={0.1}
            fallback={start}
            marks={[{ at: now, label: "hoje", color: "#0d9488" }]}
          />
          <div className="grid gap-1.5">
            <p className="text-[13px] font-medium">
              Ritmo:{" "}
              <span className="text-muted-foreground">
                {kgText(Math.min(1, now * pace), 2)} kg por semana
              </span>
            </p>
            <PillTabs
              label="Ritmo"
              value={pace}
              options={PACES as readonly { value: number; label: string }[]}
              onChange={setPace}
              className="justify-self-start"
            />
          </div>
          {goal !== target && !same && !tooLow && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void save()}
              className="nv-saved h-12 !rounded-xl bg-primary text-[15px] font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-60"
            >
              {saving ? "Salvando…" : `Usar ${kgText(goal)} kg como meta`}
            </button>
          )}
        </div>
        {sim ? (
          <div className="min-w-0">
            <p className="text-[13px] text-muted-foreground">Chegada prevista</p>
            <p className="font-display text-3xl font-bold tabular-nums">{dayText(sim.day)}</p>
            <p className="mt-0.5 text-sm">
              <b>{sim.weeks}</b> {sim.weeks === 1 ? "semana" : "semanas"}
              {sim.kcal && maintenance ? (
                <>
                  , comendo cerca de <b>{kgText(sim.kcal, 0)} kcal</b> por dia (
                  {kgText(Math.abs(maintenance - sim.kcal), 0)}{" "}
                  {sim.kcal < maintenance ? "abaixo" : "acima"} do seu gasto)
                </>
              ) : null}
              .
            </p>
            {sim.slowed && (
              <p className="mt-2 rounded-xl bg-amber-500/15 p-3 text-[13px]">
                Reduzi o ritmo para {kgText(Math.abs(sim.perWeek), 2)} kg por semana: mais rápido
                que isso exigiria comer menos que o mínimo seguro.
              </p>
            )}
            <div className="mt-2">
              <EvoChart
                height={230}
                yAuto
                ariaLabel={`Simulação de ${kgText(now)} a ${kgText(goal)} kg até ${dayText(sim.day)}`}
                xMin={x0 - (x1 - x0) * 0.02}
                xMax={x1 + (x1 - x0) * 0.04}
                xTicks={[0, 0.25, 0.5, 0.75, 1].map((f) => {
                  const x = x0 + (x1 - x0) * f;
                  return { x, label: f ? dayText(key(x), false) : "hoje" };
                })}
                formatX={(x) => dayText(key(x))}
                formatY={(v) => `${kgText(v, Number.isInteger(v) ? 0 : 1)} kg`}
                band={
                  range
                    ? { from: range.min, to: range.max, label: "Faixa de peso adequado" }
                    : undefined
                }
                series={[
                  {
                    id: "s",
                    label: "Peso previsto",
                    color: "#0d9488",
                    area: true,
                    linear: true,
                    points: sim.curve.map((c) => ({ x: X(c.day), y: c.kg })),
                  },
                ]}
              />
            </div>
          </div>
        ) : (
          <p className="grid min-h-52 place-items-center rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {tooLow
              ? `Abaixo de ${kgText(range!.min)} kg o IMC fica menor que 18,5. Para essa meta, procure um profissional.`
              : same
                ? "Arraste a régua para escolher outro peso. Ficar onde está também é uma boa meta."
                : "Com o seu gasto diário, não há um corte de calorias seguro para essa meta. Procure um nutricionista."}
          </p>
        )}
      </div>
    </section>
  );
}

type OkPlan = Extract<ReturnType<typeof buildWeightPlan>, { ok: true }>;

function DayTargets({ plan }: { plan: OkPlan }) {
  const items = [
    plan.kcal && {
      value: `${kgText(plan.kcal, 0)} kcal`,
      label: "Calorias",
      why: `Seu gasto é de cerca de ${kgText(plan.maintenanceKcal ?? 0, 0)} kcal. A diferença de ${kgText(plan.deficitKcal ?? 0, 0)} kcal é moderada e protege os músculos.`,
    },
    {
      value: `${plan.proteinG} g`,
      label: "Proteína",
      why: "Dividida entre as refeições, dá saciedade e mantém os músculos enquanto o peso cai.",
    },
    {
      value: `${kgText(plan.waterMl / 1000)} L`,
      label: "Líquidos",
      why: "Conta água, chá e outras bebidas sem açúcar. Um copo antes de comer ajuda na saciedade.",
    },
    {
      value: `${plan.fiberG} g`,
      label: "Fibras",
      why: "Vêm de feijão, verduras, frutas com casca e grãos integrais. Aumente aos poucos, com água.",
    },
    plan.sugarG && {
      value: `até ${plan.sugarG} g`,
      label: "Açúcar adicionado",
      why: "É o limite, não a meta. Uma lata de refrigerante comum já tem cerca de 37 g.",
    },
  ].filter((x): x is { value: string; label: string; why: string } => Boolean(x));
  const [at, setAt] = useState(0);
  const item = items[Math.min(at, items.length - 1)];
  return (
    <section className={card} aria-label="Metas de cada dia">
      <h3 className="text-lg font-bold">Metas de cada dia</h3>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {items.map((x, i) => (
          <button
            key={x.label}
            type="button"
            aria-current={x === item}
            onClick={() => setAt(i)}
            className={`!rounded-xl border p-3 text-left transition ${x === item ? "border-primary bg-primary/10" : "border-border hover:bg-muted"}`}
          >
            <span className="block text-[13px] text-muted-foreground">{x.label}</span>
            <b className="font-display text-xl tabular-nums">
              <CountText>{x.value}</CountText>
            </b>
          </button>
        ))}
      </div>
      <p key={item.label} className="nv-swap-in mt-3 text-sm">
        {item.why}
      </p>
    </section>
  );
}

const MEAL_PHOTOS = [
  ["Ovo mexido", "Pão integral"],
  ["Iogurte natural"],
  ["Peito de frango grelhado", "Arroz branco cozido", "Feijão carioca cozido"],
  ["Banana", "Castanha"],
  ["Omelete", "Brócolis"],
];

function MealsOfDay({ kcal }: { kcal: number }) {
  const meals = sampleDay(kcal);
  const total = meals.reduce((s, m) => s + m.kcal, 0);
  const [at, setAt] = useState(2);
  return (
    <section className={card} aria-label="Exemplo de um dia de refeições">
      <h3 className="text-lg font-bold">Exemplo de um dia</h3>
      <div className="mt-3 flex h-3 gap-0.5" aria-hidden="true">
        {meals.map((m, i) => (
          <i
            key={m.t}
            className={`h-full transition-colors first:rounded-l-full last:rounded-r-full ${i === at ? "bg-primary" : "bg-muted-foreground/25"}`}
            style={{ width: `${(m.kcal / total) * 100}%` }}
          />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {meals.map((m, i) => (
          <button
            key={m.t}
            type="button"
            aria-current={i === at}
            onClick={() => setAt(i)}
            className={`nv-meal-card group overflow-hidden !rounded-xl border !p-0 text-left transition ${i === at ? "border-primary ring-1 ring-primary" : "border-border"}`}
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <span className="block h-24 overflow-hidden">
              <FoodCover names={MEAL_PHOTOS[i]} />
            </span>
            <span className="block p-2.5">
              <b className="block text-sm">{m.t}</b>
              <span className="text-[13px] tabular-nums text-muted-foreground">
                {kgText(m.kcal, 0)} kcal
              </span>
            </span>
          </button>
        ))}
      </div>
      <p key={at} className="nv-swap-in mt-3 text-sm">
        {meals[at].ex}
      </p>
    </section>
  );
}

/** Hábitos marcados na semana; ficam neste aparelho e zeram na segunda-feira. */
function Week({ patientId, steps }: { patientId: string; steps: number }) {
  const today = acreDateKey();
  const monday = key(X(today) - ((new Date(X(today)).getUTCDay() + 6) % 7) * 86_400_000);
  const store = `nv-weight-habits:${patientId}`;
  const [done, setDone] = useState<string[]>([]);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(store) ?? "null");
      setDone(saved?.week === monday && Array.isArray(saved.done) ? saved.done : []);
    } catch {
      setDone([]);
    }
  }, [store, monday]);
  const toggle = (t: string) => {
    const next = done.includes(t) ? done.filter((x) => x !== t) : [...done, t];
    setDone(next);
    try {
      localStorage.setItem(store, JSON.stringify({ week: monday, done: next }));
    } catch {
      /* sem armazenamento: vale só nesta visita */
    }
  };
  const moves = [
    {
      icon: Footprints,
      t: `${kgText(steps, 0)} passos por dia`,
      d: "Ou 30 minutos de caminhada rápida, 5 dias na semana.",
    },
    { icon: Dumbbell, t: "2 treinos de força", d: "Para perder gordura e não músculo." },
    {
      icon: Moon,
      t: "7 a 9 horas de sono",
      d: "Dormir pouco aumenta a fome e a vontade de doces.",
    },
    {
      icon: Scale,
      t: "1 pesagem por semana",
      d: "No mesmo dia e horário. Olhe a tendência de 3 a 4 semanas.",
    },
  ];
  const habits = HABITS.filter((h) => !h.t.startsWith("Durma"));
  const count = habits.filter((h) => done.includes(h.t)).length;
  return (
    <section className={card} aria-label="Sua semana">
      <h3 className="text-lg font-bold">Sua semana</h3>
      <div className="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
        {moves.map((m) => (
          <div key={m.t} className="flex gap-3">
            <m.icon size={22} className="mt-0.5 shrink-0 text-primary" />
            <div>
              <p className="text-sm font-bold">{m.t}</p>
              <p className="text-[13px] text-muted-foreground">{m.d}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-5 flex items-center gap-3 border-t border-border pt-4">
        <p className="text-sm font-semibold">
          {count} de {habits.length} hábitos praticados nesta semana
        </p>
        <div className="h-2.5 max-w-60 flex-1 rounded-full bg-muted" aria-hidden="true">
          <i
            className="block h-full rounded-full bg-primary transition-[width] duration-500"
            style={{ width: `${(count / habits.length) * 100}%` }}
          />
        </div>
      </div>
      <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {habits.map((h) => {
          const on = done.includes(h.t);
          return (
            <button
              key={h.t}
              type="button"
              role="checkbox"
              aria-checked={on}
              onClick={() => toggle(h.t)}
              className={`flex items-start gap-3 !rounded-xl border p-3 text-left transition active:scale-[.99] ${on ? "border-primary/50 bg-primary/10" : "border-border hover:bg-muted"}`}
            >
              <span
                className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2 transition ${on ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
              >
                {on && <Check size={14} className="nv-saved" />}
              </span>
              <span>
                <b className="block text-sm">{h.t}</b>
                <span className="text-[13px] font-normal text-muted-foreground">{h.d}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
