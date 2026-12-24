import { EvoChart, EvoLegend } from "./EvoChart";
import { useMemo, useState } from "react";
import {
  measureUnit,
  microTargets,
  sumNutrients,
  type Micros,
  type Nutrients,
} from "@/lib/food-parser";
import { evaluateRisks } from "@/lib/nutrition-risk";
import { detectCaffeine, detectLactose, LACTOSE_THRESHOLDS } from "@/lib/intake-detect";
import { DEFAULT_LIMIT_MG } from "@/lib/caffeine";
import type { DailyNutrition } from "./DailyNutritionPanel";
import { MACRO_COLORS } from "./MacroBreakdown";

const tz = "America/Rio_Branco";
const hourOf = (iso: string) => {
  const p = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));
  return (
    Number(p.find((x) => x.type === "hour")?.value ?? 0) +
    Number(p.find((x) => x.type === "minute")?.value ?? 0) / 60
  );
};
const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");
const entryNutrients = (e: DailyNutrition["entries"][number]): Nutrients =>
  e.direct ?? sumNutrients(e.foods.map((f) => f.nutrients));

const LIMIT_KEYS = new Set(["sugar", "sodium", "caffeine", "lactose"]);

type DayEntry = DailyNutrition["entries"][number];

/** Açúcar, sódio, cafeína e lactose de um registro (estimativas pelos nomes e quantidades). */
function extrasOf(e: DayEntry, target: DailyNutrition["target"]) {
  const risks = evaluateRisks([e], { kcal: target.kcal, fat: target.fat });
  const val = (k: string) => risks.find((r) => r.key === k)?.value ?? 0;
  let caffeine = 0;
  let lactose = 0;
  const hit = (text: string, amount: number, kind?: string | null) => {
    caffeine += detectCaffeine(text, amount, kind)?.mg ?? 0;
    lactose += detectLactose(text, amount)?.g ?? 0;
  };
  if (e.entryType === "beverage") hit(e.text, e.amountMl ?? 0);
  else if (e.foodId && e.grams) hit(e.foodName ?? e.foodId.replace(/_/g, " "), e.grams);
  else for (const f of e.foods) hit(f.name, f.grams);
  return { sodium: val("sodium"), sugar: val("sugar"), caffeine, lactose };
}

type DayItem = { name: string; qty: string; v: Record<DayMetric["key"], number> };

/** De onde vem cada nutriente: um item por alimento (ou bebida, ou porção) do registro. */
function itemsOf(e: DayEntry, target: DailyNutrition["target"]): DayItem[] {
  const limits = { kcal: target.kcal, fat: target.fat };
  if (!e.direct && e.foods.length) {
    return e.foods.map((f) => {
      const risks = evaluateRisks([{ foods: [f], direct: null }], limits);
      const val = (k: string) => risks.find((r) => r.key === k)?.value ?? 0;
      return {
        name: f.name.split(",")[0].split("(")[0].trim(),
        qty: `${Math.round(f.grams)} ${measureUnit(f.id)}`,
        v: {
          ...f.nutrients,
          sodium: val("sodium"),
          sugar: val("sugar"),
          caffeine: detectCaffeine(f.name, f.grams)?.mg ?? 0,
          lactose: detectLactose(f.name, f.grams)?.g ?? 0,
        } as Record<DayMetric["key"], number>,
      };
    });
  }
  const n = entryNutrients(e);
  return [
    {
      name: (e.foodName ?? e.text ?? e.source).split(",")[0],
      qty: e.grams
        ? `${Math.round(e.grams)} ${measureUnit(e.foodId ?? "")}`
        : e.amountMl
          ? `${e.amountMl} ml`
          : "",
      v: { ...n, ...extrasOf(e, target) } as Record<DayMetric["key"], number>,
    },
  ];
}

type DayMetric = {
  key:
    | "kcal"
    | "protein"
    | "carbs"
    | "fat"
    | "fiber"
    | "sugar"
    | "sodium"
    | "caffeine"
    | "lactose"
    | keyof Micros;
  label: string;
  unit: string;
  color: string;
  target: number;
};

/** Evolução do dia: o acumulado de cada nutriente escolhido, com a meta de cada um. */
export function NutritionDayChart({ data }: { data: DailyNutrition }) {
  const { entries, target } = data;
  const H0 = 5,
    H1 = 24;
  const [sel, setSel] = useState<string>("kcal");
  const metrics = useMemo<DayMetric[]>(
    () => [
      { key: "kcal", label: "Calorias", unit: "kcal", color: "#10b981", target: target.kcal },
      {
        key: "protein",
        label: "Proteína",
        unit: "g",
        color: MACRO_COLORS.protein,
        target: target.protein,
      },
      {
        key: "carbs",
        label: "Carboidrato",
        unit: "g",
        color: MACRO_COLORS.carbs,
        target: target.carbs,
      },
      { key: "fat", label: "Gordura", unit: "g", color: MACRO_COLORS.fat, target: target.fat },
      { key: "fiber", label: "Fibras", unit: "g", color: "#a3e635", target: target.fiber },
      {
        key: "sugar",
        label: "Açúcar",
        unit: "g",
        color: "#f472b6",
        target: Math.max(25, Math.round((target.kcal * 0.1) / 4)),
      },
      { key: "sodium", label: "Sódio", unit: "mg", color: "#94a3b8", target: 2000 },
      { key: "caffeine", label: "Cafeína", unit: "mg", color: "#a16207", target: DEFAULT_LIMIT_MG },
      {
        key: "lactose",
        label: "Lactose",
        unit: "g",
        color: "#64748b",
        target: LACTOSE_THRESHOLDS.dayOk,
      },
      {
        key: "vitC",
        label: "Vit. C",
        unit: "mg",
        color: "#f59e0b",
        target: microTargets.vitC.target,
      },
      {
        key: "vitA",
        label: "Vit. A",
        unit: "mcg",
        color: "#fb7185",
        target: microTargets.vitA.target,
      },
      {
        key: "calcium",
        label: "Cálcio",
        unit: "mg",
        color: "#38bdf8",
        target: microTargets.calcium.target,
      },
      {
        key: "iron",
        label: "Ferro",
        unit: "mg",
        color: "#ef4444",
        target: microTargets.iron.target,
      },
      {
        key: "potassium",
        label: "Potássio",
        unit: "mg",
        color: "#c084fc",
        target: microTargets.potassium.target,
      },
    ],
    [target],
  );
  const points = useMemo(
    () =>
      entries
        .map((e) => {
          const items = itemsOf(e, target);
          const v = {} as Record<DayMetric["key"], number>;
          for (const it of items)
            for (const k of Object.keys(it.v) as DayMetric["key"][]) v[k] = (v[k] ?? 0) + it.v[k];
          return { h: hourOf(e.at), items, v, text: e.text };
        })
        .filter((p) => Object.values(p.v).some((x) => x > 0))
        .sort((a, b) => a.h - b.h),
    [entries, target],
  );
  const nowH = hourOf(new Date().toISOString());
  const active = metrics.filter((m) => m.key === sel);
  const single = active.length === 1;
  const totals = Object.fromEntries(
    metrics.map((m) => [m.key, points.reduce((a, p) => a + (p.v[m.key] ?? 0), 0)]),
  ) as Record<DayMetric["key"], number>;
  // Uma escala só: valor real quando há um nutriente; % da meta quando há vários.
  const k = (m: DayMetric) => (single || m.target <= 0 ? 1 : 100 / m.target);
  const fmtV = (v: number, m: DayMetric) =>
    `${v.toLocaleString("pt-BR", { maximumFractionDigits: v < 10 ? 1 : 0 })} ${m.unit}`;
  const lineOf = (m: DayMetric) => {
    const mine = points.filter((p) => (p.v[m.key] ?? 0) > 0);
    let acc = 0;
    const out = [
      { x: Math.min(H0, mine[0]?.h ?? H0), y: 0 },
      ...mine.map((p) => ({ x: p.h, y: (acc += p.v[m.key]) * k(m) })),
    ];
    if (nowH > out[out.length - 1].x) out.push({ x: nowH, y: acc * k(m) });
    return out;
  };
  const first = active[0] ?? metrics[0];
  const pace =
    single && first.key === "kcal" && target.kcal > 0
      ? [
          { x: H0, y: 0 },
          { x: 7, y: 0 },
          { x: 21, y: target.kcal },
          { x: H1, y: target.kcal },
        ]
      : [];
  const hm = (h: number) =>
    `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round((h % 1) * 60) % 60).padStart(2, "0")}`;
  const goalY = single ? first.target : 100;
  return (
    <figure className="grid min-w-0 gap-4 rounded-2xl border border-border bg-card p-4 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
      <ul
        aria-label="Escolher nutriente"
        className="flex gap-1.5 overflow-x-auto md:grid md:max-h-[22rem] md:content-start md:gap-0.5 md:overflow-y-auto md:pr-1"
      >
        {metrics.map((m) => {
          const v = totals[m.key];
          const pct = m.target > 0 ? (v / m.target) * 100 : 0;
          const on = sel === m.key;
          return (
            <li key={m.key} className="shrink-0">
              <button
                type="button"
                aria-pressed={on}
                onClick={() => setSel(m.key)}
                title={`${m.label}: ${fmtV(v, m)} de ${fmtV(m.target, m)}`}
                className={`grid w-full min-w-32 gap-1 rounded-xl px-2.5 py-1.5 text-left text-[13px] transition-colors ${on ? "bg-muted" : "hover:bg-muted/50"}`}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className={on ? "font-bold" : "font-medium text-muted-foreground"}>
                    {m.label}
                  </span>
                  <b className="tabular-nums">{Math.round(pct)}%</b>
                </span>
                <span className="h-1.5 overflow-hidden rounded-full bg-foreground/10">
                  <i
                    className="block h-full rounded-full transition-[width] duration-500"
                    style={{ width: `${Math.min(pct, 100)}%`, background: m.color }}
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="min-w-0">
        <figcaption className="mb-2 flex flex-wrap items-start justify-between gap-2">
          <span>
            <strong className="block text-base font-bold">{first.label} ao longo do dia</strong>
            <span className="text-[13px] tabular-nums text-muted-foreground">
              {points.length
                ? `${fmtV(totals[first.key], first)} de ${fmtV(first.target, first)}${LIMIT_KEYS.has(first.key) ? " (limite)" : ""}. Toque num ponto para ver os alimentos.`
                : "Os registros de hoje aparecem aqui"}
            </span>
          </span>
          {pace.length > 0 && (
            <EvoLegend items={[{ label: "Ritmo de referência", color: "#f97316", dashed: true }]} />
          )}
        </figcaption>
        <EvoChart
          height={260}
          ariaLabel={`Evolução do dia: ${active.map((m) => `${m.label} ${fmtV(totals[m.key], m)}`).join(", ")}`}
          xMin={H0}
          xMax={H1}
          xTicks={[6, 9, 12, 15, 18, 21, 24].map((h) => ({
            x: h,
            label: `${String(h % 24).padStart(2, "0")}h`,
          }))}
          formatX={hm}
          formatY={(v) => (single ? n0(v) : `${n0(v)}%`)}
          goal={
            goalY > 0
              ? {
                  y: goalY,
                  label: single ? `Meta ${fmtV(first.target, first)}` : "Meta do dia (100%)",
                  color: "#f97316",
                }
              : undefined
          }
          yFloor={goalY}
          nowX={nowH}
          persistTip
          series={[
            ...active.map((m) => ({
              id: m.key,
              label: single ? `Acumulado (${m.unit})` : `${m.label} (% da meta)`,
              color: m.color,
              points: lineOf(m),
              area: single,
              dots: true,
              live: true,
            })),
            ...(pace.length
              ? [
                  {
                    id: "pace",
                    label: "Referência",
                    color: "#f97316",
                    points: pace,
                    dashed: true,
                    linear: true,
                  },
                ]
              : []),
          ]}
          tip={(h) => {
            const upTo = points.filter((p) => p.h <= h + 1 / 120);
            const hit = points.filter((p) => Math.abs(p.h - h) < 1 / 120);
            return (
              <div className="mt-1.5 grid gap-1 border-t border-border pt-1.5">
                <ul className="grid gap-0.5">
                  {active.map((m) => {
                    const v = upTo.reduce((a, p) => a + (p.v[m.key] ?? 0), 0);
                    const pct = m.target > 0 ? Math.round((v / m.target) * 100) : 0;
                    return (
                      <li key={m.key} className="flex items-center gap-2">
                        <i
                          className="size-2 shrink-0 rounded-full"
                          style={{ background: m.color }}
                        />
                        <span className="truncate">{m.label}</span>
                        <strong className="ml-auto shrink-0 tabular-nums text-foreground">
                          {fmtV(v, m)} · {pct}%
                        </strong>
                      </li>
                    );
                  })}
                </ul>
                {hit.map((p, i) => {
                  const m = active[0];
                  const parts = p.items
                    .filter((it) => (it.v[m.key] ?? 0) > 0)
                    .sort((x, y) => y.v[m.key] - x.v[m.key]);
                  const sum = parts.reduce((acc, it) => acc + it.v[m.key], 0);
                  return (
                    <div key={i} className="border-t border-border/60 pt-1">
                      <p className="mb-0.5 text-[11px] text-muted-foreground">
                        De onde vem o(a) {m.label.toLowerCase()} deste registro
                      </p>
                      {parts.length ? (
                        <ul className="grid gap-0.5">
                          {parts.map((it, j) => (
                            <li key={j} className="flex items-baseline gap-2">
                              <span className="min-w-0 truncate font-semibold">
                                {it.name}
                                {it.qty && (
                                  <span className="font-normal text-muted-foreground">
                                    {" "}
                                    · {it.qty}
                                  </span>
                                )}
                              </span>
                              <strong className="ml-auto shrink-0 tabular-nums text-foreground">
                                {fmtV(it.v[m.key], m)}
                                <span className="font-normal text-muted-foreground">
                                  {" "}
                                  · {Math.round((it.v[m.key] / (sum || 1)) * 100)}%
                                </span>
                              </strong>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-muted-foreground">
                          Nada de {m.label.toLowerCase()} aqui.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          }}
        />
      </div>
    </figure>
  );
}
