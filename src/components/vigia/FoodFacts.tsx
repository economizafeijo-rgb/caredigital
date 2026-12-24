import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { shortFood } from "@/lib/day-plate";
import { foodHealth } from "@/lib/food-health";
import { foodMicros, microTargets, nutrientsFor, type Nutrients } from "@/lib/food-parser";
import { nutrientsInFood } from "@/lib/food-vitamins";
import type { Ingredient } from "@/lib/nutrition-catalog";
import { baseUnit, foodIsLiquid, MAX_PORTION } from "@/lib/portion-units";
import { FoodPhoto } from "./FoodPhoto";
import { MACROS } from "./RecipeViews";
import { PillTabs } from "./PillTabs";

const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");
const n1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
export type FactKey = "kcal" | "protein" | "carbs" | "fat" | "fiber";
export type DayTotals = { kcal: number; protein: number; carbs: number; fat: number };
export const FACTS: { key: FactKey; label: string; unit: string; color: string }[] = [
  { key: "kcal", label: "Calorias", unit: "kcal", color: "#10b981" },
  ...MACROS.map((m) => ({ key: m.key, label: m.label, unit: "g", color: m.color })),
  { key: "fiber", label: "Fibras", unit: "g", color: "#0ea5a4" },
];
const DAY = FACTS.slice(0, 4) as {
  key: keyof DayTotals;
  label: string;
  unit: string;
  color: string;
}[];

/** O que a porção faz com o dia: o que já entrou, o que ela soma e onde fica a meta. */
export function DayImpact({
  add,
  total,
  target,
}: {
  add: DayTotals;
  total: DayTotals;
  target: DayTotals;
}) {
  return (
    <div className="grid min-w-0 gap-2.5">
      <ul className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
        {DAY.map((r) => {
          const goal = target[r.key] || 1;
          const after = total[r.key] + add[r.key];
          const scale = Math.max(goal, after) * 1.04;
          const over = after > goal * 1.05;
          return (
            <li key={r.key} className="min-w-0 text-[13px]">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-semibold">
                  {r.label}{" "}
                  <span className="font-bold tabular-nums">
                    +{r.key === "kcal" ? n0(add.kcal) : n1(add[r.key])} {r.unit}
                  </span>
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {over
                    ? `passa ${n0(after - goal)} ${r.unit} da meta`
                    : `fica em ${n0(after)} de ${n0(goal)} ${r.unit}`}
                </span>
              </span>
              <span className="relative mt-1 block h-2.5 overflow-hidden rounded-full bg-foreground/10">
                <i
                  className="absolute inset-y-0 left-0 rounded-l-full opacity-40"
                  style={{ width: `${(total[r.key] / scale) * 100}%`, background: r.color }}
                />
                <i
                  className="absolute inset-y-0 rounded-r-full transition-[width,left] duration-500 ease-out"
                  style={{
                    left: `calc(${(total[r.key] / scale) * 100}% + 2px)`,
                    width: `${(add[r.key] / scale) * 100}%`,
                    background: r.color,
                  }}
                />
                <i
                  className="absolute inset-y-0 w-0.5 bg-foreground"
                  style={{ left: `${(goal / scale) * 100}%` }}
                />
              </span>
            </li>
          );
        })}
      </ul>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2 w-4 rounded-full bg-foreground/30" /> já comeu hoje
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2 w-4 rounded-full bg-foreground/80" /> esta porção
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-3 w-0.5 bg-foreground" /> meta do dia
        </span>
      </p>
    </div>
  );
}

/** Vitaminas, minerais e fibras da porção. Sem medição, o painel diz que falta o dado. */
export function MicroFacts({ food, n }: { food: Ingredient; n: Nutrients }) {
  const known = food.id in foodMicros;
  const rows = [
    ...(food.fiber === null ? [] : [{ label: "Fibras", unit: "g", v: n.fiber, ref: 25 }]),
    ...(known
      ? (Object.keys(microTargets) as (keyof typeof microTargets)[]).map((k) => ({
          label: microTargets[k].label,
          unit: microTargets[k].unit,
          v: n[k],
          ref: microTargets[k].target,
        }))
      : []),
  ];
  const highlights = nutrientsInFood(food.id);
  const [shown, setShown] = useState<string | null>(null);
  const detail = highlights.find((h) => h.key === shown);
  return (
    <div className="grid min-w-0 content-start gap-3">
      <div className="min-w-0">
        <h4 className="text-sm font-bold">Quanto do seu dia esta porção cobre</h4>
        <ul className="mt-1.5 grid grid-cols-2 gap-x-5 gap-y-2 sm:grid-cols-3">
          {rows.map((r) => {
            const pct = Math.round((r.v / r.ref) * 100);
            return (
              <li key={r.label} className="text-[13px]">
                <span className="flex justify-between gap-2">
                  <span className="text-muted-foreground">{r.label}</span>
                  <span className="tabular-nums">
                    {n1(r.v)} {r.unit} <b className="ml-1">{pct}%</b>
                  </span>
                </span>
                <span className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-foreground/10">
                  <i
                    className="block h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </span>
              </li>
            );
          })}
        </ul>
        {!known && (
          <p className="mt-2 text-[13px] text-muted-foreground">
            Ainda não temos as vitaminas e os minerais medidos deste alimento.
          </p>
        )}
      </div>
      {highlights.length > 0 && (
        <div className="min-w-0">
          <h4 className="text-sm font-bold">Destaques deste alimento</h4>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {highlights.map((h) => (
              <button
                key={h.key}
                type="button"
                aria-expanded={shown === h.key}
                onClick={() => setShown(shown === h.key ? null : h.key)}
                className={`inline-flex h-8 items-center gap-1 rounded-xl px-3 text-[13px] font-semibold ${shown === h.key ? "bg-primary/15" : "bg-muted hover:brightness-110"}`}
              >
                {h.name}
                <ChevronDown
                  size={14}
                  className={`transition-transform ${shown === h.key ? "rotate-180" : ""}`}
                />
              </button>
            ))}
          </div>
          {detail && (
            <p key={detail.key} className="nv-fade-in mt-1.5 text-[13px] text-muted-foreground">
              {detail.benefit} <span className="text-foreground">{detail.tip}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Alimentos do mesmo grupo lado a lado; tocar em um troca o alimento aberto. */
export function SimilarFoods({
  food,
  foods,
  onPick,
}: {
  food: Ingredient;
  foods: Ingredient[];
  onPick: (id: string) => void;
}) {
  const [by, setBy] = useState<FactKey>("protein");
  const m = FACTS.find((f) => f.key === by)!;
  const { rows, max, place, size } = useMemo(() => {
    const pool = foods
      .filter((f) => f.group === food.group && f[by] !== null)
      .sort((a, b) => (b[by] ?? 0) - (a[by] ?? 0));
    const at = pool.findIndex((f) => f.id === food.id);
    const top = pool.slice(0, 6);
    if (at >= 6) top[5] = food;
    return {
      rows: top,
      max: Math.max(0.1, ...top.map((f) => f[by] ?? 0)),
      place: at + 1,
      size: pool.length,
    };
  }, [foods, food, by]);
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-muted-foreground">
          {place > 0
            ? `${shortFood(food.name)} é o ${place}º de ${size} no grupo em ${m.label.toLowerCase()}, por 100 ${baseUnit(food)}.`
            : "Valores por 100 g."}
        </p>
        <PillTabs
          value={by}
          onChange={setBy}
          label="Comparar por"
          options={FACTS.map((f) => ({ value: f.key, label: f.label }))}
        />
      </div>
      <ul className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 max-sm:[&>li:nth-child(4)]:hidden max-sm:[&>li:nth-child(5)]:hidden">
        {rows.map((f) => {
          const on = f.id === food.id;
          return (
            <li key={f.id} className="min-w-0">
              <button
                type="button"
                aria-current={on ? "true" : undefined}
                onClick={() => onPick(f.id)}
                className={`flex w-full min-w-0 items-center gap-3 !rounded-xl px-1.5 py-1 text-left transition-colors ${on ? "bg-primary/10" : "hover:bg-muted"}`}
              >
                <FoodPhoto name={f.name} className="size-8" />
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-2 text-[13px]">
                    <span className={`truncate ${on ? "font-bold" : "font-medium"}`}>
                      {shortFood(f.name)}
                    </span>
                    <b className="shrink-0 tabular-nums">
                      {n1(f[by] ?? 0)} {m.unit}
                    </b>
                  </span>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-foreground/10">
                    <i
                      className="block h-full rounded-full transition-[width] duration-500 ease-out"
                      style={{ width: `${((f[by] ?? 0) / max) * 100}%`, background: m.color }}
                    />
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const PRESETS: Record<FactKey, number[]> = {
  kcal: [100, 200, 300, 500],
  protein: [10, 20, 30, 50],
  carbs: [15, 30, 60, 90],
  fat: [5, 10, 15, 20],
  fiber: [3, 5, 8, 10],
};
/** Caminho inverso: a pessoa diz quanto quer de um nutriente e recebe a quantidade do alimento. */
export function NeedCalculator({
  food,
  foods,
  left,
  onUse,
  onPick,
}: {
  food: Ingredient;
  foods: Ingredient[];
  /** Quanto falta hoje para cada meta. */
  left?: DayTotals;
  onUse: (amount: number) => void;
  onPick: (id: string) => void;
}) {
  const [key, setKey] = useState<FactKey>("protein");
  const [want, setWant] = useState("30");
  const m = FACTS.find((f) => f.key === key)!;
  const per100 = food[key] ?? 0;
  const goal = Math.max(0, Number(want.replace(",", ".")) || 0);
  const need = per100 > 0 && goal > 0 ? Math.ceil((goal / per100) * 20) * 5 : null;
  const unit = baseUnit(food);
  const missing = left && key !== "fiber" ? Math.round(left[key]) : 0;
  const better = useMemo(
    () =>
      foods
        .filter(
          (f) =>
            f.id !== food.id &&
            foodIsLiquid(f) === foodIsLiquid(food) &&
            (f[key] ?? 0) > per100 * 1.5 &&
            foodHealth(f).level === "frequente",
        )
        .sort((a, b) => (b[key] ?? 0) - (a[key] ?? 0))
        .slice(0, 3),
    [foods, food, key, per100],
  );
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 md:gap-6">
      <div className="grid min-w-0 content-start gap-2">
        <PillTabs
          value={key}
          onChange={(k) => {
            setKey(k);
            setWant(String(PRESETS[k][2]));
          }}
          label="Nutriente desejado"
          className="justify-self-start"
          options={FACTS.map((f) => ({ value: f.key, label: f.label }))}
        />
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm font-semibold">
            Quero
            <input
              autoComplete="off"
              inputMode="decimal"
              value={want}
              onChange={(e) => setWant(e.target.value)}
              aria-label={`Quantidade desejada de ${m.label.toLowerCase()}`}
              className="h-9 w-16 !rounded-xl border border-border bg-background text-center text-base font-bold tabular-nums"
            />
            {m.unit}
          </label>
          {PRESETS[key].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setWant(String(v))}
              className="h-9 rounded-xl bg-muted px-3 text-[13px] font-semibold tabular-nums hover:brightness-110"
            >
              {v}
            </button>
          ))}
          {missing > 0 && (
            <button
              type="button"
              onClick={() => setWant(String(missing))}
              className="h-9 rounded-xl px-3 text-[13px] font-semibold text-primary hover:bg-primary/10"
            >
              Falta hoje: {n0(missing)} {m.unit}
            </button>
          )}
        </div>
        <div aria-live="polite" className="rounded-2xl bg-muted/60 px-4 py-2.5">
          {need === null ? (
            <p className="text-sm">
              {goal > 0
                ? `${shortFood(food.name)} não tem ${m.label.toLowerCase()}. Escolha outro alimento.`
                : "Digite quanto você quer."}
            </p>
          ) : need > MAX_PORTION ? (
            <p className="text-sm">
              Seriam {n0(need)} {unit}, quantidade fora do razoável. Prefira um alimento mais rico
              em {m.label.toLowerCase()}.
            </p>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Coma cerca de
                <span className="block font-display text-2xl font-extrabold tabular-nums text-foreground">
                  {n0(need)} {unit}
                </span>
                {key !== "kcal" && `e receba ${n0(((food.kcal ?? 0) * need) / 100)} kcal junto`}
              </p>
              <button
                type="button"
                onClick={() => onUse(need)}
                className="h-10 rounded-xl bg-primary px-4 text-[13px] font-bold text-primary-foreground hover:brightness-110"
              >
                Usar esta quantidade
              </button>
            </div>
          )}
        </div>
      </div>
      {better.length > 0 && (
        <div className="min-w-0">
          <h4 className="text-sm font-bold">Com menos quantidade você chega lá</h4>
          <ul className="mt-1.5 grid gap-1">
            {better.map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  onClick={() => onPick(f.id)}
                  className="flex w-full min-w-0 items-center gap-3 !rounded-xl px-1.5 py-1 text-left hover:bg-muted"
                >
                  <FoodPhoto name={f.name} className="size-8" />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">
                    {shortFood(f.name)}
                  </span>
                  <span className="text-[13px] tabular-nums text-muted-foreground">
                    {goal > 0
                      ? `${n0(Math.ceil((goal / (f[key] || 1)) * 20) * 5)} ${unit}`
                      : `${n1(f[key] ?? 0)} ${m.unit}/100 ${unit}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
