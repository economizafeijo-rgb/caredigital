import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, Lock, Pencil, Trash2, X } from "lucide-react";
import { ACRE_TIME_ZONE, acreTimeLabel } from "@/lib/acre-time";
import { entryItems, entryNutrients, mergeItems } from "@/lib/day-plate";
import { addedText, microTargets, sumNutrients, type Nutrients } from "@/lib/food-parser";
import { mealDate, mealTime, type Meal } from "@/lib/meals";
import { evaluateRisks } from "@/lib/nutrition-risk";
import type { DailyNutrition } from "./DailyNutritionPanel";
import { FoodCover } from "./FoodCover";
import { FoodPhoto } from "./FoodPhoto";
import { MACRO_COLORS } from "./MacroBreakdown";
import { MealEditDialog, mealIsLocked } from "./MealEditDialog";
import { useEntryActions } from "./useEntryActions";

type Entry = DailyNutrition["entries"][number];
type DayMeal = Meal<Entry>;
const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");
const n1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const MACROS = [
  { key: "protein", label: "Proteína", color: MACRO_COLORS.protein, kcal: 4 },
  { key: "carbs", label: "Carboidrato", color: MACRO_COLORS.carbs, kcal: 4 },
  { key: "fat", label: "Gordura", color: MACRO_COLORS.fat, kcal: 9 },
] as const;
function MacroStrip({ n }: { n: Nutrients }) {
  return (
    <span className="flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-foreground/10">
      {MACROS.map((m) => (
        <i
          key={m.key}
          style={{ flex: `${Math.max(0.001, n[m.key] * m.kcal)} 0 0`, background: m.color }}
        />
      ))}
    </span>
  );
}

const nutrientsOf = (meal: DayMeal) => sumNutrients(meal.entries.map(entryNutrients));
/** Alimentos da refeição, do que mais somou calorias ao que menos somou. */
const itemsOf = (meal: DayMeal) => mergeItems(meal.entries).sort((a, b) => b.n.kcal - a.n.kcal);

/** Refeições do dia, cada uma inteira: tipo, data, hora e tudo o que foi comido nela. */
export function MealList({
  data,
  meals,
  selected,
  onSelect,
  amount,
}: {
  data: DailyNutrition;
  meals: DayMeal[];
  selected: string | null;
  onSelect: (id: string) => void;
  amount: (meal: DayMeal) => string;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Entry | null>(null);
  const actions = useEntryActions(data);
  const open = meals.find((m) => m.id === openId);
  // Traz a refeição escolhida para dentro da lista, sem mexer na página.
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const box = list.current;
    const row = box?.querySelector<HTMLElement>("[data-on]");
    if (!box || !row || box.scrollHeight <= box.clientHeight) return;
    const top = row.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    if (top < box.scrollTop || top + row.offsetHeight > box.scrollTop + box.clientHeight)
      box.scrollTo({ top: top + row.offsetHeight - box.clientHeight + 4 });
  }, [selected, meals]);
  const today = new Intl.DateTimeFormat("pt-BR", {
    timeZone: ACRE_TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());

  const edit = async (e: Entry) => {
    setOpenId(null);
    if (e.entryType === "meal") {
      if (await actions.unlock(e)) setEditing(e);
    } else await actions.edit(e);
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <h3 className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm font-bold">
        O que você comeu hoje
        <span className="text-[13px] font-medium text-muted-foreground">{today}</span>
      </h3>
      {meals.length ? (
        <ul ref={list} className="nv-meals mt-2">
          {meals.map((meal) => (
            <li key={meal.id} data-on={meal.id === selected || undefined}>
              <button
                type="button"
                aria-pressed={meal.id === selected}
                onClick={() => onSelect(meal.id)}
              >
                <span className="nv-meals-photo">
                  <FoodCover names={itemsOf(meal).map((i) => i.name)} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <b className="truncate text-sm">{meal.title}</b>
                    <b className="shrink-0 text-[13px] tabular-nums">{amount(meal)}</b>
                  </span>
                  <span className="block text-[13px] font-medium tabular-nums">
                    {mealDate(meal.at)}, {mealTime(meal)}
                  </span>
                  <span className="nv-meals-foods line-clamp-2 text-[13px] leading-snug text-muted-foreground">
                    {itemsOf(meal)
                      .map((i) => i.name)
                      .join(", ")}
                  </span>
                </span>
              </button>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`Detalhes e edição: ${meal.title}, ${mealTime(meal)}`}
                title="Detalhes e edição"
                onClick={() => setOpenId(meal.id)}
              >
                <ChevronRight size={18} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
          {data.loaded
            ? "Registre a primeira refeição e ela aparece aqui e no prato, com a data e a hora."
            : "Lendo os seus registros…"}
        </p>
      )}
      {open && (
        <MealDetail
          meal={open}
          onClose={() => setOpenId(null)}
          onEdit={(e) => void edit(e)}
          onDelete={async (e) => {
            setOpenId(null);
            await actions.remove(e);
          }}
        />
      )}
      {actions.dialog}
      {editing && (
        <MealEditDialog
          meal={editing}
          patientId={data.patientId}
          onClose={() => setEditing(null)}
          onSaved={data.refresh}
        />
      )}
    </div>
  );
}

/** Detalhe da refeição: fotos, macronutrientes, vitaminas e cada alimento, com edição por registro. */
function MealDetail({
  meal,
  onClose,
  onEdit,
  onDelete,
}: {
  meal: DayMeal;
  onClose: () => void;
  onEdit: (e: Entry) => void;
  onDelete: (e: Entry) => void;
}) {
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const n = nutrientsOf(meal);
  const load = evaluateRisks(meal.entries, { kcal: 2000, fat: 60 });
  const sugar = load.find((x) => x.key === "sugar")!.value;
  const sodium = load.find((x) => x.key === "sodium")!.value;
  const micros = [
    { label: "Fibras", unit: "g", v: n.fiber, ref: 25 },
    ...(Object.keys(microTargets) as (keyof typeof microTargets)[]).map((k) => ({
      label: microTargets[k].label,
      unit: microTargets[k].unit,
      v: n[k],
      ref: microTargets[k].target,
    })),
  ];
  return createPortal(
    <div
      className="fixed inset-0 z-[160] grid items-end justify-items-center bg-black/65 sm:place-items-center sm:p-4"
      onClick={(ev) => ev.target === ev.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Detalhes: ${meal.title}`}
        style={{ maxWidth: 520 }}
        className="nv-sheet-up flex max-h-[90dvh] w-full min-w-0 flex-col overflow-hidden rounded-t-3xl border border-border bg-card text-card-foreground shadow-2xl sm:rounded-3xl"
      >
        <header className="group relative h-28 shrink-0 bg-muted">
          <FoodCover names={itemsOf(meal).map((i) => i.name)} />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
          <div className="absolute inset-x-4 bottom-3 flex items-end justify-between gap-3 text-white">
            <div className="min-w-0">
              <p className="text-[13px] font-medium tabular-nums text-white/90">
                {mealDate(meal.at)}, {mealTime(meal)}
              </p>
              <h2 className="truncate text-xl font-bold leading-tight">{meal.title}</h2>
            </div>
            <p className="shrink-0 text-2xl font-extrabold leading-none tabular-nums">
              {n0(n.kcal)} <span className="text-sm font-semibold">kcal</span>
            </p>
          </div>
          <button
            type="button"
            autoFocus
            aria-label="Fechar"
            onClick={onClose}
            className="absolute right-3 top-3 grid size-10 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80"
          >
            <X size={18} />
          </button>
        </header>
        <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] gap-3 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="grid gap-2">
            <MacroStrip n={n} />
            <dl className="grid grid-cols-3 gap-3">
              {MACROS.map((m) => (
                <div key={m.key}>
                  <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <i className="size-2 rounded-full" style={{ background: m.color }} />
                    {m.label}
                  </dt>
                  <dd className="text-lg font-extrabold tabular-nums">{n1(n[m.key])} g</dd>
                </div>
              ))}
            </dl>
            <dl className="grid grid-cols-2 gap-2">
              {[
                { label: "Açúcar", v: sugar, unit: "g", ref: 50 },
                { label: "Sódio", v: sodium, unit: "mg", ref: 2000 },
              ].map((x) => (
                <div key={x.label} className="rounded-xl bg-muted/60 px-3 py-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="text-[13px] text-muted-foreground">{x.label}</dt>
                    <dd className="text-sm font-extrabold tabular-nums">
                      {x.unit === "g" ? n1(x.v) : n0(x.v)} {x.unit}
                    </dd>
                  </div>
                  <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-foreground/10">
                    <i
                      className={`block h-full rounded-full ${x.v > x.ref ? "bg-destructive" : "bg-primary"}`}
                      style={{ width: `${Math.min(100, (x.v / x.ref) * 100)}%` }}
                    />
                  </span>
                  <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                    {n0((x.v / x.ref) * 100)}% do limite do dia
                  </p>
                </div>
              ))}
            </dl>
          </div>
          <ul className="divide-y divide-border/70">
            {meal.entries.map((e, k) => {
              const locked = mealIsLocked(e);
              const what = entryItems(e)
                .map((f) => f.name)
                .join(", ");
              return (
                <li key={e.entryId ?? k} className="flex items-start gap-1 py-2 first:pt-0">
                  <ul className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-2">
                    {entryItems(e).map((f, i) => (
                      <li key={i} className="flex items-center gap-3">
                        <FoodPhoto name={f.name} className="size-12" />
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 text-sm font-semibold leading-snug">
                            {f.name}
                          </span>
                          <span className="block text-[13px] tabular-nums text-muted-foreground">
                            {acreTimeLabel(e.at)}
                            {f.qty > 0 && `, ${n0(f.qty)} ${f.unit}`}
                            {f.added?.length
                              ? `, com ${addedText(f.added).join(" e ")}${f.added.some((a) => a.estimated) ? " (estimado)" : ""}`
                              : ""}
                          </span>
                        </span>
                        <span className="shrink-0 text-right text-sm font-bold tabular-nums">
                          {n0(f.n.kcal)} kcal
                          <span className="block text-xs font-medium text-muted-foreground">
                            {Math.round((f.n.kcal / (n.kcal || 1)) * 100)}%
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                  {e.entryId && (
                    <span className="flex shrink-0">
                      <button
                        type="button"
                        onClick={() => onEdit(e)}
                        aria-label={`Editar ${what}`}
                        title={
                          locked
                            ? "Registros com mais de 24 horas pedem a senha"
                            : "Editar (trancado para não mudar sem querer)"
                        }
                        className="grid size-10 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <span className="nv-lock-pen">
                          {locked ? <Lock size={16} /> : <Pencil size={16} />}
                          {!locked && e.entryType !== "beverage" && (
                            <Lock size={9} strokeWidth={3} aria-hidden="true" />
                          )}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(e)}
                        aria-label={`Excluir ${what}`}
                        title="Excluir"
                        className="grid size-10 place-items-center rounded-xl text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 size={16} />
                      </button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {meal.entries.some((e) => !e.entryId) && (
            <p className="text-[13px] text-muted-foreground">
              O que veio da agenda se ajusta na agenda.
            </p>
          )}
          <div>
            <h3 className="text-sm font-bold">Vitaminas e minerais desta refeição</h3>
            <ul className="mt-2 grid grid-cols-2 gap-x-5 gap-y-2 sm:grid-cols-3">
              {micros.map((m) => (
                <li key={m.label} className="text-xs">
                  <span className="flex justify-between gap-2">
                    <span className="text-muted-foreground">{m.label}</span>
                    <b className="tabular-nums">
                      {n1(m.v)} {m.unit}
                    </b>
                  </span>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-foreground/10">
                    <i
                      className="block h-full rounded-full bg-primary"
                      style={{ width: `${Math.min(100, (m.v / m.ref) * 100)}%` }}
                    />
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">
              A barra cheia é a referência do dia. Valores estimados pela tabela nutricional; no
              suco, o açúcar inclui o da própria fruta.
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
