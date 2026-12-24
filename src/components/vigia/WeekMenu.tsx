import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Minus, Plus, RefreshCw, Shuffle } from "lucide-react";
import { acreDateKey } from "@/lib/acre-time";
import { shortFood } from "@/lib/day-plate";
import { recipeTotals, type Goal, type Ingredient, type Recipe } from "@/lib/nutrition-catalog";
import { baseUnit } from "@/lib/portion-units";
import {
  menuTotals,
  nextOption,
  shoppingList,
  swapKey,
  WEEK,
  weekMenu,
  type MenuMeal,
  type MenuSwaps,
} from "@/lib/week-menu";
import { CountText } from "./CountText";
import { FoodCover } from "./FoodCover";
import { FoodPhoto } from "./FoodPhoto";
import { PillTabs } from "./PillTabs";
import { MACROS, MacroStrip, recipeNames } from "./RecipeViews";

const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");
type Targets = { kcal: number; protein: number; carbs: number; fat: number };
type Saved = { rotation: number; swaps: MenuSwaps; bought: string[]; people: number };
const EMPTY: Saved = { rotation: 0, swaps: {}, bought: [], people: 1 };

/** O cardápio montado pela pessoa fica guardado neste aparelho. */
function useSavedMenu(patientId: string) {
  const key = `nv-week-menu:${patientId}`;
  const [saved, setSaved] = useState<Saved>(EMPTY);
  useEffect(() => {
    try {
      setSaved({ ...EMPTY, ...JSON.parse(localStorage.getItem(key) ?? "{}") });
    } catch {
      setSaved(EMPTY);
    }
  }, [key]);
  const update = (patch: Partial<Saved>) =>
    setSaved((old) => {
      const next = { ...old, ...patch };
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* sem armazenamento: vale só enquanto a página estiver aberta */
      }
      return next;
    });
  return [saved, update] as const;
}

const todayIndex = () => (new Date(`${acreDateKey()}T12:00:00Z`).getUTCDay() + 6) % 7;

/** Cardápio de 7 dias: escolha o dia, troque refeições e leve a lista de compras. */
export function WeekMenu({
  patientId,
  options,
  goal,
  target,
  onOpen,
}: {
  patientId: string;
  options: Recipe[];
  goal: Goal;
  target: Targets;
  onOpen: (r: Recipe) => void;
}) {
  const [saved, update] = useSavedMenu(patientId);
  const [day, setDay] = useState(todayIndex);
  const [view, setView] = useState<"dia" | "semana" | "compras">("dia");
  const today = todayIndex();
  const week = useMemo(
    () => weekMenu(options, goal, saved.rotation, saved.swaps),
    [options, goal, saved.rotation, saved.swaps],
  );
  const meals = week[day];
  const total = menuTotals(meals);
  const swap = (m: MenuMeal) => {
    const next = nextOption(options, m.slot, m.recipe?.id);
    if (next) update({ swaps: { ...saved.swaps, [swapKey(day, m.slot)]: next.id } });
  };
  if (!options.length)
    return (
      <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
        Nenhuma receita combina com todas as suas restrições. Abra Preferências e libere algum
        ingrediente.
      </p>
    );
  return (
    <section aria-label="Cardápio da semana" className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PillTabs
          value={view}
          onChange={setView}
          label="Ver cardápio por"
          className="[&_button]:!h-9 [&_button]:!text-[13px]"
          options={[
            { value: "dia", label: "Dia" },
            { value: "semana", label: "Semana inteira" },
            { value: "compras", label: "Lista de compras" },
          ]}
        />
        {view !== "compras" && (
          <button
            type="button"
            onClick={() => update({ rotation: saved.rotation + 1, swaps: {}, bought: [] })}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-3 text-[13px] font-semibold hover:bg-muted"
          >
            <Shuffle size={15} /> Sugerir outra semana
          </button>
        )}
      </div>

      {view === "dia" && (
        <>
          <div
            role="tablist"
            aria-label="Dia da semana"
            className="flex min-w-0 snap-x gap-2 overflow-x-auto pb-1 [scrollbar-width:none]"
          >
            {week.map((d, i) => {
              const t = menuTotals(d);
              const on = i === day;
              return (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={(e) => {
                    setDay(i);
                    e.currentTarget.scrollIntoView?.({ inline: "nearest", block: "nearest" });
                  }}
                  className={`grid min-w-[6.75rem] flex-1 snap-start gap-1 !rounded-xl border px-2.5 py-1.5 text-left transition-colors ${on ? "border-primary bg-primary/10" : "border-border bg-card hover:border-foreground/25"}`}
                >
                  <span className="flex items-baseline justify-between gap-1">
                    <b className="text-[13px]">{WEEK[i]}</b>
                    {i === today && <span className="text-xs text-primary">hoje</span>}
                  </span>
                  <span className="flex flex-wrap items-center justify-between gap-1">
                    <span className="flex">
                      {d.map(
                        (m, j) =>
                          m.recipe && (
                            <FoodPhoto
                              key={j}
                              name={recipeNames(m.recipe)[0]}
                              className={`size-5 !rounded-full ring-1 ring-card ${j ? "-ml-1.5" : ""}`}
                            />
                          ),
                      )}
                    </span>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {n0(t.kcal)} kcal
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,1fr)_19rem]">
            <ul key={day} data-fit-list className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
              {meals.map((m, i) => (
                <li
                  key={m.slot}
                  className="nv-meal-card min-w-0"
                  style={{ animationDelay: `${i * 50}ms` }}
                >
                  <MenuCard meal={m} onOpen={onOpen} onSwap={() => swap(m)} />
                </li>
              ))}
            </ul>
            <DayBalance total={total} target={target} />
          </div>
        </>
      )}

      {view === "semana" && (
        <div className="min-w-0 overflow-x-auto pb-1">
          <div className="grid min-w-[58rem] grid-cols-7 gap-2">
            {week.map((d, i) => (
              <div key={i} className="grid min-w-0 content-start gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDay(i);
                    setView("dia");
                  }}
                  className="rounded-xl px-1 py-1 text-left hover:bg-muted"
                >
                  <b className="block text-[13px]">
                    {WEEK[i]}
                    {i === today && <span className="font-medium text-primary"> hoje</span>}
                  </b>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {n0(menuTotals(d).kcal)} kcal
                  </span>
                </button>
                {d.map(
                  (m) =>
                    m.recipe && (
                      <button
                        key={m.slot}
                        type="button"
                        aria-haspopup="dialog"
                        aria-label={`${WEEK[i]}, ${m.label}: ${m.recipe.title}`}
                        onClick={() => onOpen(m.recipe!)}
                        className="group flex min-w-0 flex-col overflow-hidden !rounded-xl border border-border bg-card text-left hover:border-foreground/25"
                      >
                        <span className="block h-16 w-full overflow-hidden">
                          <FoodCover names={recipeNames(m.recipe)} />
                        </span>
                        <span className="grid min-h-[4.5rem] content-start gap-0.5 p-2">
                          <span className="text-xs text-muted-foreground">{m.label}</span>
                          <span className="line-clamp-3 text-xs font-semibold leading-snug">
                            {m.recipe.title}
                          </span>
                        </span>
                      </button>
                    ),
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {view === "compras" && (
        <ShoppingList
          week={week}
          people={saved.people}
          bought={saved.bought}
          onPeople={(people) => update({ people })}
          onBought={(bought) => update({ bought })}
        />
      )}
    </section>
  );
}

function MenuCard({
  meal,
  onOpen,
  onSwap,
}: {
  meal: MenuMeal;
  onOpen: (r: Recipe) => void;
  onSwap: () => void;
}) {
  const r = meal.recipe;
  if (!r)
    return (
      <p className="grid h-full min-h-32 place-items-center rounded-2xl border border-dashed border-border p-4 text-center text-[13px] text-muted-foreground">
        {meal.label}: nenhuma receita com as suas restrições.
      </p>
    );
  const t = recipeTotals(r);
  return (
    <article className="flex h-full min-w-0 overflow-hidden rounded-2xl border border-border bg-card">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Ver receita: ${r.title}`}
        onClick={() => onOpen(r)}
        className="group relative w-28 shrink-0 overflow-hidden !rounded-none bg-muted sm:w-32"
      >
        <span key={r.id} className="nv-swap-in absolute inset-0">
          <FoodCover names={recipeNames(r).slice(0, 2)} />
        </span>
      </button>
      <div key={r.id} className="nv-swap-in flex min-w-0 flex-1 flex-col gap-1 p-2.5">
        <p className="text-[12.5px] text-muted-foreground">
          {meal.label}, {r.minutes} min
        </p>
        <h3 className="flex-1 text-sm font-bold leading-snug">{r.title}</h3>
        <p className="text-[12.5px] tabular-nums text-muted-foreground">
          <b className="text-foreground">{n0(t.kcal)}</b> kcal e{" "}
          <b className="text-foreground">{n0(t.protein)}</b> g de proteína
        </p>
        <MacroStrip n={t} />
        <div className="mt-1 flex gap-1.5">
          <button
            type="button"
            onClick={() => onOpen(r)}
            className="h-9 flex-1 rounded-xl bg-muted px-2 text-[13px] font-semibold hover:brightness-110"
          >
            Ver receita
          </button>
          <button
            type="button"
            onClick={onSwap}
            className="group/swap inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[13px] font-semibold text-primary hover:bg-primary/10"
          >
            <RefreshCw
              size={14}
              aria-hidden="true"
              className="transition-transform duration-500 group-active/swap:rotate-180 motion-reduce:transform-none"
            />
            Trocar
          </button>
        </div>
      </div>
    </article>
  );
}

/** Quanto o cardápio do dia entrega diante das metas da pessoa. */
function DayBalance({ total, target }: { total: Targets; target: Targets }) {
  const rows = [
    { key: "kcal" as const, label: "Calorias", unit: "kcal", color: "#10b981" },
    ...MACROS.map((m) => ({ key: m.key, label: m.label, unit: "g", color: m.color })),
  ];
  const gap = target.kcal - total.kcal;
  return (
    <aside
      aria-label="Balanço do dia"
      className="grid min-w-0 content-start gap-4 rounded-2xl border border-border bg-card p-4"
    >
      <div>
        <h3 className="text-sm font-bold">Se você seguir este dia</h3>
        <p className="mt-1 font-display text-3xl font-extrabold tabular-nums">
          <CountText>{n0(total.kcal)}</CountText>
          <span className="ml-1.5 text-sm font-semibold text-muted-foreground">
            de {n0(target.kcal)} kcal
          </span>
        </p>
      </div>
      <ul className="grid gap-3">
        {rows.map((r) => {
          const pct = target[r.key] ? (total[r.key] / target[r.key]) * 100 : 0;
          return (
            <li key={r.key} className="text-[13px]">
              <span className="flex justify-between gap-2">
                <span className="text-muted-foreground">{r.label}</span>
                <span className="tabular-nums">
                  <b>{n0(total[r.key])}</b>
                  <span className="text-muted-foreground">
                    {" "}
                    / {n0(target[r.key])} {r.unit}
                  </span>
                </span>
              </span>
              <span className="mt-1 block h-2 overflow-hidden rounded-full bg-foreground/10">
                <i
                  className="block h-full rounded-full transition-[width] duration-700 ease-out"
                  style={{ width: `${Math.min(100, pct)}%`, background: r.color }}
                />
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-[13px] leading-relaxed text-muted-foreground">
        {Math.abs(gap) <= target.kcal * 0.1
          ? "O dia fica perto da sua meta de calorias."
          : gap > 0
            ? `Ainda cabem cerca de ${n0(gap)} kcal: aumente as porções ou acrescente frutas e lanches.`
            : `Passa ${n0(-gap)} kcal da sua meta: troque uma refeição ou reduza as porções.`}
      </p>
    </aside>
  );
}

const AISLES: { group: Ingredient["group"]; label: string }[] = [
  { group: "proteinas", label: "Carnes, ovos e laticínios" },
  { group: "cereais", label: "Grãos e raízes" },
  { group: "legumes", label: "Legumes e verduras" },
  { group: "frutas", label: "Frutas" },
  { group: "bebidas", label: "Bebidas" },
];
const amountText = (v: number, unit: string) =>
  v >= 1000
    ? `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${unit === "ml" ? "litros" : "kg"}`
    : `${n0(v)} ${unit}`;

function ShoppingList({
  week,
  people,
  bought,
  onPeople,
  onBought,
}: {
  week: MenuMeal[][];
  people: number;
  bought: string[];
  onPeople: (v: number) => void;
  onBought: (v: string[]) => void;
}) {
  const [copied, setCopied] = useState(false);
  const items = shoppingList(week, people);
  const got = items.filter((i) => bought.includes(i.food.id)).length;
  const aisles = AISLES.map((a) => ({
    ...a,
    items: items.filter((i) => i.food.group === a.group),
  })).filter((a) => a.items.length);
  const copy = async () => {
    const text = aisles
      .map(
        (a) =>
          `${a.label}\n${a.items.map((i) => `- ${shortFood(i.food.name)}: ${amountText(i.amount, baseUnit(i.food))}`).join("\n")}`,
      )
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(`Lista de compras da semana\n\n${text}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4">
        <div className="min-w-0 flex-1 basis-60">
          <p className="text-sm font-bold tabular-nums">
            {got} de {items.length} itens no carrinho
          </p>
          <span className="mt-2 block h-2 overflow-hidden rounded-full bg-foreground/10">
            <i
              className="block h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
              style={{ width: `${items.length ? (got / items.length) * 100 : 0}%` }}
            />
          </span>
        </div>
        <div className="flex items-center gap-1 text-sm">
          <button
            type="button"
            aria-label="Menos uma pessoa"
            disabled={people <= 1}
            onClick={() => onPeople(people - 1)}
            className="grid size-10 place-items-center rounded-xl bg-muted disabled:opacity-40"
          >
            <Minus size={14} />
          </button>
          <span className="min-w-20 text-center font-semibold tabular-nums">
            {people} {people === 1 ? "pessoa" : "pessoas"}
          </span>
          <button
            type="button"
            aria-label="Mais uma pessoa"
            disabled={people >= 12}
            onClick={() => onPeople(people + 1)}
            className="grid size-10 place-items-center rounded-xl bg-muted disabled:opacity-40"
          >
            <Plus size={14} />
          </button>
        </div>
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-3 text-[13px] font-semibold hover:bg-muted"
        >
          {copied ? <Check size={15} /> : <Copy size={15} />}
          <span aria-live="polite">{copied ? "Copiada" : "Copiar lista"}</span>
        </button>
      </div>
      <div className="grid min-w-0 gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
        {aisles.map((a) => (
          <section key={a.group} className="min-w-0">
            <h3 className="mb-1 text-sm font-bold">{a.label}</h3>
            <ul>
              {a.items.map((i) => {
                const on = bought.includes(i.food.id);
                return (
                  <li key={i.food.id}>
                    <label className="-mx-2 flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-muted/60">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() =>
                          onBought(
                            on ? bought.filter((x) => x !== i.food.id) : [...bought, i.food.id],
                          )
                        }
                        className="size-4 shrink-0 accent-primary"
                      />
                      <span className={`transition-opacity ${on ? "opacity-40" : ""}`}>
                        <FoodPhoto name={i.food.name} className="size-10" />
                      </span>
                      <span className={`min-w-0 flex-1 ${on ? "opacity-50" : ""}`}>
                        <span className={`block text-sm font-semibold ${on ? "line-through" : ""}`}>
                          {shortFood(i.food.name)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          em {i.times} {i.times === 1 ? "refeição" : "refeições"}
                        </span>
                      </span>
                      <b className="text-sm tabular-nums">
                        {amountText(i.amount, baseUnit(i.food))}
                      </b>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <p className="text-[13px] text-muted-foreground">
        Pesos do alimento pronto para comer. Grãos crus rendem mais e carnes encolhem ao cozinhar.
      </p>
    </div>
  );
}
