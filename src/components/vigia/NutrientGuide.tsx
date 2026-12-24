import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { shortFood } from "@/lib/day-plate";
import { foodHealth } from "@/lib/food-health";
import { foodMicros } from "@/lib/food-parser";
import { foodPhoto } from "@/lib/food-photo";
import { amdr, guideGoals, macroInfo, micros, type GuideGoalKey } from "@/lib/nutrient-guide";
import { ingredients, type Goal, type Ingredient } from "@/lib/nutrition-catalog";
import { foodIsLiquid, startAmount } from "@/lib/portion-units";
import { CountText } from "./CountText";
import { FoodPhoto } from "./FoodPhoto";
import { GainPlanner } from "./GainPlanner";
import { MACRO_COLORS } from "./MacroBreakdown";
import { PillTabs } from "./PillTabs";

type MacroKey = keyof typeof macroInfo;
const MACRO_KEYS: MacroKey[] = ["protein", "carbs", "fat"];
const KCAL = { protein: 4, carbs: 4, fat: 9 };
const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");
const n1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const GOAL_FROM: Record<Goal, GuideGoalKey> = {
  equilibrio: "manutencao",
  emagrecimento: "emagrecer",
  ganho_peso: "ganho_peso",
  hipertrofia: "hipertrofia",
};
/** Posição do nutriente na tabela de vitaminas e minerais medidos. */
const MICRO_AT: Record<string, [number, string]> = {
  vitc: [0, "mg"],
  vita: [1, "mcg"],
  calcio: [2, "mg"],
  ferro: [3, "mg"],
  potassio: [4, "mg"],
};
type Rich = { food: Ingredient; amount: number; value: number };
const good = ingredients.filter(
  (f) => !foodIsLiquid(f) && foodPhoto(f.name) && foodHealth(f).level === "frequente",
);
/** Alimentos que mais entregam o nutriente na porção usual, um por foto para variar. */
function richest(per100: (f: Ingredient) => number, size: number): Rich[] {
  const seen = new Set<string>();
  return good
    .map((food) => {
      const amount = startAmount(food);
      return { food, amount, value: (per100(food) * amount) / 100 };
    })
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value)
    .filter((x) => {
      const photo = foodPhoto(x.food.name)!;
      if (seen.has(photo)) return false;
      seen.add(photo);
      return true;
    })
    .slice(0, size);
}

const REFERENCES = [
  ["DRIs: proteína", "https://nap.edu/read/11537/chapter/14"],
  ["DRIs: carboidratos", "https://pmc.ncbi.nlm.nih.gov/articles/PMC9314892/table/tbl1"],
  ["OMS: alimentação saudável", "https://www.who.int/news-room/fact-sheets/detail/healthy-diet"],
  ["ISSN: proteína e exercício", "https://pubmed.ncbi.nlm.nih.gov/28642676/"],
  ["ISSN: dietas e composição corporal", "https://pubmed.ncbi.nlm.nih.gov/28630601/"],
  ["Revisão: ganho de peso em atletas", "https://pubmed.ncbi.nlm.nih.gov/35233712/"],
  [
    "NHS: ganhar peso",
    "https://www.nhs.uk/live-well/healthy-weight/keeping-your-weight-up-in-later-life/",
  ],
  [
    "ACSM: nutrição e desempenho",
    "https://journals.lww.com/acsm-msse/Fulltext/2016/03000/Nutrition_and_Athletic_Performance.25.aspx",
  ],
  ["NIH ODS: gestação", "https://ods.od.nih.gov/factsheets/Pregnancy/"],
] as const;

/** Guia: como dividir a energia do dia e onde encontrar cada nutriente. */
export function NutrientGuide({
  objective,
  weightKg,
  kcal,
  onFood,
  sources,
}: {
  objective: Goal;
  weightKg: number | null;
  kcal: number | null;
  /** Abre o alimento na calculadora. */
  onFood: (id: string) => void;
  sources: readonly { title: string; url: string }[];
}) {
  const [goalKey, setGoalKey] = useState<GuideGoalKey>(GOAL_FROM[objective]);
  const [macro, setMacro] = useState<MacroKey>("protein");
  const [kind, setKind] = useState<"mineral" | "vitamina">("mineral");
  const [micro, setMicro] = useState<string | null>(null);
  const [weight, setWeight] = useState(weightKg ? String(weightKg).replace(".", ",") : "");
  const [typed, setTyped] = useState<string | null>(null);
  const energyText = typed ?? (kcal ? String(Math.round(kcal)) : "");
  const goal = guideGoals.find((g) => g.key === goalKey)!;
  const kg = Number(weight.replace(",", ".")) || 0;
  const energy = Number(energyText.replace(/\./g, "").replace(",", ".")) || 0;
  const share = (k: MacroKey) => goal.split[MACRO_KEYS.indexOf(k)];
  const gramsOf = (k: MacroKey) => (energy * share(k)) / 100 / KCAL[k];
  const foods = useMemo(() => richest((f) => f[macro] ?? 0, 8), [macro]);
  const info = macroInfo[macro];
  const [lo, hi] = goal.proteinKg;
  const field =
    "h-10 w-24 !rounded-xl border border-border bg-background px-3 text-base font-bold tabular-nums";

  return (
    <section aria-label="Guia de nutrientes" className="grid min-w-0 gap-3">
      <div className="grid min-w-0 gap-4 rounded-2xl border border-border bg-card p-4">
        <div className="flex min-w-0 flex-wrap items-end justify-between gap-3">
          <label className="min-w-0 text-[13px] font-semibold">
            Objetivo
            <select
              value={goalKey}
              onChange={(e) => setGoalKey(e.target.value as GuideGoalKey)}
              className="mt-1 block h-10 max-w-full !rounded-xl border border-border bg-background px-3 text-base font-bold"
            >
              {guideGoals.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-3">
            <label className="text-[13px] font-semibold">
              Peso (kg)
              <input
                autoComplete="off"
                inputMode="decimal"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                placeholder="70"
                className={`${field} mt-1 block`}
              />
            </label>
            <label className="text-[13px] font-semibold">
              Calorias por dia
              <input
                autoComplete="off"
                inputMode="numeric"
                value={energyText}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="2000"
                className={`${field} mt-1 block`}
              />
            </label>
          </div>
        </div>
        <p className="text-sm">{goal.summary}</p>
        <div
          role="group"
          aria-label="Divisão da energia do dia"
          className="flex h-24 min-w-0 gap-1 overflow-hidden rounded-2xl"
        >
          {MACRO_KEYS.map((k) => (
            <button
              key={k}
              type="button"
              aria-current={macro === k ? "true" : undefined}
              onClick={() => setMacro(k)}
              style={{
                flex: `${share(k)} 1 0`,
                background:
                  macro === k
                    ? MACRO_COLORS[k]
                    : `color-mix(in srgb, ${MACRO_COLORS[k]} 26%, var(--card))`,
              }}
              className={`grid min-w-0 content-center justify-items-start gap-0.5 !rounded-lg px-3 text-left transition-[flex-grow,background-color] duration-500 ease-out ${macro === k ? "text-black" : "text-foreground hover:brightness-110"}`}
            >
              <span className="font-display text-2xl font-extrabold leading-none tabular-nums">
                {share(k)}%
              </span>
              <span className="max-w-full truncate text-[13px] font-semibold">
                {macroInfo[k].name}
              </span>
              {energy > 0 && (
                <span className="max-w-full truncate text-xs tabular-nums">{n0(gramsOf(k))} g</span>
              )}
            </button>
          ))}
        </div>
        <div key={macro + goalKey} className="nv-fade-in grid min-w-0 gap-5 lg:grid-cols-2">
          <div className="grid min-w-0 content-start gap-3 text-sm leading-relaxed">
            <h3 className="text-lg font-bold leading-tight">
              {info.name}
              <span className="block text-[13px] font-medium text-muted-foreground">
                {info.kcal} kcal por grama. Faixa saudável: {amdr[macro][0]} a {amdr[macro][1]}% da
                energia.
              </span>
            </h3>
            {macro === "protein" && kg > 0 && (
              <p>
                <span className="font-display text-3xl font-extrabold tabular-nums">
                  <CountText>{`${n0(kg * lo)}${lo === hi ? "" : ` a ${n0(kg * hi)}`} g`}</CountText>
                </span>{" "}
                <span className="text-muted-foreground">
                  por dia para {n1(kg)} kg ({n1(lo)}
                  {lo === hi ? "" : ` a ${n1(hi)}`} g por kg)
                </span>
              </p>
            )}
            <p>{goal.actions[macro]}</p>
            <p className="text-muted-foreground">{info.role}</p>
            <p className="text-muted-foreground">{info.tip}</p>
          </div>
          <FoodSources
            title="Onde encontrar, na porção usual"
            foods={foods}
            unit="g"
            color={MACRO_COLORS[macro]}
            onFood={onFood}
          />
        </div>
      </div>

      {(goalKey === "hipertrofia" || goalKey === "ganho_peso") && (
        <GainPlanner
          weightKg={kg}
          maintenanceKcal={energy}
          proteinKg={goal.proteinKg}
          fatPct={goal.split[2]}
          mode={goalKey === "hipertrofia" ? "massa" : "peso"}
        />
      )}

      <div className="grid min-w-0 gap-3 rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold">Vitaminas e minerais</h3>
          <PillTabs
            value={kind}
            onChange={(k) => {
              setKind(k);
              setMicro(null);
            }}
            label="Tipo"
            className="[&_button]:!h-9 [&_button]:!text-[13px]"
            options={[
              { value: "mineral", label: "Minerais" },
              { value: "vitamina", label: "Vitaminas" },
            ]}
          />
        </div>
        <p className="text-sm">{goal.actions.micro}</p>
        <ul className="grid min-w-0 gap-x-6 md:grid-cols-2">
          {micros
            .filter((m) => m.kind === kind)
            .map((m) => {
              const open = micro === m.id;
              const at = MICRO_AT[m.id];
              return (
                <li key={m.id} className="min-w-0 border-b border-border/70">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setMicro(open ? null : m.id)}
                    className="flex w-full items-center justify-between gap-3 py-3 text-left"
                  >
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <b className="text-sm">{m.name}</b>
                        {goal.focus.includes(m.id) && (
                          <span className="rounded-lg bg-primary/15 px-2 py-0.5 text-xs font-semibold">
                            priorize neste objetivo
                          </span>
                        )}
                      </span>
                      <span className="text-[13px] text-muted-foreground">{m.role}</span>
                    </span>
                    <ChevronDown
                      size={18}
                      aria-hidden="true"
                      className={`shrink-0 text-muted-foreground transition-transform duration-300 ${open ? "rotate-180" : ""}`}
                    />
                  </button>
                  {open && (
                    <div className="nv-fade-in grid gap-2 pb-4 text-[13px]">
                      <p>
                        <b>Quanto por dia:</b> {m.ref}
                      </p>
                      <p>
                        <b>Onde encontrar:</b> {m.sources}
                      </p>
                      {m.note && <p className="text-muted-foreground">{m.note}</p>}
                      {at && (
                        <FoodSources
                          foods={richest((f) => foodMicros[f.id]?.[at[0]] ?? 0, 4)}
                          unit={at[1]}
                          color="var(--primary)"
                          onFood={onFood}
                        />
                      )}
                    </div>
                  )}
                </li>
              );
            })}
        </ul>
      </div>

      <div className="grid gap-2 px-1 text-[13px] leading-relaxed text-muted-foreground">
        <p>
          {goal.care} Conteúdo educativo para adultos saudáveis; não substitui nutricionista ou
          médico.
        </p>
        <details>
          <summary className="cursor-pointer font-semibold text-foreground">
            Fontes e método
          </summary>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            {[...REFERENCES, ...sources.map((s) => [s.title, s.url] as const)].map(
              ([title, url]) => (
                <li key={url}>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-2 hover:text-foreground"
                  >
                    {title}
                  </a>
                </li>
              ),
            )}
          </ul>
          <p className="mt-2">Valores dos alimentos: TACO, TBCA e estimativas próprias.</p>
        </details>
      </div>
    </section>
  );
}

function FoodSources({
  title,
  foods,
  unit,
  color,
  onFood,
}: {
  title?: string;
  foods: Rich[];
  unit: string;
  color: string;
  onFood: (id: string) => void;
}) {
  const max = foods[0]?.value ?? 1;
  return (
    <div className="min-w-0">
      {title && <h4 className="mb-1.5 text-sm font-bold">{title}</h4>}
      <ul className="grid min-w-0 gap-x-4 gap-y-0.5 sm:grid-cols-2">
        {foods.map(({ food, amount, value }) => (
          <li key={food.id} className="min-w-0">
            <button
              type="button"
              title="Abrir na calculadora"
              onClick={() => onFood(food.id)}
              className="flex w-full min-w-0 items-center gap-2.5 !rounded-xl p-1.5 text-left hover:bg-muted"
            >
              <FoodPhoto name={food.name} className="size-10" />
              <span className="min-w-0 flex-1">
                <span className="flex justify-between gap-2 text-[13px]">
                  <span className="truncate font-semibold">{shortFood(food.name)}</span>
                  <b className="shrink-0 tabular-nums">
                    {n1(value)} {unit}
                  </b>
                </span>
                <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-foreground/10">
                  <i
                    className="block h-full rounded-full"
                    style={{
                      width: `${(value / max) * 100}%`,
                      background: color,
                    }}
                  />
                </span>
                <span className="text-xs text-muted-foreground">em {n0(amount)} g</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
