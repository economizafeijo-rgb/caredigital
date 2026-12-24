import { ink } from "@/lib/ink";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { WeatherHydrationCard } from "./WeatherHydrationCard";
import { useEffect, useMemo, useState } from "react";
import { Coffee, Droplets, Flame, Wheat, type LucideIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { acreDateKey } from "@/lib/acre-time";
import { detectCaffeine } from "@/lib/intake-detect";
import { sumNutrients } from "@/lib/food-parser";
import { ageFromBirth } from "@/lib/health-limits";
import {
  HOUR,
  caffeineAt,
  caffeineBelowAt,
  carbLoadAt,
  energyBalance,
  fluidBalance,
  series,
  type Activity,
  type Dose,
  type Drink,
  type Meal,
  type Profile,
  type Urine,
} from "@/lib/body-engine";
import { useDailyNutrition } from "./DailyNutritionPanel";
import { Retractable } from "./Retractable";
import { useIntakeRecords } from "./useIntakeRecords";
import { AlcoholPanel } from "./AlcoholPanel";
import { BodyCurves } from "./BodyCurves";
import { clientSectionHashes, type ClientSection } from "@/lib/client-pages";

const openArea = (area: ClientSection) => {
  window.location.hash = clientSectionHashes[area];
};

const tz = "America/Rio_Branco";
const hhmm = (ms: number) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(ms));
const nf = (v: number) => Math.round(v).toLocaleString("pt-BR");

type Raw = {
  drinks: Drink[];
  urine: Urine[];
  doses: Dose[];
  acts: Activity[];
  profile: Profile;
};

/** Registros de hoje que o motor do corpo usa (além das refeições, que vêm da Alimentação). */
function useBodyToday(patientId: string, ownerId: string) {
  const [raw, setRaw] = useState<Raw | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    window.addEventListener("nv-intake-changed", bump);
    const id = window.setInterval(bump, 60_000);
    return () => {
      window.removeEventListener("nv-intake-changed", bump);
      window.clearInterval(id);
    };
  }, []);
  useEffect(() => {
    let active = true;
    const db = supabase as any;
    const from = new Date(acreDateKey() + "T00:00:00-05:00").toISOString();
    // A cafeína de ontem à noite ainda conta de manhã: lê as últimas 24 h para ela.
    const from24 = new Date(Date.now() - 24 * HOUR).toISOString();
    const safe = (q: any) =>
      Promise.resolve(q).then(
        (r: any) => r?.data ?? [],
        () => [],
      );
    const own = (t: string, cols: string, col: string, since = from) =>
      safe(
        db
          .from(t)
          .select(cols)
          .eq("patient_id", patientId)
          .eq("owner_id", ownerId)
          .gte(col, since)
          .limit(1000),
      );
    void Promise.all([
      safe(
        db
          .from("care_hydration")
          .select("amount_ml,recorded_at")
          .eq("patient_id", patientId)
          .gte("recorded_at", from)
          .limit(1000),
      ),
      safe(
        db
          .from("care_client_beverages")
          .select("name,kind,amount_ml,consumed_at")
          .eq("patient_id", patientId)
          .gte("consumed_at", from24)
          .limit(1000),
      ),
      own("care_urination_logs", "at,ml,volume", "at"),
      own("care_caffeine_logs", "at,mg", "at", from24),
      safe(
        db
          .from("care_activity_log")
          .select("happened_at,recorded_at,details")
          .eq("patient_id", patientId)
          .eq("owner_id", ownerId)
          .eq("category", "atividade")
          .in("event_type", ["confirmed", "logged"])
          .gte("recorded_at", from)
          .limit(500),
      ),
      safe(
        db
          .from("care_patients")
          .select("birth_date,sex,height_cm,weight_kg")
          .eq("id", patientId)
          .maybeSingle(),
      ),
    ]).then(([water, bev, uri, caf, acts, prof]: any[]) => {
      if (!active) return;
      const startToday = Date.parse(from);
      const drinks: Drink[] = [
        ...water.map((r: any) => ({ t: Date.parse(r.recorded_at), ml: Number(r.amount_ml) || 0 })),
        ...bev
          .filter((r: any) => Date.parse(r.consumed_at) >= startToday)
          .map((r: any) => ({ t: Date.parse(r.consumed_at), ml: Number(r.amount_ml) || 0 })),
      ];
      const doses: Dose[] = [
        ...caf.map((r: any) => ({ t: Date.parse(r.at), mg: Number(r.mg) || 0 })),
        ...bev
          .map((r: any) => ({
            t: Date.parse(r.consumed_at),
            mg: detectCaffeine(r.name ?? "", Number(r.amount_ml) || 0, r.kind)?.mg ?? 0,
          }))
          .filter((d: Dose) => d.mg > 0),
      ];
      setRaw({
        drinks,
        doses,
        urine: uri.map((r: any) => ({
          t: Date.parse(r.at),
          ml: Number(r.ml) || null,
          volume: r.volume,
        })),
        acts: acts.map((r: any) => ({
          t: Date.parse(r.happened_at ?? r.recorded_at),
          minutes: Number(r.details?.duration_minutes) || 30,
        })),
        profile: {
          weightKg: Number(prof?.weight_kg) || null,
          heightCm: Number(prof?.height_cm) || null,
          age: prof?.birth_date ? ageFromBirth(prof.birth_date) : null,
          sex: prof?.sex ?? null,
        },
      });
    });
    return () => {
      active = false;
    };
  }, [patientId, ownerId, tick]);
  return raw;
}

/** Linha do dia (0h → 24h): passado cheio, projeção tracejada, marcador do agora. */
function DayLine({
  points,
  now,
  start,
  color,
  zero = false,
}: {
  points: { t: number; v: number }[];
  now: number;
  start: number;
  color: string;
  zero?: boolean;
}) {
  const W = 300,
    H = 70,
    end = start + 24 * HOUR;
  const vals = points.map((p) => p.v);
  const max = Math.max(1, ...vals);
  const min = zero ? Math.min(0, ...vals) : 0;
  const x = (t: number) => ((t - start) / (end - start)) * W;
  const y = (v: number) => H - 4 - ((v - min) / (max - min || 1)) * (H - 10);
  const path = (pts: typeof points) =>
    pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
  const past = points.filter((p) => p.t <= now);
  const future = points.filter((p) => p.t >= now);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-16 w-full"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {zero && min < 0 && (
        <line x1="0" x2={W} y1={y(0)} y2={y(0)} stroke="currentColor" className="text-border" />
      )}
      {past.length > 1 && (
        <path
          d={`${path(past)}L${x(past[past.length - 1].t)},${H}L${x(past[0].t)},${H}Z`}
          fill={color}
          fillOpacity=".12"
        />
      )}
      <path
        d={path(past)}
        fill="none"
        stroke={color}
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
      {future.length > 1 && (
        <path
          d={path(future)}
          fill="none"
          stroke={color}
          strokeWidth="1.5"
          strokeDasharray="3 4"
          strokeOpacity=".7"
          vectorEffect="non-scaling-stroke"
        />
      )}
      <line
        x1={x(now)}
        x2={x(now)}
        y1="0"
        y2={H}
        stroke="currentColor"
        className="text-muted-foreground"
        strokeDasharray="2 3"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function Card({
  icon: Icon,
  color,
  title,
  value,
  note,
  area,
  children,
}: {
  area: ClientSection;
  icon: LucideIcon;
  color: string;
  title: string;
  value: string;
  note: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={() => openArea(area)}
      aria-label={`${title}: abrir a área`}
      className="group flex min-w-0 flex-col gap-1 border border-border bg-card p-3 text-left transition-colors hover:border-[color:var(--c)] hover:bg-muted/40"
      style={{ ["--c" as string]: color }}
    >
      <span className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        <span className="grid size-6 place-items-center text-white" style={{ background: color }}>
          <Icon size={13} />
        </span>
        {title}
      </span>
      <span
        className="font-display text-xl font-extrabold tabular-nums"
        style={{ color: ink(color) }}
      >
        {value}
      </span>
      {children}
      <span className="flex justify-between text-[10px] text-muted-foreground">
        <span>0h</span>
        <span>12h</span>
        <span>24h</span>
      </span>
      <p className="text-xs leading-snug text-muted-foreground">{note}</p>
      <span className="mt-auto pt-1 text-[11px] font-bold" style={{ color: ink(color) }}>
        Abrir área →
      </span>
    </button>
  );
}

/**
 * "Seu corpo agora": cafeína no corpo, balanço de líquidos, balanço de energia e
 * carboidrato em absorção, calculados com tudo o que foi registrado hoje.
 */
export function BodyNowPanel({ patientId, ownerId }: { patientId: string; ownerId: string }) {
  const raw = useBodyToday(patientId, ownerId);
  const nutrition = useDailyNutrition(patientId, ownerId);
  // Mesma lista de cafeína da área Cafeína: bebidas, refeições, porções, suplementos e manuais.
  const intake = useIntakeRecords(patientId, ownerId, 2);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const start = Date.parse(acreDateKey() + "T00:00:00-05:00");

  const meals = useMemo<Meal[]>(
    () =>
      nutrition.entries.map((e) => {
        const n = e.direct ?? sumNutrients(e.foods.map((f) => f.nutrients));
        return { t: Date.parse(e.at), carbs: n.carbs || 0, kcal: n.kcal || 0 };
      }),
    [nutrition.entries],
  );

  const calc = useMemo(() => {
    if (!raw) return null;
    const step = 20;
    const end = start + 24 * HOUR;
    const doses = intake.caffeine.map((c) => ({ t: Date.parse(c.at), mg: c.mg }));
    const caf = series(start, end, step, (t) => caffeineAt(doses, t));
    const cafNow = caffeineAt(doses, now);
    const sleepSafe = cafNow >= 50 ? caffeineBelowAt(doses, 50, now) : null;
    const fluid = series(
      start,
      now,
      step,
      (t) => fluidBalance(raw.drinks, raw.urine, raw.acts, raw.profile.weightKg, start, t).balance,
    );
    const fluidNow = fluidBalance(
      raw.drinks,
      raw.urine,
      raw.acts,
      raw.profile.weightKg,
      start,
      now,
    );
    const energy = series(
      start,
      now,
      step,
      (t) => energyBalance(meals, raw.acts, raw.profile, start, t).balance,
    );
    const energyNow = energyBalance(meals, raw.acts, raw.profile, start, now);
    const carbs = series(start, end, 10, (t) => carbLoadAt(meals, raw.acts, t));
    const carbsNow = carbLoadAt(meals, raw.acts, now);
    return { caf, cafNow, sleepSafe, fluid, fluidNow, energy, energyNow, carbs, carbsNow };
  }, [raw, meals, now, start, intake.caffeine]);

  return (
    <Retractable
      id="corpo-agora"
      eyebrow="Calculado com tudo o que você registrou hoje"
      title="Seu corpo agora"
      accent="#22d3ee"
      summary={
        calc
          ? `Cafeína ${nf(calc.cafNow)} mg · líquidos ${calc.fluidNow.balance >= 0 ? "+" : ""}${nf(calc.fluidNow.balance)} ml`
          : "Calculando…"
      }
      bodyClassName="px-3.5 pb-3.5"
    >
      <div className="mb-2">
        <WeatherHydrationCard patientId={patientId} ownerId={ownerId} compact />
      </div>
      {!calc ? (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-44 animate-pulse bg-muted/60" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <Card
              icon={Coffee}
              color="#f59e0b"
              title="Cafeína no corpo"
              area="cafeina"
              value={`${nf(calc.cafNow)} mg`}
              note={
                calc.cafNow < 50
                  ? "Abaixo de 50 mg: não deve atrapalhar o sono."
                  : calc.sleepSafe
                    ? `Cai abaixo de 50 mg por volta das ${hhmm(calc.sleepSafe)}. Evite café depois disso se for dormir cedo.`
                    : "Ainda alta: evite mais café hoje."
              }
            >
              <DayLine
                points={calc.caf.map((p) => ({ t: p.t, v: p.v }))}
                now={now}
                start={start}
                color="#f59e0b"
              />
            </Card>
            <Card
              icon={Droplets}
              color="#0ea5e9"
              title="Balanço de líquidos"
              area="hidratacao"
              value={`${calc.fluidNow.balance >= 0 ? "+" : ""}${nf(calc.fluidNow.balance)} ml`}
              note={`Bebeu ${nf(calc.fluidNow.intake)} ml; saíram ~${nf(calc.fluidNow.out)} ml (urina, suor e respiração).${calc.fluidNow.balance < -300 ? " Está no negativo: beba um copo de água." : ""}`}
            >
              <DayLine
                points={calc.fluid.map((p) => ({ t: p.t, v: p.v }))}
                now={now}
                start={start}
                color="#0ea5e9"
                zero
              />
            </Card>
            <Card
              icon={Flame}
              color="#f97316"
              title="Balanço de energia"
              area="alimentacao"
              value={`${calc.energyNow.balance >= 0 ? "+" : ""}${nf(calc.energyNow.balance)} kcal`}
              note={`Comeu ${nf(calc.energyNow.eaten)} kcal; o corpo já gastou ~${nf(calc.energyNow.burned)} kcal (repouso + atividade).`}
            >
              <DayLine
                points={calc.energy.map((p) => ({ t: p.t, v: p.v }))}
                now={now}
                start={start}
                color="#f97316"
                zero
              />
            </Card>
            <Card
              icon={Wheat}
              color="#a855f7"
              title="Carboidrato em absorção"
              area="alimentacao"
              value={`${nf(calc.carbsNow)} g`}
              note={
                calc.carbsNow > 0
                  ? "Açúcar das refeições ainda entrando no sangue. Uma caminhada de 10 a 15 min ajuda o corpo a usar."
                  : "Nenhuma refeição sendo absorvida agora."
              }
            >
              <DayLine
                points={calc.carbs.map((p) => ({ t: p.t, v: p.v }))}
                now={now}
                start={start}
                color="#a855f7"
              />
            </Card>
          </div>
          <AlcoholPanel
            entries={nutrition.entries}
            alcohol={intake.alcohol}
            weightKg={raw?.profile.weightKg ?? null}
            sex={raw?.profile.sex ?? null}
            now={now}
            start={start}
          />
          <BodyCurves
            entries={nutrition.entries}
            caffeine={intake.caffeine}
            lactose={intake.lactose}
            alcohol={intake.alcohol}
            acts={raw?.acts ?? []}
            profile={raw?.profile ?? { weightKg: null, heightCm: null, age: null, sex: null }}
            now={now}
            start={start}
          />
          <p className="mt-2 text-[11px] leading-snug text-muted-foreground/80">
            Estimativas educativas, recalculadas a cada registro: não são exames. Linha tracejada =
            projeção até o fim do dia; linha vertical = agora. Beber água ou urinar não tira gordura
            nem açúcar do sangue, por isso não mexem nesses dois cálculos; o exercício, sim. Idas
            sem volume informado contam como 150, 300 ou 450 ml (pouco, moderado, muito).
          </p>
        </>
      )}
    </Retractable>
  );
}
