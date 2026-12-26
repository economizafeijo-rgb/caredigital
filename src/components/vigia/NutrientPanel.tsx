import { useMemo, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { acreAddDays, acreDateKey } from "@/lib/acre-time";
import { foodMeals } from "@/lib/day-plate";
import { mealTime } from "@/lib/meals";
import {
  NUTRIENTS,
  foodUses,
  mergeSources,
  nutrientState,
  nutrientTotal,
  richFoods,
  type NutrientDef,
  type NutrientGroup,
  type NutrientId,
  type NutrientState,
  type NutrientTotal,
} from "@/lib/nutrient-day";
import { useDailyNutrition, type DailyNutrition } from "./DailyNutritionPanel";
import { FoodPhoto } from "./FoodPhoto";
import { PillTabs } from "./PillTabs";

const GROUPS: { value: NutrientGroup; label: string }[] = [
  { value: "macro", label: "Macronutrientes" },
  { value: "vitamina", label: "Vitaminas" },
  { value: "mineral", label: "Minerais" },
];
const PERIODS = [
  { value: 1, label: "Hoje" },
  { value: 7, label: "Média de 7 dias" },
] as const;

const num = (v: number) =>
  v.toLocaleString("pt-BR", { maximumFractionDigits: v < 1 ? 2 : v < 10 ? 1 : 0 });

type Row = { def: NutrientDef; ref: number; total: NutrientTotal; state: NutrientState };

/** Meta do dia: a pessoal quando existe, senão a referência para adultos. */
function refOf(def: NutrientDef, target: DailyNutrition["target"]) {
  switch (def.id) {
    case "kcal":
    case "protein":
    case "carbs":
    case "fat":
    case "fiber":
      return target[def.id] || def.ref;
    case "sugar":
      return Math.max(25, Math.round((target.kcal * 0.1) / 4));
    case "sat":
      return Math.max(10, Math.round((target.kcal * 0.1) / 9));
    default:
      return def.ref;
  }
}

type Props = { data: DailyNutrition; patientId: string; ownerId: string; revision: number };

/** Todos os nutrientes do que foi consumido, separados um a um. */
export function NutrientPanel({ nav, ...props }: Props & { nav: React.ReactNode }) {
  const [days, setDays] = useState<1 | 7>(1);
  const [sel, setSel] = useState<NutrientId | null>(null);
  const shared = {
    sel,
    setSel,
    nav,
    period: (
      <PillTabs
        value={days}
        options={PERIODS}
        onChange={setDays}
        label="Período"
        className="[&_button]:!h-9 [&_button]:!text-[13px]"
      />
    ),
  };
  return days === 7 ? <Week {...props} {...shared} /> : <Board data={props.data} {...shared} />;
}

type Shared = {
  sel: NutrientId | null;
  setSel: (id: NutrientId | null) => void;
  period: React.ReactNode;
  nav: React.ReactNode;
};

function Week({ patientId, ownerId, revision, ...rest }: Props & Shared) {
  const data = useDailyNutrition(patientId, ownerId, revision, 7);
  return <Board {...rest} data={data} week />;
}

function Board({
  data,
  week = false,
  sel,
  setSel,
  period,
  nav,
}: Shared & { data: DailyNutrition; week?: boolean }) {
  const [group, setGroup] = useState<NutrientGroup>("macro");
  const { rows, uses, days } = useMemo(() => {
    const uses = foodUses(data.entries);
    const keys = new Set(uses.map((u) => acreDateKey(u.at)));
    const days = week ? Math.max(1, keys.size) : 1;
    const rows: Row[] = NUTRIENTS.map((def) => {
      const total = nutrientTotal(uses, def.id);
      if (days > 1) {
        if (total.value !== null) total.value /= days;
        total.sources = total.sources.map((s) => ({ ...s, value: s.value / days }));
      }
      const ref = refOf(def, data.target);
      return { def, ref, total, state: nutrientState(def, total.value, ref) };
    });
    return { rows, uses, days };
  }, [data.entries, data.target, week]);

  const micro = rows.filter((r) => r.def.group !== "macro" && r.def.aim === "meta");
  const over = rows.filter((r) => r.state === "acima");
  // No computador, sem escolha, abre a vitamina ou mineral mais longe da referência.
  const lowest = micro
    .filter((r) => r.total.value !== null)
    .reduce<Row | null>(
      (a, r) => (!a || r.total.value! / r.ref < a.total.value! / a.ref ? r : a),
      null,
    );
  const cur = rows.find((r) => r.def.id === sel) ?? lowest ?? rows[0];
  const reached = (g: NutrientGroup) => {
    const list = micro.filter((r) => r.def.group === g);
    return `${list.filter((r) => r.total.value !== null && r.total.value >= r.ref * 0.9).length} de ${list.length}`;
  };
  const pick = (id: NutrientId) => {
    setSel(id);
    const g = rows.find((r) => r.def.id === id)?.def.group;
    if (g) setGroup(g);
  };

  const detail = (r: Row) => (
    <Detail row={r} data={data} uses={uses} week={week} days={days} empty={!uses.length} />
  );

  return (
    <section data-nofold aria-label="Todos os nutrientes" className="nv-nut grid min-w-0 gap-2.5">
      <header className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
        {nav}
        {period}
        {(!uses.length || week) && (
          <p className="text-[13px] text-muted-foreground">
            {!data.loaded
              ? "Somando os alimentos."
              : uses.length
                ? `${days} ${days === 1 ? "dia" : "dias"} com registro`
                : "Registre uma refeição e os nutrientes aparecem aqui."}
          </p>
        )}
        {over.length > 0 && (
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[13px]">
            <TriangleAlert size={16} aria-hidden="true" style={{ color: "var(--nut-over)" }} />
            <span>Passou:</span>
            {over.slice(0, 4).map((r) => (
              <button
                key={r.def.id}
                type="button"
                onClick={() => pick(r.def.id)}
                className="font-bold underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground"
              >
                {(r.def.short ?? r.def.name).replace(/ \(.*/, "")}
              </button>
            ))}
            {over.length > 4 && <span>e mais {over.length - 4}</span>}
          </div>
        )}
      </header>
      <PillTabs
        value={group}
        options={GROUPS}
        onChange={(g) => {
          setGroup(g);
          setSel(null);
        }}
        label="Grupo de nutrientes"
        className="w-full xl:hidden [&_button]:!h-10 [&_button]:flex-1 [&_button]:!px-2 [&_button]:!text-[13px]"
      />
      <div className="nv-nut-cols grid min-w-0 gap-3 xl:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.05fr)]">
        {GROUPS.map((g) => (
          <div
            key={g.value}
            data-group={g.value}
            className={`min-w-0 flex-col rounded-2xl border border-border bg-card p-2 xl:flex ${group === g.value ? "flex" : "hidden"}`}
          >
            <h3 className="flex items-baseline justify-between gap-2 px-2 pb-0.5 pt-1 text-sm font-bold">
              {g.label}
              {g.value !== "macro" && uses.length > 0 && (
                <span className="text-xs font-medium text-muted-foreground">
                  {reached(g.value)} na referência
                </span>
              )}
            </h3>
            <ul className="flex flex-1 flex-col xl:justify-between">
              {rows
                .filter((r) => r.def.group === g.value)
                .map((r, i, list) => {
                  const on = r.def.id === sel;
                  const head = g.value !== "macro" && r.def.part !== list[i - 1]?.def.part;
                  return (
                    <li key={r.def.id} className="min-w-0">
                      {head && (
                        <p className="px-2 pb-0.5 pt-1.5 text-xs text-muted-foreground">
                          {r.def.part}
                        </p>
                      )}
                      <NutrientRow
                        row={r}
                        on={on || (!sel && r === cur)}
                        open={on}
                        onPick={() =>
                          setSel(
                            on && window.matchMedia("(max-width:1279px)").matches ? null : r.def.id,
                          )
                        }
                      />
                      {on && <div className="nv-fade-in px-2 pb-3 pt-1 xl:hidden">{detail(r)}</div>}
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
        <aside
          data-group={cur.def.group}
          aria-label={`Detalhes de ${cur.def.name}`}
          className="nv-nut-side hidden min-w-0 rounded-2xl border border-border bg-card xl:block"
        >
          <div key={cur.def.id} className="nv-fade-in p-4">
            {detail(cur)}
          </div>
        </aside>
      </div>
      <p className="text-xs text-muted-foreground">
        Estimativa pelas tabelas TACO e USDA, com referências da Anvisa para adultos. Iodo, biotina
        e cromo não constam nessas tabelas. Não substitui exame nem orientação profissional.
      </p>
    </section>
  );
}

function NutrientRow({
  row: { def, ref, total, state },
  on,
  open,
  onPick,
}: {
  row: Row;
  on: boolean;
  open: boolean;
  onPick: () => void;
}) {
  const v = total.value;
  const pct = v !== null && ref ? Math.round((v / ref) * 100) : null;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-expanded={open}
      onClick={onPick}
      className="nv-nut-row"
    >
      <span className="nv-nut-mark" aria-hidden="true">
        {def.mark}
      </span>
      <span className={`grid min-w-0 gap-1 ${pct === null ? "col-span-2" : ""}`}>
        <span className="flex min-w-0 items-baseline justify-between gap-2 text-[13px] leading-tight">
          <span className="truncate font-semibold">
            {def.short ?? def.name.replace(/ \(.*/, "")}
          </span>
          <span className="shrink-0 tabular-nums text-muted-foreground">
            {v === null ? (
              "sem dado"
            ) : (
              <>
                <b className="text-foreground">{num(v)}</b>
                {ref > 0 && (
                  <span className="xl:hidden min-[1700px]:inline">
                    {def.aim === "limite" ? " até " : " de "}
                    {num(ref)}
                  </span>
                )}{" "}
                {def.unit}
              </>
            )}
          </span>
        </span>
        {def.aim !== "info" && (
          <span className="nv-nut-bar" data-over={state === "acima" || undefined}>
            <i style={{ width: `${Math.min(100, pct ?? 0)}%` }} />
          </span>
        )}
      </span>
      {pct !== null && (
        <span className="min-w-10 whitespace-nowrap text-right text-[13px] font-bold tabular-nums">
          {pct}%
        </span>
      )}
    </button>
  );
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

function headline({ def, ref, total, state }: Row) {
  const v = total.value;
  if (v === null) return "Nenhum alimento registrado traz esse dado.";
  if (def.max && v > def.max)
    return `Acima do máximo recomendado, ${num(def.max)} ${def.unit} por dia.`;
  if (state === "info") return "Não há quantidade diária de referência.";
  if (def.aim === "limite")
    return v > ref
      ? `Passou ${num(v - ref)} ${def.unit} do limite.`
      : `Dentro do limite. Restam ${num(ref - v)} ${def.unit}.`;
  return v >= ref ? "Referência alcançada." : `Faltam ${num(ref - v)} ${def.unit}.`;
}

function Detail({
  row,
  data,
  uses,
  week,
  days,
  empty,
}: {
  row: Row;
  data: DailyNutrition;
  uses: ReturnType<typeof foodUses>;
  week: boolean;
  days: number;
  empty: boolean;
}) {
  const { def, ref, total } = row;
  const sources = mergeSources(total.sources);
  const rich = richFoods(def.id);
  const bars = week
    ? Array.from({ length: 7 }, (_, i) => {
        const key = acreAddDays(acreDateKey(), i - 6);
        const mine = uses.filter((u) => acreDateKey(u.at) === key);
        return {
          key,
          name: key.slice(8, 10) + "/" + key.slice(5, 7),
          when: "",
          value: mine.length ? (nutrientTotal(mine, def.id).value ?? 0) : null,
        };
      })
    : foodMeals(data.entries).map((m, i) => ({
        key: String(i),
        name: m.title,
        when: mealTime(m),
        value: nutrientTotal(foodUses(m.entries), def.id).value,
      }));
  const max = Math.max(1e-9, ...bars.map((b) => b.value ?? 0));
  return (
    <div className="grid min-w-0 gap-3">
      <div className="hidden xl:block">
        <h3 className="text-lg font-bold leading-tight">{def.name}</h3>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
          <b className="text-2xl tabular-nums">
            {total.value === null ? "Sem dado" : `${num(total.value)} ${def.unit}`}
          </b>
          {ref > 0 && (
            <span className="text-[13px] text-muted-foreground">
              {def.aim === "limite" ? "limite de" : "de"} {num(ref)} {def.unit}
              {week && " por dia"}
            </span>
          )}
        </p>
      </div>
      <p className="text-[13px] leading-snug">
        {!empty && <b>{headline(row)} </b>}
        <span className="text-muted-foreground">
          {def.does} {def.tip}
        </span>
      </p>
      {!empty && total.value !== null && total.value > 0 && (
        <div>
          <h4 className="text-[13px] font-bold">{week ? "Dia a dia" : "Em cada refeição"}</h4>
          <ul className="mt-1 grid gap-1">
            {bars.map((b) => (
              <li
                key={b.key}
                className="grid grid-cols-[6.25rem_minmax(0,1fr)_auto] items-center gap-2 text-[13px]"
              >
                <span className="truncate" title={b.when || undefined}>
                  {b.name}
                </span>
                <span className="nv-nut-bar !h-2">
                  <i style={{ width: `${((b.value ?? 0) / max) * 100}%` }} />
                </span>
                <span className="min-w-14 whitespace-nowrap text-right tabular-nums">
                  {b.value === null ? (
                    <span className="text-muted-foreground">
                      {week ? "sem registro" : "sem dado"}
                    </span>
                  ) : (
                    `${num(b.value)} ${def.unit}`
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {sources.length > 0 && (
        <div>
          <h4 className="text-[13px] font-bold">De quais alimentos veio</h4>
          <ul className="mt-1 grid gap-1.5">
            {sources.slice(0, 5).map((s) => (
              <li key={s.name} className="flex min-w-0 items-center gap-2.5 text-[13px]">
                <FoodPhoto name={s.name} className="size-8 !rounded-lg" />
                <span className="flex min-w-0 flex-1 gap-1.5">
                  <span className="truncate font-semibold" title={s.name}>
                    {s.name}
                  </span>
                  <span className="shrink-0 text-muted-foreground">
                    {num(s.qty / days)} {s.liquid ? "ml" : "g"}
                  </span>
                </span>
                <b className="shrink-0 tabular-nums">
                  {num(s.value)} {def.unit}
                </b>
              </li>
            ))}
          </ul>
          {sources.length > 5 && (
            <p className="mt-1 text-xs text-muted-foreground">
              E mais {sources.length - 5} com quantidade menor.
            </p>
          )}
        </div>
      )}
      {total.missing.length > 0 && total.value !== null && (
        <p className="text-xs text-muted-foreground">
          Sem esse dado nas tabelas: {total.missing.slice(0, 4).map(lower).join(", ")}
          {total.missing.length > 4 && ` e mais ${total.missing.length - 4}`}. O total real pode ser
          maior.
        </p>
      )}
      {rich.length > 0 && row.state !== "acima" && (
        <div>
          <h4 className="text-[13px] font-bold">Boas fontes, em uma porção</h4>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {rich.map((f) => (
              <li
                key={f.id}
                className="flex items-center gap-2 rounded-xl bg-muted/60 py-1 pl-1 pr-2.5 text-xs"
              >
                <FoodPhoto name={f.name} className="size-8 !rounded-lg" />
                <span>
                  <b className="block">{f.name}</b>
                  <span className="tabular-nums text-muted-foreground">
                    {f.grams} g, {num(f.value)} {def.unit}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
