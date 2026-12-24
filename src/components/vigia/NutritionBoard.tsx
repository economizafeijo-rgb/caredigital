import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { reminderClock } from "@/lib/care-reminders";
import { entryItems, entryNutrients, mealTitle, mergeItems } from "@/lib/day-plate";
import { microTargets, type Nutrients } from "@/lib/food-parser";
import type { DailyNutrition } from "./DailyNutritionPanel";
import { FoodPhoto } from "./FoodPhoto";
import { MACRO_COLORS } from "./MacroBreakdown";
import { NutritionDayChart } from "./NutritionDayChart";
import { NutritionGuardPanel, NutritionHabitsCard } from "./NutritionGuard";
import { PillTabs } from "./PillTabs";

const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");
const n1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: v < 10 ? 1 : 0 });

const VIEWS = [
  { value: "limites", label: "Limites do dia" },
  { value: "vitaminas", label: "Vitaminas e minerais" },
  { value: "horas", label: "Ao longo do dia" },
  { value: "refeicoes", label: "Por refeição" },
  { value: "habitos", label: "Hábitos" },
] as const;
type View = (typeof VIEWS)[number]["value"];

/** Aba Nutrição: uma visão por vez, escolhida no topo. */
export function NutritionBoard({
  data,
  patientId,
  ownerId,
  revision,
}: {
  data: DailyNutrition;
  patientId: string;
  ownerId: string;
  revision: number;
}) {
  const [view, setView] = useState<View>("limites");
  return (
    <div className="grid min-w-0 content-start gap-3">
      <div className="-mx-1 overflow-x-auto px-1 [scrollbar-width:none]">
        <PillTabs
          value={view}
          options={VIEWS}
          onChange={setView}
          label="O que ver da nutrição"
          className="!max-w-none [&_button]:!h-9 [&_button]:!px-3.5 [&_button]:!text-[13px]"
        />
      </div>
      <div key={view} className="nv-fade-in min-w-0">
        {view === "limites" && <NutritionGuardPanel data={data} />}
        {view === "vitaminas" && <NutrientBoard data={data} />}
        {view === "horas" && <NutritionDayChart data={data} />}
        {view === "refeicoes" && <MealBars data={data} />}
        {view === "habitos" && (
          <NutritionHabitsCard patientId={patientId} ownerId={ownerId} revision={revision} />
        )}
      </div>
    </div>
  );
}

type MicroKey = "fiber" | keyof typeof microTargets;
/** O que cada nutriente faz e onde encontrar, com alimentos comuns e regionais. */
const MICROS: { key: MicroKey; label: string; unit: string; does: string; foods: string[] }[] = [
  {
    key: "fiber",
    label: "Fibras",
    unit: "g",
    does: "Ajudam o intestino e prolongam a saciedade.",
    foods: ["Feijão", "Aveia", "Mamão", "Banana", "Pão integral", "Legumes"],
  },
  {
    key: "vitC",
    label: "Vitamina C",
    unit: "mg",
    does: "Participa da imunidade e ajuda a absorver o ferro dos vegetais.",
    foods: ["Acerola", "Laranja", "Caju", "Goiaba", "Limão"],
  },
  {
    key: "vitA",
    label: "Vitamina A",
    unit: "mcg",
    does: "Importante para a visão, a pele e a imunidade.",
    foods: ["Cenoura", "Abóbora", "Manga", "Ovo", "Couve"],
  },
  {
    key: "calcium",
    label: "Cálcio",
    unit: "mg",
    does: "Forma ossos e dentes e participa da contração muscular.",
    foods: ["Leite", "Iogurte", "Queijo", "Sardinha", "Couve"],
  },
  {
    key: "iron",
    label: "Ferro",
    unit: "mg",
    does: "Leva oxigênio pelo sangue. A falta pode causar cansaço.",
    foods: ["Feijão", "Carne magra", "Fígado", "Lentilha", "Espinafre"],
  },
  {
    key: "potassium",
    label: "Potássio",
    unit: "mg",
    does: "Ajuda a controlar a pressão e o trabalho dos músculos.",
    foods: ["Banana", "Feijão", "Batata-doce", "Água de coco", "Abacate"],
  },
];

/** Vitaminas e minerais: escolha um e veja de onde veio e como completar. */
function NutrientBoard({ data }: { data: DailyNutrition }) {
  const rows = MICROS.map((m) => {
    const ref = m.key === "fiber" ? data.target.fiber : microTargets[m.key].target;
    const value = data.total[m.key as keyof Nutrients];
    return { ...m, ref, value, pct: ref ? Math.round((value / ref) * 100) : 0 };
  });
  const [sel, setSel] = useState<MicroKey | null>(null);
  // Sem escolha, abre no que está mais longe da referência.
  const cur = rows.find((r) => r.key === sel) ?? rows.reduce((a, r) => (r.pct < a.pct ? r : a));
  const sources = useMemo(
    () =>
      mergeItems(data.entries)
        .filter((i) => i.n[cur.key] > 0)
        .sort((a, b) => b.n[cur.key] - a.n[cur.key])
        .slice(0, 6),
    [data.entries, cur.key],
  );
  const left = cur.ref - cur.value;
  return (
    <section
      aria-label="Vitaminas e minerais"
      className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]"
    >
      <div role="group" aria-label="Escolher nutriente" className="grid content-start gap-1">
        {rows.map((r) => {
          const on = r.key === cur.key;
          return (
            <button
              key={r.key}
              type="button"
              aria-pressed={on}
              onClick={() => setSel(r.key)}
              className={`grid gap-1.5 rounded-xl px-3 py-2.5 text-left transition-colors ${on ? "bg-card ring-1 ring-foreground/25" : "hover:bg-card"}`}
            >
              <span className="flex items-baseline justify-between gap-2 text-sm">
                <span className={on ? "font-bold" : "font-medium"}>{r.label}</span>
                <span className="tabular-nums">
                  <b>{r.pct}%</b>
                  <span className="ml-2 text-[13px] text-muted-foreground">
                    {n1(r.value)} de {n0(r.ref)} {r.unit}
                  </span>
                </span>
              </span>
              <span className="h-2 overflow-hidden rounded-full bg-foreground/10">
                <i
                  className="block h-full rounded-full bg-primary transition-[width] duration-700 ease-out"
                  style={{ width: `${Math.min(100, r.pct)}%` }}
                />
              </span>
            </button>
          );
        })}
      </div>
      <div className="min-w-0 rounded-2xl border border-border bg-card p-4">
        <h3 className="text-lg font-bold leading-tight">
          {left > 0
            ? `Faltam ${n1(left)} ${cur.unit} de ${cur.label.toLowerCase()}`
            : `${cur.label}: referência do dia alcançada`}
        </h3>
        <p className="mt-1 text-[13px] text-muted-foreground">{cur.does}</p>
        <h4 className="mt-4 text-sm font-bold">De onde veio hoje</h4>
        {sources.length ? (
          <ul className="mt-1.5 grid gap-x-5 lg:grid-cols-2">
            {sources.map((i) => (
              <li key={i.key} className="flex items-center gap-3 py-1.5">
                <FoodPhoto name={i.name} className="size-10" />
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-2 text-[13px]">
                    <span className="truncate font-semibold">{i.name}</span>
                    <b className="shrink-0 tabular-nums">
                      {n1(i.n[cur.key])} {cur.unit}
                    </b>
                  </span>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-foreground/10">
                    <i
                      className="block h-full rounded-full bg-primary"
                      style={{ width: `${(i.n[cur.key] / sources[0].n[cur.key]) * 100}%` }}
                    />
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-[13px] text-muted-foreground">
            Nenhum registro de hoje traz {cur.label.toLowerCase()}.
          </p>
        )}
        <h4 className="mt-4 text-sm font-bold">
          {left > 0 ? "Alimentos que ajudam a completar" : "Outras boas fontes"}
        </h4>
        <ul className="mt-2 flex flex-wrap gap-2">
          {cur.foods.map((f) => (
            <li
              key={f}
              className="flex items-center gap-2 rounded-xl bg-muted/60 py-1 pl-1 pr-3 text-[13px] font-medium"
            >
              <FoodPhoto name={f} className="size-9 !rounded-lg" />
              {f}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">
          Valores estimados pela tabela nutricional. Não substituem exame nem orientação médica.
        </p>
      </div>
    </section>
  );
}

const MACROS = [
  { key: "protein", label: "Proteína", color: MACRO_COLORS.protein, kcal: 4 },
  { key: "carbs", label: "Carboidrato", color: MACRO_COLORS.carbs, kcal: 4 },
  { key: "fat", label: "Gordura", color: MACRO_COLORS.fat, kcal: 9 },
] as const;

/** Quanto cada registro somou: barras na mesma escala, abertas por alimento ao tocar. */
function MealBars({ data }: { data: DailyNutrition }) {
  const [open, setOpen] = useState<number | null>(null);
  const rows = data.entries
    .slice()
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .map((e) => {
      const [h, m] = reminderClock(e.at).split(":").map(Number);
      return {
        e,
        n: entryNutrients(e),
        title: mealTitle(e, h + m / 60),
        items: entryItems(e).sort((a, b) => b.n.kcal - a.n.kcal),
      };
    });
  const max = Math.max(1, ...rows.map((r) => r.n.kcal));
  if (!rows.length)
    return (
      <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        Registre uma refeição para comparar quanto cada uma somou.
      </p>
    );
  return (
    <section
      aria-label="Contribuição de cada refeição"
      className="min-w-0 rounded-2xl border border-border bg-card p-4"
    >
      <header className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-base font-bold">Quanto cada refeição somou</h3>
        <ul className="flex flex-wrap gap-x-4 text-[13px] text-muted-foreground">
          {MACROS.map((m) => (
            <li key={m.key} className="flex items-center gap-1.5">
              <i className="size-2.5 rounded-full" style={{ background: m.color }} />
              {m.label}
            </li>
          ))}
        </ul>
      </header>
      <ul className="divide-y divide-border/70">
        {rows.map((r, i) => {
          const on = open === i;
          const kcal = MACROS.reduce((a, m) => a + r.n[m.key] * m.kcal, 0) || 1;
          return (
            <li key={i}>
              <button
                type="button"
                aria-expanded={on}
                onClick={() => setOpen(on ? null : i)}
                className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2.5 text-left"
              >
                <FoodPhoto name={r.items[0].name} className="size-12" />
                <span className="min-w-0">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-bold">
                      {r.title}
                      <span className="ml-2 font-medium tabular-nums text-muted-foreground">
                        {reminderClock(r.e.at)}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm tabular-nums">
                      <b>{n0(r.n.kcal)} kcal</b>
                      <span className="ml-2 text-muted-foreground">
                        {Math.round((r.n.kcal / (data.total.kcal || 1)) * 100)}%
                      </span>
                    </span>
                  </span>
                  <span
                    className="mt-1.5 flex h-3 gap-0.5 transition-[width] duration-700 ease-out"
                    style={{ width: `${Math.max(1.5, (r.n.kcal / max) * 100)}%` }}
                  >
                    {MACROS.map((m) => (
                      <i
                        key={m.key}
                        title={`${m.label}: ${n1(r.n[m.key])} g`}
                        className="h-full first:rounded-l last:rounded-r"
                        style={{
                          flex: `${Math.max(0.001, (r.n[m.key] * m.kcal) / kcal)} 0 0`,
                          background: m.color,
                        }}
                      />
                    ))}
                  </span>
                </span>
                <ChevronDown
                  size={18}
                  aria-hidden="true"
                  className={`text-muted-foreground transition-transform ${on ? "rotate-180" : ""}`}
                />
              </button>
              {on && (
                <div className="nv-fade-in pb-3 sm:pl-[3.75rem]">
                  <p className="text-[13px] tabular-nums text-muted-foreground">
                    {MACROS.map((m) => `${m.label} ${n1(r.n[m.key])} g`).join(" · ")}
                  </p>
                  <ul className="mt-1.5 grid gap-x-6 md:grid-cols-2">
                    {r.items.map((f, j) => (
                      <li key={j} className="flex items-center gap-2.5 py-1 text-[13px]">
                        <FoodPhoto name={f.name} className="size-9" />
                        <span className="min-w-0 flex-1 truncate font-medium">{f.name}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {f.qty > 0 && `${n0(f.qty)} ${f.unit}`}
                        </span>
                        <b className="w-16 text-right tabular-nums">{n0(f.n.kcal)} kcal</b>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
