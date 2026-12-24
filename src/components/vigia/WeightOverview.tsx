import { useMemo, useState } from "react";
import { CalendarCheck, Check, Flag, Gauge, Target } from "lucide-react";
import { acreDateKey } from "@/lib/acre-time";
import { healthyWeightRange } from "@/lib/weight-goal";
import { changeText, dayText, kgText, signed } from "@/lib/weight-format";
import {
  BMI_BANDS,
  bmiCategory,
  bmiOf,
  goalDate,
  movingAverage,
  recentTrend,
  weighingCalendar,
  weightJourney,
  type Weighing,
} from "@/lib/weight-journey";
import { BodyScale } from "./BodyScale";
import { CountText } from "./CountText";
import { EvoChart } from "./EvoChart";
import { PillTabs } from "./PillTabs";

const DAY = 86_400_000;
const X = (day: string) => Date.parse(day + "T12:00:00Z");
const key = (x: number) => new Date(x).toISOString().slice(0, 10);
const WEIGHT = "#0d9488";
const GOAL = "#8b5cf6";
const card = "min-w-0 rounded-2xl border border-border bg-card p-4 shadow-card";
const PERIODS = [
  { value: 30, label: "30 dias" },
  { value: 90, label: "3 meses" },
  { value: 365, label: "1 ano" },
  { value: 0, label: "Tudo" },
] as const;

export function WeightOverview({
  points,
  target,
  heightCm,
  adult,
  onGoal,
  onDay,
}: {
  points: Weighing[];
  target: number | null;
  heightCm: number | null;
  /** As faixas de IMC valem a partir dos 18 anos. */
  adult: boolean;
  onGoal: () => void;
  onDay: (day: string) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const last = points[points.length - 1];
  const focus = points.find((p) => p.day === picked) ?? last;
  const index = points.indexOf(focus);
  const prev = index > 0 ? points[index - 1] : null;
  const healthy = adult ? healthyWeightRange(heightCm) : null;
  const trend = useMemo(() => recentTrend(points), [points]);
  const eta = target ? goalDate(last.kg, target, trend, new Date(X(last.day))) : null;

  return (
    <div className="grid grid-cols-1 gap-3">
      <div
        data-fold-title="Balança e gráfico"
        className="grid grid-cols-1 gap-3 lg:grid-cols-[17rem_minmax(0,1fr)]"
      >
        <section className={`${card} flex flex-col items-center`} aria-label="Balança">
          <BodyScale
            kg={focus.kg}
            target={target}
            healthy={healthy}
            caption={dayText(focus.day)}
            className="max-w-[13rem]"
          />
          <p className="mt-3 text-center text-base font-semibold">
            {prev ? changeText(focus.kg - prev.kg) : "Primeiro registro"}
          </p>
          {prev && (
            <p className="text-center text-[13px] text-muted-foreground">
              {Math.abs(focus.kg - prev.kg) < 0.05 ? "desde" : "que em"} {dayText(prev.day)}
            </p>
          )}
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            <button
              type="button"
              onClick={() => onDay(focus.day)}
              className="h-10 !rounded-xl bg-muted px-4 text-[13px] font-semibold transition hover:bg-muted/70"
            >
              Ver esse dia
            </button>
            {focus !== last && (
              <button
                type="button"
                onClick={() => setPicked(null)}
                className="h-10 !rounded-xl px-3 text-[13px] font-semibold text-primary"
              >
                Voltar ao último
              </button>
            )}
          </div>
        </section>
        <Evolution
          points={points}
          target={target}
          healthy={healthy}
          trend={trend}
          picked={picked}
          onPick={setPicked}
        />
      </div>
      <JourneyTrack points={points} target={target} eta={eta} onGoal={onGoal} onPick={setPicked} />
      <div
        data-fold-title="Ritmo, IMC e constância"
        className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
      >
        <Pace kg={last.kg} trend={trend} />
        <BmiCard kg={focus.kg} heightCm={heightCm} adult={adult} />
        <Consistency points={points} onPick={setPicked} />
      </div>
    </div>
  );
}

function Evolution({
  points,
  target,
  healthy,
  trend,
  picked,
  onPick,
}: {
  points: Weighing[];
  target: number | null;
  healthy: { min: number; max: number } | null;
  trend: number | null;
  picked: string | null;
  onPick: (day: string) => void;
}) {
  const [period, setPeriod] = useState<30 | 90 | 365 | 0>(90);
  const [show, setShow] = useState({ avg: true, next: true });
  const avg = useMemo(() => movingAverage(points.map((p) => p.kg)), [points]);
  const last = points[points.length - 1];
  const since = period ? key(Date.now() - period * DAY) : "";
  const inPeriod = points.filter((p) => p.day >= since);
  const view = inPeriod.length >= 2 ? inPeriod : points.slice(-2);
  const x0 = X(view[0].day);
  const x1 = X(last.day);
  const span = Math.max(DAY * 7, x1 - x0);
  // A previsão ocupa no máximo um terço do gráfico e para ao chegar na meta.
  const next = (() => {
    if (!show.next || trend === null || Math.abs(trend) < 0.05) return null;
    let days = Math.min(90, Math.max(7, (span / DAY) * 0.45));
    if (target && (target - last.kg) / trend > 0)
      days = Math.min(days, ((target - last.kg) / trend) * 7);
    return { x: x1 + days * DAY, y: Number((last.kg + (trend * days) / 7).toFixed(1)) };
  })();
  const end = next?.x ?? x1;
  const pad = Math.max(DAY * 0.6, span * 0.03);
  const ticks = Array.from({ length: 6 }, (_, i) => x0 + ((end - x0) * i) / 5);
  const byX = new Map(view.map((p) => [X(p.day), p]));
  const first = view[0];
  const toggle = (id: "avg" | "next", label: string, color: string) => (
    <button
      type="button"
      aria-current={show[id]}
      onClick={() => setShow((s) => ({ ...s, [id]: !s[id] }))}
      className={`inline-flex h-9 items-center gap-2 !rounded-full px-2.5 text-[13px] font-medium transition hover:bg-muted ${show[id] ? "" : "text-muted-foreground line-through opacity-60"}`}
    >
      <i className="w-4 border-t-2 border-dashed" style={{ borderColor: color }} />
      {label}
    </button>
  );
  return (
    <section className={card} aria-label="Evolução do peso">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <h3 className="text-lg font-bold">
            {view.length > 1 ? changeText(last.kg - first.kg) : `${kgText(last.kg)} kg`}
          </h3>
          <p className="text-[13px] text-muted-foreground">
            desde {dayText(first.day)}, em {view.length}{" "}
            {view.length === 1 ? "pesagem" : "pesagens"}
          </p>
        </div>
        <PillTabs value={period} options={PERIODS} onChange={setPeriod} />
      </div>
      {points.length < 2 ? (
        <p className="mt-6 grid min-h-52 place-items-center rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Com a segunda pesagem o gráfico começa a ser desenhado.
        </p>
      ) : (
        <>
          <div className="mt-2">
            <EvoChart
              key={period}
              height={300}
              yAuto
              persistTip
              ariaLabel={`Peso em ${view.length} pesagens, de ${dayText(first.day)} a ${dayText(last.day)}`}
              xMin={x0 - pad}
              xMax={end + pad}
              xTicks={ticks.map((x) => ({ x, label: dayText(key(x), false) }))}
              formatX={(x) => dayText(key(x))}
              formatY={(v) => `${kgText(v, Number.isInteger(v) ? 0 : 1)} kg`}
              goal={
                target ? { y: target, label: `Meta ${kgText(target)} kg`, color: GOAL } : undefined
              }
              band={
                healthy
                  ? { from: healthy.min, to: healthy.max, label: "Faixa de peso adequado" }
                  : undefined
              }
              selectedX={picked ? X(picked) : null}
              onPick={(x) => byX.has(x) && onPick(key(x))}
              series={[
                {
                  id: "w",
                  label: "Peso",
                  color: WEIGHT,
                  area: true,
                  dots: view.length <= 40,
                  live: !next,
                  points: view.map((p) => ({ x: X(p.day), y: p.kg })),
                },
                ...(show.avg
                  ? [
                      {
                        id: "a",
                        label: "Média móvel",
                        color: "#94a3b8",
                        dashed: true,
                        points: view.map((p) => ({
                          x: X(p.day),
                          y: Number(avg[points.indexOf(p)].toFixed(2)),
                        })),
                      },
                    ]
                  : []),
                ...(next
                  ? [
                      {
                        id: "n",
                        label: "Previsão",
                        color: "#d97706",
                        dashed: true,
                        linear: true,
                        points: [{ x: x1, y: last.kg }, next],
                      },
                    ]
                  : []),
              ]}
              tip={(x) => {
                const p = byX.get(x);
                if (!p) return null;
                const i = points.indexOf(p);
                return i > 0 ? (
                  <p className="mt-1.5 border-t border-border pt-1.5 text-muted-foreground">
                    {changeText(p.kg - points[i - 1].kg)} que na pesagem anterior
                  </p>
                ) : null;
              }}
            />
          </div>
          <div
            className="mt-1 flex flex-wrap items-center gap-1"
            role="group"
            aria-label="Linhas do gráfico"
          >
            <span className="inline-flex h-9 items-center gap-2 px-2.5 text-[13px] font-medium">
              <i className="h-[3px] w-4 rounded-full" style={{ background: WEIGHT }} />
              Peso
            </span>
            {toggle("avg", "Média móvel", "#94a3b8")}
            {trend !== null && Math.abs(trend) >= 0.05 && toggle("next", "Previsão", "#d97706")}
            <span className="ml-auto text-[13px] text-muted-foreground max-sm:hidden">
              Toque num ponto para ver a balança daquele dia.
            </span>
          </div>
        </>
      )}
    </section>
  );
}

function JourneyTrack({
  points,
  target,
  eta,
  onGoal,
  onPick,
}: {
  points: Weighing[];
  target: number | null;
  eta: string | null;
  onGoal: () => void;
  onPick: (day: string) => void;
}) {
  const j = weightJourney(points, target);
  if (!j)
    return (
      <section
        className={`${card} flex flex-wrap items-center gap-3 lg:col-span-2`}
        aria-label="Meta de peso"
      >
        <Target size={26} className="shrink-0 text-[#8b5cf6]" />
        <div className="min-w-0 flex-1 basis-52">
          <h3 className="text-base font-bold">Escolha uma meta de peso</h3>
          <p className="text-sm text-muted-foreground">
            Com ela você acompanha as etapas do caminho e a data prevista de chegada.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoal}
          className="h-11 !rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
        >
          Definir meta
        </button>
      </section>
    );
  const left = Math.min(96, Math.max(4, j.pct));
  return (
    <section className={`${card} lg:col-span-2`} aria-label="Caminho até a meta">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <h3 className="text-lg font-bold">
            {j.done ? "Meta alcançada" : `Faltam ${kgText(j.left)} kg para ${kgText(j.target)} kg`}
          </h3>
          <p className="text-[13px] text-muted-foreground">
            {j.done
              ? "Agora o objetivo é manter. Continue se pesando uma vez por semana."
              : eta
                ? `No ritmo das últimas semanas, você chega por volta de ${dayText(eta)}.`
                : "O ritmo das últimas semanas ainda não leva até a meta."}
          </p>
        </div>
        <button
          type="button"
          onClick={onGoal}
          className="inline-flex h-10 items-center gap-2 !rounded-xl bg-muted px-4 text-[13px] font-semibold transition hover:bg-muted/70"
        >
          <Flag size={15} /> Ajustar meta
        </button>
      </div>
      <div className="relative mx-2 mt-12 h-3 rounded-full bg-muted sm:mx-5">
        <i
          className="nv-grow-x block h-full rounded-full bg-gradient-to-r from-[#0d9488] to-[#8b5cf6]"
          style={{ width: `${j.pct}%` }}
        />
        <span
          className="nv-walker absolute -top-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-foreground px-3 py-1 text-[13px] font-bold tabular-nums text-background after:absolute after:left-1/2 after:top-full after:size-2 after:-translate-x-1/2 after:-translate-y-1 after:rotate-45 after:bg-foreground"
          style={{ left: `${left}%` }}
        >
          <CountText>{`${kgText(j.now)} kg`}</CountText>
        </span>
        {j.milestones.map((m, i) => (
          <button
            key={m.at}
            type="button"
            disabled={!m.reached}
            onClick={() => m.reached && onPick(m.reached)}
            aria-label={`Etapa de ${kgText(m.kg)} kg${m.reached ? `, alcançada em ${dayText(m.reached)}` : ""}`}
            className={`nv-meal-card absolute top-1/2 grid !size-7 !min-h-0 -translate-x-1/2 -translate-y-1/2 place-items-center !rounded-full border-2 !p-0 ${m.reached ? "border-card bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground"}`}
            style={{
              left: `${m.at}%`,
              animationDelay: `${200 + i * 110}ms`,
              translate: "-50% -50%",
              transform: "none",
            }}
          >
            {m.reached ? <Check size={14} /> : i === 3 ? <Flag size={13} /> : null}
          </button>
        ))}
      </div>
      <div className="relative mx-2 mt-4 h-10 text-[13px] sm:mx-5">
        <p className="absolute left-0 -translate-x-2 leading-tight">
          <b className="tabular-nums">{kgText(j.start)}</b>
          <span className="block text-xs text-muted-foreground">início</span>
        </p>
        {j.milestones.map((m, i) => (
          <p
            key={m.at}
            className={`absolute leading-tight ${i === 3 ? "translate-x-2 text-right" : "-translate-x-1/2 text-center"}`}
            style={i === 3 ? { right: 0 } : { left: `${m.at}%` }}
          >
            <b className="tabular-nums">{kgText(m.kg)}</b>
            <span className="block whitespace-nowrap text-xs text-muted-foreground">
              {m.reached ? dayText(m.reached, false) : i === 3 ? "meta" : ""}
            </span>
          </p>
        ))}
      </div>
    </section>
  );
}

/** Ritmo semanal numa régua: o trecho verde vai até 1% do peso por semana, limite usual de perda segura. */
function Pace({ kg, trend }: { kg: number; trend: number | null }) {
  const safe = kg * 0.01;
  const reach = Math.max(safe * 1.6, Math.abs(trend ?? 0) * 1.15);
  const pos = (v: number) => 50 + (v / reach) * 50;
  const text =
    trend === null
      ? "Registre pelo menos três pesagens para medir o ritmo."
      : trend < -safe
        ? "Queda rápida. Acima de 1% do peso por semana vale conversar com um profissional."
        : trend > safe * 0.5
          ? "Subida rápida. Confira se houve inchaço, mudança na alimentação ou remédio novo."
          : Math.abs(trend) < 0.05
            ? "Peso estável nas últimas semanas."
            : "Dentro de um ritmo gradual.";
  return (
    <section className={card} aria-label="Ritmo atual">
      <h3 className="flex items-center gap-2 text-base font-bold">
        <Gauge size={18} className="text-primary" /> Ritmo
      </h3>
      <p className="mt-1 font-display text-3xl font-bold tabular-nums">
        {trend === null ? "Sem dados" : signed(trend, 2)}
        {trend !== null && (
          <span className="ml-1.5 text-sm font-semibold text-muted-foreground">kg por semana</span>
        )}
      </p>
      <div className="relative mt-4 h-2.5 rounded-full bg-muted" aria-hidden="true">
        <i
          className="absolute inset-y-0 rounded-full bg-emerald-500/45"
          style={{ left: `${pos(-safe)}%`, width: `${pos(safe * 0.5) - pos(-safe)}%` }}
        />
        <i className="absolute -inset-y-1 left-1/2 w-0.5 -translate-x-1/2 bg-foreground/40" />
        {trend !== null && (
          <i
            className="nv-walker absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-card bg-foreground shadow"
            style={{ left: `${pos(trend)}%` }}
          />
        )}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-muted-foreground">
        <span>perdendo</span>
        <span>estável</span>
        <span>ganhando</span>
      </div>
      <p className="mt-2 text-[13px] text-muted-foreground">{text}</p>
    </section>
  );
}

/** Régua do IMC: tocar numa faixa mostra a quantos quilos ela corresponde na altura da pessoa. */
export function BmiCard({
  kg,
  heightCm,
  adult,
}: {
  kg: number;
  heightCm: number | null;
  adult: boolean;
}) {
  const [open, setOpen] = useState<number | null>(null);
  if (!heightCm) return null;
  const bmi = bmiOf(kg, heightCm);
  if (!adult)
    return (
      <section className={card} aria-label="IMC">
        <h3 className="text-base font-bold">IMC {kgText(bmi)}</h3>
        <p className="mt-2 text-sm text-muted-foreground">
          Antes dos 18 anos o IMC é avaliado pela curva de idade e sexo. Leve este número ao
          pediatra.
        </p>
      </section>
    );
  const current = BMI_BANDS.findIndex((b) => bmi < b.to);
  const active = open ?? current;
  const band = BMI_BANDS[active];
  const kgAt = (v: number) => kgText(v * (heightCm / 100) ** 2, 0);
  const LO = 15,
    HI = 43;
  const width = (b: (typeof BMI_BANDS)[number]) =>
    ((Math.min(HI, b.to) - Math.max(LO, b.from)) / (HI - LO)) * 100;
  return (
    <section className={card} aria-label="Classificação do IMC">
      <h3 className="text-base font-bold">IMC</h3>
      <p className="mt-1 font-display text-3xl font-bold tabular-nums">
        <CountText>{kgText(bmi)}</CountText>
        <span className="ml-1.5 text-sm font-semibold text-muted-foreground">
          {bmiCategory(bmi).label.toLowerCase()}
        </span>
      </p>
      <div className="relative mt-4">
        <div className="flex gap-0.5">
          {BMI_BANDS.map((b, i) => (
            <button
              key={b.label}
              type="button"
              aria-current={i === active}
              aria-label={`${b.label}, IMC ${b.range}`}
              onClick={() => setOpen(i === open ? null : i)}
              className="group !min-h-0 !rounded-none !p-0 py-2"
              style={{ width: `${width(b)}%` }}
            >
              <i
                className={`block transition-all ${i === active ? "h-4" : "h-2.5 opacity-55 group-hover:opacity-90"} ${i === 0 ? "rounded-l-full" : i === 5 ? "rounded-r-full" : ""}`}
                style={{ background: b.color }}
              />
            </button>
          ))}
        </div>
        <i
          aria-hidden="true"
          className="nv-walker absolute -top-1 bottom-[-4px] w-1 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-card"
          style={{ left: `${((Math.min(HI, Math.max(LO, bmi)) - LO) / (HI - LO)) * 100}%` }}
        />
      </div>
      <p key={active} className="nv-swap-in mt-3 text-[13px] text-muted-foreground">
        <b className="text-foreground">{band.label}</b>, na sua altura:{" "}
        {active === 0
          ? `menos de ${kgAt(18.5)} kg`
          : active === 5
            ? `${kgAt(40)} kg ou mais`
            : `de ${kgAt(band.from)} a ${kgAt(band.to - 0.1)} kg`}
        .
      </p>
    </section>
  );
}

function Consistency({ points, onPick }: { points: Weighing[]; onPick: (day: string) => void }) {
  const weeks = weighingCalendar(points, acreDateKey(), 14);
  const withWeighing = weeks.filter((w) => w.some((d) => d.done)).length;
  return (
    <section className={`${card} md:max-xl:col-span-2`} aria-label="Constância">
      <h3 className="flex items-center gap-2 text-base font-bold">
        <CalendarCheck size={18} className="text-primary" /> Constância
      </h3>
      <p className="mt-1 font-display text-3xl font-bold tabular-nums">
        {withWeighing}
        <span className="ml-1.5 text-sm font-semibold text-muted-foreground">
          de {weeks.length} semanas com pesagem
        </span>
      </p>
      <div
        className="mt-3 grid max-w-md grid-flow-col gap-1"
        style={{ gridAutoColumns: "minmax(0,1fr)" }}
      >
        {weeks.map((w, i) => (
          <div key={w[0].day} className="grid gap-1">
            {w.map((d) =>
              d.done ? (
                <button
                  key={d.day}
                  type="button"
                  onClick={() => onPick(d.day)}
                  aria-label={`Pesagem em ${dayText(d.day)}`}
                  title={dayText(d.day)}
                  className="nv-meal-card !h-2.5 !min-h-0 w-full !rounded-[3px] bg-primary !p-0 transition hover:brightness-125"
                  style={{ animationDelay: `${i * 30}ms` }}
                />
              ) : (
                <i
                  key={d.day}
                  className={`h-2.5 rounded-[3px] ${d.future ? "bg-transparent" : "bg-muted"}`}
                />
              ),
            )}
          </div>
        ))}
      </div>
      <p className="mt-2 text-[13px] text-muted-foreground">
        Uma pesagem por semana, no mesmo dia e horário, já mostra a tendência.
      </p>
    </section>
  );
}
