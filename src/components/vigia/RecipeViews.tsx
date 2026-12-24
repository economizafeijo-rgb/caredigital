import { useMemo, useState } from "react";
import { AlertTriangle, Check, Clock3, Minus, Plus, Search } from "lucide-react";
import { shortFood } from "@/lib/day-plate";
import {
  ingredientById,
  recipeTotals,
  recipeTriggers,
  triggerNames,
  type MealTime,
  type Recipe,
} from "@/lib/nutrition-catalog";
import { baseUnit } from "@/lib/portion-units";
import { recipeSlices } from "@/lib/week-menu";
import { DayPlate } from "./DayPlate";
import { FoodCover } from "./FoodCover";
import { FoodPhoto } from "./FoodPhoto";
import { MACRO_COLORS } from "./MacroBreakdown";
import { PillTabs } from "./PillTabs";
import { Sheet } from "./Sheet";

const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");
const n1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const norm = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export const slotLabel: Record<MealTime, string> = {
  cafe: "Café da manhã",
  almoco: "Almoço",
  lanche: "Lanche",
  jantar: "Jantar",
};
export const recipeNames = (r: Recipe) =>
  r.ingredients
    .slice()
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => shortFood(ingredientById.get(id)?.name ?? id));

export const MACROS = [
  { key: "protein", label: "Proteína", color: MACRO_COLORS.protein, kcal: 4 },
  { key: "carbs", label: "Carboidrato", color: MACRO_COLORS.carbs, kcal: 4 },
  { key: "fat", label: "Gordura", color: MACRO_COLORS.fat, kcal: 9 },
] as const;
type MacroValues = { protein: number; carbs: number; fat: number };
/** De onde vêm as calorias: proteína, carboidrato e gordura na mesma barra. */
export function MacroStrip({ n, className = "h-1.5" }: { n: MacroValues; className?: string }) {
  return (
    <span className={`flex gap-0.5 overflow-hidden rounded-full bg-foreground/10 ${className}`}>
      {MACROS.map((m) => (
        <i
          key={m.key}
          className="transition-[flex-grow] duration-500 ease-out"
          style={{ flex: `${Math.max(0.001, n[m.key] * m.kcal)} 0 0`, background: m.color }}
        />
      ))}
    </span>
  );
}
export function MacroList({ n }: { n: MacroValues }) {
  return (
    <dl className="grid grid-cols-3 gap-2">
      {MACROS.map((m) => (
        <div key={m.key} className="min-w-0">
          <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <i className="size-2 shrink-0 rounded-full" style={{ background: m.color }} />
            <span className="truncate">{m.label}</span>
          </dt>
          <dd className="text-base font-extrabold leading-tight tabular-nums">{n1(n[m.key])} g</dd>
        </div>
      ))}
    </dl>
  );
}

/** Todas as receitas que servem para o objetivo e as restrições da pessoa. */
export function RecipeList({
  recipes,
  onOpen,
}: {
  recipes: Recipe[];
  onOpen: (r: Recipe) => void;
}) {
  const [query, setQuery] = useState("");
  const [slot, setSlot] = useState<"todos" | MealTime>("todos");
  const [order, setOrder] = useState<"padrao" | "rapidas" | "proteina" | "leves">("padrao");
  const list = useMemo(() => {
    const found = recipes.filter(
      (r) =>
        (slot === "todos" || r.slot === slot) &&
        norm(`${r.title} ${r.description} ${recipeNames(r).join(" ")}`).includes(
          norm(query.trim()),
        ),
    );
    const by = {
      padrao: () => 0,
      rapidas: (a: Recipe, b: Recipe) => a.minutes - b.minutes,
      proteina: (a: Recipe, b: Recipe) => recipeTotals(b).protein - recipeTotals(a).protein,
      leves: (a: Recipe, b: Recipe) => recipeTotals(a).kcal - recipeTotals(b).kcal,
    }[order];
    return found.sort(by);
  }, [recipes, query, slot, order]);
  return (
    <section aria-label="Receitas" className="grid min-w-0 gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 basis-56">
          <Search
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            autoComplete="off"
            type="search"
            aria-label="Buscar receitas"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por prato ou ingrediente"
            className="h-10 w-full !rounded-xl border border-border bg-card !pl-9 pr-3 text-sm"
          />
        </label>
        <PillTabs
          value={slot}
          onChange={setSlot}
          label="Refeição"
          className="[&_button]:!h-9 [&_button]:!text-[13px]"
          options={[
            { value: "todos", label: "Todas" },
            { value: "cafe", label: "Café" },
            { value: "almoco", label: "Almoço" },
            { value: "lanche", label: "Lanche" },
            { value: "jantar", label: "Jantar" },
          ]}
        />
        <select
          aria-label="Ordenar receitas"
          value={order}
          onChange={(e) => setOrder(e.target.value as typeof order)}
          className="h-10 !rounded-xl border border-border bg-card px-3 text-[13px] font-semibold"
        >
          <option value="padrao">Ordem do dia</option>
          <option value="rapidas">Mais rápidas</option>
          <option value="proteina">Mais proteína</option>
          <option value="leves">Menos calorias</option>
        </select>
      </div>
      {list.length ? (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {list.map((r, i) => {
            const t = recipeTotals(r);
            return (
              <li key={r.id} className="min-w-0">
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => onOpen(r)}
                  style={{ animationDelay: `${Math.min(i, 10) * 35}ms` }}
                  className="nv-meal-card group flex h-full w-full flex-col overflow-hidden !rounded-2xl border border-border bg-card text-left transition-colors hover:border-foreground/25"
                >
                  <span className="relative block h-28 w-full overflow-hidden bg-muted sm:h-32">
                    <FoodCover names={recipeNames(r)} />
                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-lg bg-black/65 px-2 py-0.5 text-xs font-bold tabular-nums text-white">
                      <Clock3 size={11} aria-hidden="true" /> {r.minutes} min
                    </span>
                  </span>
                  <span className="flex w-full flex-1 flex-col gap-1.5 p-3">
                    <span className="text-[12.5px] text-muted-foreground">{slotLabel[r.slot]}</span>
                    <span className="flex-1 text-sm font-bold leading-snug">{r.title}</span>
                    <span className="flex flex-wrap justify-between gap-x-2 text-[12.5px] tabular-nums text-muted-foreground">
                      <span>
                        <b className="text-foreground">{n0(t.kcal)}</b> kcal
                      </span>
                      <span>
                        <b className="text-foreground">{n0(t.protein)}</b> g de proteína
                      </span>
                    </span>
                    <MacroStrip n={t} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Nenhuma receita encontrada. Mude a busca ou revise suas restrições em Preferências.
        </p>
      )}
    </section>
  );
}

/** Receita aberta: prato repartido pelos ingredientes, quantidades por pessoa e passo a passo. */
export function RecipeSheet({
  recipe: r,
  busy,
  onClose,
  onRegister,
}: {
  recipe: Recipe;
  busy: boolean;
  onClose: () => void;
  onRegister: (r: Recipe) => void;
}) {
  const [people, setPeople] = useState(1);
  const [active, setActive] = useState<string | null>(null);
  const [done, setDone] = useState<number[]>([]);
  const t = recipeTotals(r);
  const slices = useMemo(() => recipeSlices(r), [r]);
  const triggers = recipeTriggers(r).map((f) => triggerNames[f]);
  return (
    <Sheet
      title={r.title}
      subtitle={`${slotLabel[r.slot]}, ${r.minutes} min de preparo`}
      width={820}
      onClose={onClose}
      footer={
        <>
          <p className="mr-auto text-[13px] text-muted-foreground">Registra 1 porção no seu dia.</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => onRegister(r)}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground hover:brightness-110 disabled:opacity-60 max-sm:w-full max-sm:justify-center"
          >
            <Check size={16} /> {busy ? "Registrando…" : "Comi esta refeição"}
          </button>
        </>
      }
    >
      <div className="grid min-w-0 gap-4 sm:grid-cols-[13rem_minmax(0,1fr)] sm:gap-6">
        <div className="grid min-w-0 content-start gap-3">
          <div className="mx-auto w-full max-w-44">
            <DayPlate
              slices={slices}
              active={active}
              onActive={setActive}
              label={`Prato: ${r.title}`}
              note={(s) => `${n0(s.value)} g`}
              describe={(s) => `${s.items[0].name}: ${n0(s.value)} g`}
            />
          </div>
          <p className="text-center">
            <b className="font-display text-3xl font-extrabold tabular-nums">{n0(t.kcal)}</b>{" "}
            <span className="text-sm text-muted-foreground">kcal por porção</span>
          </p>
          <MacroStrip n={t} />
          <MacroList n={t} />
        </div>
        <div className="grid min-w-0 content-start gap-3">
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold">Ingredientes</h3>
              <div className="flex items-center gap-1 text-sm">
                <button
                  type="button"
                  aria-label="Menos uma pessoa"
                  disabled={people === 1}
                  onClick={() => setPeople((v) => v - 1)}
                  className="grid size-9 place-items-center rounded-xl bg-muted disabled:opacity-40"
                >
                  <Minus size={14} />
                </button>
                <span
                  aria-live="polite"
                  className="min-w-20 text-center font-semibold tabular-nums"
                >
                  {people} {people === 1 ? "pessoa" : "pessoas"}
                </span>
                <button
                  type="button"
                  aria-label="Mais uma pessoa"
                  disabled={people === 12}
                  onClick={() => setPeople((v) => v + 1)}
                  className="grid size-9 place-items-center rounded-xl bg-muted disabled:opacity-40"
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>
            <ul className="mt-1 grid gap-x-6 md:grid-cols-2">
              {r.ingredients.map(([id, grams]) => {
                const food = ingredientById.get(id);
                const name = shortFood(food?.name ?? id);
                return (
                  <li
                    key={id}
                    onPointerEnter={(e) => e.pointerType === "mouse" && setActive(id)}
                    onPointerLeave={() => setActive(null)}
                    className={`-mx-2 flex items-center gap-2.5 rounded-xl px-2 py-1 transition-colors ${active === id ? "bg-muted" : ""}`}
                  >
                    <FoodPhoto name={name} className="size-8" />
                    <span className="min-w-0 flex-1 text-[13px] font-semibold">{name}</span>
                    <b className="text-sm tabular-nums">
                      {n0(grams * people)} {food ? baseUnit(food) : "g"}
                    </b>
                  </li>
                );
              })}
            </ul>
          </section>
          <section>
            <h3 className="text-base font-bold">Preparo</h3>
            <ol className="mt-1.5 grid gap-1">
              {r.steps.map((step, i) => {
                const on = done.includes(i);
                return (
                  <li key={i}>
                    <label className="-mx-2 flex cursor-pointer items-start gap-3 rounded-xl px-2 py-1 text-[13px] leading-snug hover:bg-muted/60">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => setDone((d) => (on ? d.filter((x) => x !== i) : [...d, i]))}
                        className="mt-0.5 size-4 shrink-0 accent-primary"
                      />
                      <span className={on ? "text-muted-foreground line-through" : ""}>{step}</span>
                    </label>
                  </li>
                );
              })}
            </ol>
          </section>
          {triggers.length > 0 && (
            <p className="flex gap-2 rounded-xl bg-amber-500/10 p-3 text-[13px]">
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-500" />
              Contém {triggers.join(", ")}. Observe se você tolera bem.
            </p>
          )}
          <p className="text-[13px] text-muted-foreground">
            {r.description} Valores aproximados: mudam com a marca, o preparo e a porção.
          </p>
        </div>
      </div>
    </Sheet>
  );
}
