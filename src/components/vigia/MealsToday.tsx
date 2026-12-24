import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Lock, Pencil, Plus, Trash2, X } from "lucide-react";
import { reminderClock } from "@/lib/care-reminders";
import { entryItems, entryNutrients, mealTitle } from "@/lib/day-plate";
import { microTargets } from "@/lib/food-parser";
import type { DailyNutrition } from "./DailyNutritionPanel";
import { FoodPhoto } from "./FoodPhoto";
import { MACRO_COLORS } from "./MacroBreakdown";
import { MealEditDialog, mealIsLocked } from "./MealEditDialog";
import { useEntryActions } from "./useEntryActions";

type Entry = DailyNutrition["entries"][number];
const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");
const n1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const MACROS = [
  { key: "protein", label: "Proteína", color: MACRO_COLORS.protein, kcal: 4 },
  { key: "carbs", label: "Carboidrato", color: MACRO_COLORS.carbs, kcal: 4 },
  { key: "fat", label: "Gordura", color: MACRO_COLORS.fat, kcal: 9 },
] as const;
const titleOf = (e: Entry) => {
  const [h, m] = reminderClock(e.at).split(":").map(Number);
  return mealTitle(e, h + m / 60);
};

function MacroStrip({ e }: { e: Entry }) {
  const n = entryNutrients(e);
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

/** Até três fotos do que havia no registro, a maior para o que somou mais calorias. */
function Cover({ e }: { e: Entry }) {
  const names = entryItems(e)
    .sort((a, b) => b.n.kcal - a.n.kcal)
    .slice(0, 3)
    .map((i) => i.name);
  return (
    <span
      className="grid size-full gap-0.5"
      style={{
        gridTemplateColumns: names.length > 1 ? "1.7fr 1fr" : "1fr",
        gridTemplateRows: names.length > 2 ? "1fr 1fr" : "1fr",
      }}
    >
      {names.map((name, i) => (
        <span
          key={i}
          className="min-h-0 min-w-0 overflow-hidden"
          style={i === 0 && names.length > 2 ? { gridRow: "span 2" } : undefined}
        >
          <FoodPhoto
            name={name}
            className="size-full !rounded-none transition-transform duration-500 ease-out group-hover:scale-[1.06] motion-reduce:transform-none"
          />
        </span>
      ))}
    </span>
  );
}

/** Tudo o que entrou no dia, com foto: refeições, bebidas e alimentos avulsos. */
export function MealsToday({ data, onRegister }: { data: DailyNutrition; onRegister: () => void }) {
  const [open, setOpen] = useState<Entry | null>(null);
  const [editing, setEditing] = useState<Entry | null>(null);
  const actions = useEntryActions(data);
  const list = useMemo(
    () => data.entries.slice().sort((a, b) => Date.parse(a.at) - Date.parse(b.at)),
    [data.entries],
  );
  const drinks = list.filter((e) => e.entryType === "beverage").length;
  const meals = list.length - drinks;
  const count = [
    meals && `${meals} ${meals === 1 ? "refeição" : "refeições"}`,
    drinks && `${drinks} ${drinks === 1 ? "bebida" : "bebidas"}`,
  ].filter(Boolean);

  const edit = async (e: Entry) => {
    setOpen(null);
    if (e.entryType === "meal") {
      if (await actions.unlock(e)) setEditing(e);
    } else await actions.edit(e);
  };

  return (
    <section aria-label="O que você comeu hoje" className="min-w-0">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-base font-bold">O que você comeu hoje</h3>
        {list.length > 0 && (
          <p className="text-[13px] tabular-nums text-muted-foreground">
            {count.join(" e ")} · {n0(data.total.kcal)} kcal
          </p>
        )}
      </div>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {list.map((e, i) => {
          const items = entryItems(e);
          return (
            <li key={e.entryId ?? e.at + e.text} className="min-w-0">
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setOpen(e)}
                style={{ animationDelay: `${i * 45}ms` }}
                className="nv-meal-card group flex h-full w-full flex-col overflow-hidden !rounded-2xl border border-border bg-card text-left transition-colors hover:border-foreground/25"
              >
                <span className="relative block h-28 w-full overflow-hidden bg-muted">
                  <Cover e={e} />
                  <span className="absolute left-2 top-2 rounded-lg bg-black/65 px-2 py-0.5 text-xs font-bold tabular-nums text-white">
                    {reminderClock(e.at)}
                  </span>
                </span>
                <span className="flex w-full flex-1 flex-col gap-1.5 p-3">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <span className="truncate text-sm font-bold">{titleOf(e)}</span>
                    <span className="text-[13px] font-bold tabular-nums">
                      {n0(entryNutrients(e).kcal)}
                      <span className="font-medium text-muted-foreground"> kcal</span>
                    </span>
                  </span>
                  <span className="line-clamp-2 flex-1 text-[12.5px] leading-snug text-muted-foreground">
                    {items.map((x) => x.name).join(", ")}
                  </span>
                  <MacroStrip e={e} />
                </span>
              </button>
            </li>
          );
        })}
        <li className="min-w-0">
          <button
            type="button"
            onClick={onRegister}
            className="grid h-full min-h-32 w-full place-content-center justify-items-center gap-2 !rounded-2xl border border-dashed border-border p-3 text-center transition-colors hover:border-primary hover:bg-primary/5"
          >
            <span className="grid size-10 place-items-center rounded-full bg-primary/15 text-primary">
              <Plus size={20} aria-hidden="true" />
            </span>
            <span className="text-sm font-bold">
              {list.length ? "Adicionar refeição" : "Registrar a primeira refeição"}
            </span>
          </button>
        </li>
      </ul>
      {open && (
        <EntryDetail
          entry={open}
          onClose={() => setOpen(null)}
          onEdit={() => void edit(open)}
          onDelete={async () => {
            setOpen(null);
            await actions.remove(open);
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
    </section>
  );
}

/** Detalhe de um registro: fotos, macronutrientes, vitaminas e cada alimento. */
function EntryDetail({
  entry,
  onClose,
  onEdit,
  onDelete,
}: {
  entry: Entry;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const n = entryNutrients(entry);
  const items = entryItems(entry).sort((a, b) => b.n.kcal - a.n.kcal);
  const locked = mealIsLocked(entry);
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
        aria-label={`Detalhes: ${titleOf(entry)}`}
        style={{ maxWidth: 520 }}
        className="nv-sheet-up flex max-h-[90dvh] w-full min-w-0 flex-col overflow-hidden rounded-t-3xl border border-border bg-card text-card-foreground shadow-2xl sm:rounded-3xl"
      >
        <header className="group relative h-40 shrink-0 bg-muted">
          <Cover e={entry} />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
          <div className="absolute inset-x-4 bottom-3 flex items-end justify-between gap-3 text-white">
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-white/85">{reminderClock(entry.at)}</p>
              <h2 className="truncate text-xl font-bold leading-tight">{titleOf(entry)}</h2>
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
        <div className="grid min-h-0 gap-4 overflow-y-auto p-4">
          <div className="grid gap-2">
            <MacroStrip e={entry} />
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
          </div>
          <ul className="divide-y divide-border/70">
            {items.map((f, i) => (
              <li key={i} className="flex items-center gap-3 py-2 first:pt-0">
                <FoodPhoto name={f.name} className="size-12" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{f.name}</span>
                  <span className="block text-xs tabular-nums text-muted-foreground">
                    {f.qty > 0 && `${n0(f.qty)} ${f.unit} · `}
                    proteína {n1(f.n.protein)} g, carboidrato {n1(f.n.carbs)} g, gordura{" "}
                    {n1(f.n.fat)} g
                  </span>
                </span>
                <span className="text-right text-sm font-bold tabular-nums">
                  {n0(f.n.kcal)}
                  <span className="block text-xs font-medium text-muted-foreground">
                    {Math.round((f.n.kcal / (n.kcal || 1)) * 100)}%
                  </span>
                </span>
              </li>
            ))}
          </ul>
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
              A barra cheia é a referência do dia. Valores estimados pela tabela nutricional.
            </p>
          </div>
        </div>
        <footer className="flex shrink-0 gap-2 border-t border-border p-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
          {entry.entryId ? (
            <>
              <button
                type="button"
                onClick={onDelete}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-destructive hover:bg-destructive/10"
              >
                <Trash2 size={16} /> Excluir
              </button>
              <button
                type="button"
                onClick={onEdit}
                title={locked ? "Registros com mais de 24 horas pedem a senha" : undefined}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-primary-foreground hover:brightness-110"
              >
                {locked ? <Lock size={16} /> : <Pencil size={16} />} Editar registro
              </button>
            </>
          ) : (
            <p className="px-1 text-xs text-muted-foreground">
              Esta refeição veio da agenda e se ajusta na agenda.
            </p>
          )}
        </footer>
      </div>
    </div>,
    document.body,
  );
}
