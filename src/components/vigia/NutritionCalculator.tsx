/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Check, Loader2, Plus, Search, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { shortFood } from "@/lib/day-plate";
import {
  adherence,
  verdictColors,
  verdictFor,
  verdictLabels,
  type DietGuide,
  type Verdict,
} from "@/lib/diet-guides";
import { useDialog } from "@/lib/dialog";
import { foodFromRow, foodGroups, matchesFood, showcaseRank } from "@/lib/food-groups";
import { nutrientsFor, sumNutrients } from "@/lib/food-parser";
import {
  ingredientById,
  ingredients,
  regionalFoodIds,
  type Ingredient,
} from "@/lib/nutrition-catalog";
import { logFoodPortion, saveFoodMeal } from "@/lib/food-save";
import { baseUnit, clampPortion, startAmount } from "@/lib/portion-units";
import { foodSlices } from "@/lib/week-menu";
import { CountText } from "./CountText";
import { CreateFoodSheet } from "./CreateFoodSheet";
import type { DailyNutrition } from "./DailyNutritionPanel";
import { DayPlate } from "./DayPlate";
import { DayImpact, MicroFacts, NeedCalculator, SimilarFoods } from "./FoodFacts";
import { HealthDot, HealthHint } from "./FoodHealthHint";
import { FoodPhoto } from "./FoodPhoto";
import { PillTabs } from "./PillTabs";
import { PortionControls, PortionPlate } from "./PortionStage";
import { MacroList, MacroStrip } from "./RecipeViews";

const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");
const n1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
type Group = "todos" | Verdict | "regionais" | "meus" | Ingredient["group"];
const GROUPS: { value: Group; label: string }[] = [
  { value: "todos", label: "Todos" },
  { value: "prefer", label: verdictLabels.prefer },
  { value: "moderate", label: verdictLabels.moderate },
  { value: "avoid", label: verdictLabels.avoid },
  { value: "regionais", label: "Do Acre" },
  { value: "meus", label: "Meus alimentos" },
  ...foodGroups.map((g) => ({ value: g.key as Group, label: g.label })),
];
const catalog = ingredients.filter(
  (f) => f.kcal !== null && f.protein !== null && f.carbs !== null && f.fat !== null,
);
/** A cópia pessoal de um alimento do aplicativo não aparece duas vezes. */
const appNames = new Set(catalog.map((f) => f.name));
export type TrayItem = { food: Ingredient; grams: number };

/** Calculadora: escolha o alimento, sirva a porção e veja o efeito no seu dia. */
export function NutritionCalculator({
  patientId,
  nutrition,
  guide,
  tray,
  onTray: setTray,
  foodId,
  onFood,
  onLogged,
}: {
  patientId: string;
  nutrition: DailyNutrition;
  /** Plano escolhido: diz se cada alimento é para priorizar, moderar ou evitar. */
  guide: DietGuide;
  tray: TrayItem[];
  onTray: Dispatch<SetStateAction<TrayItem[]>>;
  foodId: string;
  onFood: (id: string) => void;
  onLogged?: () => void;
}) {
  const dialog = useDialog();
  const [group, setGroup] = useState<Group>("todos");
  const [query, setQuery] = useState("");
  const [more, setMore] = useState<"vitaminas" | "comparar" | "inverso">("vitaminas");
  const [custom, setCustom] = useState<Ingredient[]>([]);
  const [reloadCustom, setReloadCustom] = useState(0);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const requestId = useRef<string | null>(null);
  const rail = useRef<HTMLUListElement>(null);

  useEffect(() => {
    let active = true;
    void (supabase as any)
      .from("care_food_catalog")
      .select("id,name,food_group,kcal,protein_g,carbs_g,fat_g,fiber_g,flags")
      .eq("owner_patient_id", patientId)
      .order("name")
      .then(({ data, error }: any) => {
        if (!active || error) return;
        setCustom(
          (data ?? [])
            .filter((r: any) => !(r.flags ?? []).includes("arquivado") && !appNames.has(r.name))
            .map((r: any) => ({ ...foodFromRow(r), provenance: "rotulo" as const })),
        );
      });
    return () => {
      active = false;
    };
  }, [patientId, reloadCustom]);

  const customIds = useMemo(() => new Set(custom.map((c) => c.id)), [custom]);
  const usable = useMemo(() => [...custom, ...catalog], [custom]);
  const rank = useMemo(() => showcaseRank(usable), [usable]);
  const list = useMemo(
    () =>
      usable
        .filter(
          (f) =>
            (group === "todos" ||
              (group === "regionais"
                ? regionalFoodIds.has(f.id)
                : group === "meus"
                  ? customIds.has(f.id)
                  : group in verdictLabels
                    ? verdictFor(guide, f.id) === group
                    : f.group === group)) &&
            matchesFood(f.name, query),
        )
        .sort(
          (a, b) =>
            Number(customIds.has(b.id)) - Number(customIds.has(a.id)) ||
            rank.get(a.id)! - rank.get(b.id)! ||
            Number(regionalFoodIds.has(b.id)) - Number(regionalFoodIds.has(a.id)) ||
            a.name.localeCompare(b.name, "pt-BR"),
        ),
    [usable, rank, group, query, customIds, guide],
  );
  const food = usable.find((f) => f.id === foodId) ?? usable[0];
  const [portion, setPortion] = useState({ id: food.id, amount: startAmount(food) });
  // Alimento novo começa na porção usual dele.
  const amount = portion.id === food.id ? portion.amount : startAmount(food);
  const setAmount = (v: number) => {
    requestId.current = null;
    setPortion({ id: food.id, amount: clampPortion(v) });
  };
  const n = useMemo(() => nutrientsFor(food, amount), [food, amount]);
  const unit = baseUnit(food);
  const { target, total } = nutrition;
  const left = {
    kcal: Math.max(0, target.kcal - total.kcal),
    protein: Math.max(0, target.protein - total.protein),
    carbs: Math.max(0, target.carbs - total.carbs),
    fat: Math.max(0, target.fat - total.fat),
  };
  const pick = (id: string) => {
    requestId.current = null;
    setNotice(null);
    onFood(id);
  };
  useEffect(() => {
    rail.current?.scrollTo?.({ left: 0 });
  }, [group, query]);

  async function run(action: () => Promise<any>, ok: string) {
    setBusy(true);
    setNotice(null);
    try {
      const r = await action();
      if (r.error || !r.data?.id) throw new Error(r.error?.message ?? "Registro não confirmado.");
      setNotice({ ok: true, text: ok });
      nutrition.refresh();
      onLogged?.();
      return true;
    } catch (e) {
      setNotice({
        ok: false,
        text: e instanceof Error ? e.message : "Não foi possível registrar.",
      });
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function logNow() {
    if (busy) return;
    const what = `${n1(amount)} ${unit} de ${shortFood(food.name)}`;
    if (
      !(await dialog.confirm(
        "Registrar no seu dia?",
        `${what}: ${n0(n.kcal)} kcal.`,
        false,
        "Registrar",
      ))
    )
      return;
    if (
      await run(
        () =>
          logFoodPortion({
            p_patient_id: patientId,
            p_food_id: food.id,
            p_grams: amount,
            p_request_id: (requestId.current ??= crypto.randomUUID()),
          }),
        `${what} registrado no seu dia.`,
      )
    )
      requestId.current = null;
  }
  const addToTray = () =>
    setTray((t) =>
      t.some((x) => x.food.id === food.id)
        ? t.map((x) =>
            x.food.id === food.id ? { ...x, grams: clampPortion(x.grams + amount) } : x,
          )
        : [...t, { food, grams: amount }],
    );
  async function removeFood() {
    if (
      !(await dialog.confirm(
        "Remover alimento?",
        `${food.name} sai da sua lista. Registros antigos continuam no histórico.`,
        true,
      ))
    )
      return;
    const r = await (supabase as any).rpc("care_delete_custom_food", { p_food_id: food.id });
    if (r.error) return setNotice({ ok: false, text: r.error.message });
    setTray((t) => t.filter((x) => x.food.id !== food.id));
    pick("pirarucu");
    setReloadCustom((v) => v + 1);
  }

  return (
    <div className="grid min-w-0 gap-3">
      <section data-nofold aria-label="Escolher alimento" className="grid min-w-0 gap-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2 lg:flex-nowrap">
          <label className="relative min-w-0 flex-1 basis-56 lg:max-w-60">
            <Search
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              autoComplete="off"
              type="search"
              aria-label="Buscar alimento"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Buscar entre ${usable.length} alimentos`}
              className="h-10 w-full !rounded-xl border border-border bg-card !pl-9 pr-3 text-sm"
            />
          </label>
          <PillTabs
            value={group}
            onChange={setGroup}
            label="Grupo de alimentos"
            className="min-w-0 lg:flex-1 [&_button]:!h-9 [&_button]:!text-[13px]"
            options={GROUPS}
          />
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold text-primary hover:bg-primary/10"
          >
            <Plus size={15} /> Criar alimento
          </button>
        </div>
        {list.length ? (
          <ul
            ref={rail}
            className="flex min-w-0 snap-x gap-2 overflow-x-auto pb-2 [scrollbar-width:thin]"
          >
            {list.slice(0, 80).map((f) => {
              const on = f.id === food.id;
              return (
                <li key={f.id} className="w-44 shrink-0 snap-start">
                  <button
                    type="button"
                    aria-current={on ? "true" : undefined}
                    onClick={() => pick(f.id)}
                    className={`group flex h-[3.25rem] w-full items-center overflow-hidden !rounded-xl border text-left transition-colors ${on ? "border-primary bg-primary/10" : "border-border bg-card hover:border-foreground/25"}`}
                  >
                    <span className="block h-full w-12 shrink-0 overflow-hidden">
                      <FoodPhoto
                        name={f.name}
                        className="size-full !rounded-none transition-transform duration-500 group-hover:scale-105 motion-reduce:transform-none"
                      />
                    </span>
                    <span className="min-w-0 flex-1 px-2">
                      <span className="line-clamp-1 text-xs font-semibold">{f.name}</span>
                      <span className="flex items-center justify-between text-xs tabular-nums text-muted-foreground">
                        {n0(f.kcal ?? 0)} kcal <VerdictDot guide={guide} food={f} />
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
            {list.length > 80 && (
              <li className="grid w-32 shrink-0 place-items-center px-2 text-center text-xs text-muted-foreground">
                Mais {list.length - 80} alimentos. Use a busca para achar.
              </li>
            )}
          </ul>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            {group === "meus" && !query
              ? "Você ainda não criou nenhum alimento."
              : "Nenhum alimento com esse nome."}
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="h-10 rounded-xl bg-muted px-4 text-[13px] font-semibold text-foreground"
            >
              Criar alimento
            </button>
          </div>
        )}
      </section>

      <div className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <section
          aria-label={food.name}
          className="grid min-w-0 gap-4 rounded-2xl border border-border bg-card p-3.5 md:grid-cols-[13rem_minmax(0,1fr)] lg:gap-6"
        >
          <div className="grid min-w-0 content-start gap-2">
            <PortionPlate food={food} amount={amount} />
            <PortionControls key={food.id} food={food} amount={amount} onAmount={setAmount} />
          </div>
          <div className="grid min-w-0 content-start gap-2.5">
            <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
              <div className="min-w-0 flex-1 basis-56">
                <h3 className="text-xl font-bold leading-tight">{food.name}</h3>
                <PlanVerdict guide={guide} food={food} onPick={pick} />
                <div className="mt-1.5">
                  <HealthHint
                    food={food}
                    onPick={pick}
                    tagsOnly={verdictFor(guide, food.id) !== null}
                  />
                </div>
              </div>
              <p className="font-display text-3xl font-extrabold leading-none tabular-nums sm:text-right">
                <CountText>{n0(n.kcal)}</CountText>
                <span className="block pt-1 font-sans text-[13px] font-medium text-muted-foreground">
                  kcal em {n1(amount)} {unit}
                </span>
              </p>
            </header>
            <div className="grid gap-2">
              <MacroStrip n={n} className="h-2.5" />
              <MacroList n={n} />
            </div>
            <DayImpact add={n} total={total} target={target} />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void logNow()}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground transition-transform hover:brightness-110 active:scale-[.98] disabled:opacity-60"
              >
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                Registrar agora
              </button>
              <button
                type="button"
                onClick={addToTray}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-muted px-4 text-sm font-semibold transition-transform hover:brightness-110 active:scale-[.98]"
              >
                <Plus size={16} /> Pôr no prato
              </button>
              {customIds.has(food.id) && (
                <button
                  type="button"
                  onClick={() => void removeFood()}
                  className="inline-flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-destructive hover:bg-destructive/10"
                >
                  <Trash2 size={16} /> Excluir alimento
                </button>
              )}
            </div>
            {notice && (
              <p
                role={notice.ok ? "status" : "alert"}
                className={`rounded-xl px-3 py-2 text-[13px] font-medium ${notice.ok ? "bg-primary/10" : "bg-destructive/10 text-destructive"}`}
              >
                {notice.text}
              </p>
            )}
          </div>
        </section>
        <Tray
          tray={tray}
          guide={guide}
          busy={busy}
          onChange={setTray}
          onOpen={pick}
          onSave={async (name) => {
            if (
              !(await dialog.confirm(
                "Registrar prato?",
                `${name} com ${tray.length} ${tray.length === 1 ? "alimento" : "alimentos"} entra no seu dia.`,
                false,
                "Registrar prato",
              ))
            )
              return;
            if (
              await run(
                () =>
                  saveFoodMeal({
                    p_patient_id: patientId,
                    p_name: name,
                    p_items: tray.map((t) => ({ id: t.food.id, grams: t.grams })),
                    p_request_id: crypto.randomUUID(),
                    p_replace_id: null,
                  }),
                `${name} registrado no seu dia.`,
              )
            )
              setTray([]);
          }}
        />
      </div>

      <section
        aria-label="Mais sobre o alimento"
        className="grid min-w-0 gap-4 rounded-2xl border border-border bg-card p-4"
      >
        <PillTabs
          value={more}
          onChange={setMore}
          label="Mais sobre o alimento"
          className="justify-self-start [&_button]:!h-9 [&_button]:!text-[13px]"
          options={[
            { value: "vitaminas", label: "Vitaminas e minerais" },
            { value: "comparar", label: "Comparar" },
            { value: "inverso", label: "Quanto preciso comer?" },
          ]}
        />
        <div key={more} className="nv-fade-in min-w-0">
          {more === "vitaminas" && <MicroFacts food={food} n={n} />}
          {more === "comparar" && <SimilarFoods food={food} foods={usable} onPick={pick} />}
          {more === "inverso" && (
            <NeedCalculator
              food={food}
              foods={usable}
              left={left}
              onPick={pick}
              onUse={setAmount}
            />
          )}
        </div>
      </section>

      {creating && (
        <CreateFoodSheet
          patientId={patientId}
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            setReloadCustom((v) => v + 1);
            setQuery("");
            setGroup("meus");
            if (id) pick(id);
            setNotice({ ok: true, text: "Alimento criado. Só você vê." });
          }}
        />
      )}
    </div>
  );
}

/** Cor do alimento no plano; sem opinião do plano, vale a leitura geral de saúde. */
function VerdictDot({ guide, food }: { guide: DietGuide; food: Ingredient }) {
  const v = verdictFor(guide, food.id);
  if (!v) return <HealthDot food={food} />;
  return (
    <span
      className="inline-block size-2 shrink-0 rounded-full"
      style={{ background: verdictColors[v] }}
      title={`${verdictLabels[v]}: ${guide.short}`}
    >
      <span className="sr-only">{verdictLabels[v]}</span>
    </span>
  );
}

/** O que o plano diz sobre o alimento, por quê, e por qual trocar quando é para evitar. */
function PlanVerdict({
  guide,
  food,
  onPick,
}: {
  guide: DietGuide;
  food: Ingredient;
  onPick: (id: string) => void;
}) {
  const v = verdictFor(guide, food.id);
  if (!v) return null;
  const why = guide.foods[v].find((x) => x.id === food.id)?.why;
  const swaps =
    v === "avoid"
      ? guide.foods.prefer
          .map((x) => ingredientById.get(x.id))
          .filter((x) => x?.group === food.group)
          .slice(0, 3)
      : [];
  return (
    <p className="mt-1.5 text-[13px] leading-snug">
      <i
        aria-hidden="true"
        className="mr-1.5 inline-block size-2.5 rounded-full"
        style={{ background: verdictColors[v] }}
      />
      <b>{verdictLabels[v]}</b> no plano {guide.short}
      {why && <span className="text-muted-foreground">: {why}</span>}
      {swaps.length > 0 && (
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
          Troque por
          {swaps.map((s) => (
            <button
              key={s!.id}
              type="button"
              onClick={() => onPick(s!.id)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-muted pl-1 pr-3 font-semibold transition-transform active:scale-95"
            >
              <FoodPhoto name={s!.name} className="size-6 !rounded-full" /> {shortFood(s!.name)}
            </button>
          ))}
        </span>
      )}
    </p>
  );
}

/** Prato em montagem: a comida aparece na louça conforme entra. */
function Tray({
  tray,
  guide,
  busy,
  onChange,
  onOpen,
  onSave,
}: {
  tray: TrayItem[];
  guide: DietGuide;
  busy: boolean;
  onChange: (t: TrayItem[]) => void;
  onOpen: (id: string) => void;
  onSave: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState("Almoço");
  const [active, setActive] = useState<string | null>(null);
  const slices = useMemo(() => foodSlices(tray), [tray]);
  const check = adherence(
    guide,
    tray.map((t) => ({ id: t.food.id, name: shortFood(t.food.name) })),
  );
  const total = sumNutrients(tray.map((t) => nutrientsFor(t.food, t.grams)));
  return (
    <aside
      aria-label="Meu prato"
      className="grid min-w-0 content-start gap-3 rounded-2xl border border-border bg-card p-4 sm:max-xl:grid-cols-[12rem_minmax(0,1fr)]"
    >
      <div className="min-w-0">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-base font-bold">Meu prato</h3>
          {tray.length > 0 && (
            <span className="text-[13px] font-bold tabular-nums">
              <CountText>{`${n0(total.kcal)} kcal`}</CountText>
            </span>
          )}
        </div>
        <div className="mx-auto mt-2 w-full max-w-44">
          <DayPlate
            slices={slices}
            active={active}
            onActive={setActive}
            label={tray.length ? `Prato com ${tray.length} alimentos` : "Prato vazio"}
            note={(s) => `${n0(s.value)} g`}
            describe={(s) => `${s.items[0].name}: ${n0(s.value)} g`}
          />
        </div>
      </div>
      <div className="grid min-w-0 content-start gap-3">
        {tray.length ? (
          <>
            <MacroStrip n={total} />
            {check.score !== null && (
              <p className="text-[13px] leading-snug text-muted-foreground">
                Nota <b className="tabular-nums text-foreground">{check.score}</b> no plano{" "}
                {guide.short}.{check.avoided.length > 0 && ` Evite: ${check.avoided.join(", ")}.`}
              </p>
            )}
            <ul>
              {tray.map((t) => (
                <li
                  key={t.food.id}
                  className="nv-swap-in flex items-center gap-2 border-b border-border/70 py-1.5 last:border-0"
                >
                  <button
                    type="button"
                    onClick={() => onOpen(t.food.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <FoodPhoto name={t.food.name} className="size-9" />
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold">
                        {shortFood(t.food.name)}
                      </span>
                      <span className="block text-xs tabular-nums text-muted-foreground">
                        {n1(t.grams)} {baseUnit(t.food)}, {n0(nutrientsFor(t.food, t.grams).kcal)}{" "}
                        kcal
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Tirar ${shortFood(t.food.name)} do prato`}
                    onClick={() => onChange(tray.filter((x) => x.food.id !== t.food.id))}
                    className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X size={15} />
                  </button>
                </li>
              ))}
            </ul>
            <div className="grid gap-2">
              <select
                aria-label="Nome da refeição"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-10 w-full !rounded-xl border border-border bg-background px-3 text-sm font-semibold"
              >
                {["Café da manhã", "Almoço", "Lanche", "Jantar", "Ceia"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onSave(name)}
                className="h-11 rounded-xl bg-primary text-sm font-bold text-primary-foreground hover:brightness-110 disabled:opacity-60"
              >
                Registrar {name.toLowerCase()}
              </button>
              <button
                type="button"
                onClick={() => onChange([])}
                className="h-9 rounded-xl text-[13px] font-semibold text-muted-foreground hover:text-foreground"
              >
                Esvaziar prato
              </button>
            </div>
          </>
        ) : (
          <p className="text-center text-[13px] text-muted-foreground sm:max-xl:text-left">
            Junte vários alimentos com “Pôr no prato” e registre a refeição de uma vez.
          </p>
        )}
      </div>
    </aside>
  );
}
