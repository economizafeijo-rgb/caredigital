/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ChevronDown, Loader2, Plus, Scale, Search, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { shortFood } from "@/lib/day-plate";
import { dietTagLabels, dietTags, type DietTag } from "@/lib/food-diet";
import { foodDetail, foodFromRow, foodGroups, matchesFood, showcaseRank } from "@/lib/food-groups";
import { foodHealth } from "@/lib/food-health";
import { nutrientsFor } from "@/lib/food-parser";
import { ingredients, regionalFoodIds, type Ingredient } from "@/lib/nutrition-catalog";
import { logFoodPortion, withLocalFoods } from "@/lib/food-save";
import { foodPhoto, PHOTO_CREDIT } from "@/lib/food-photo";
import { TEA_GUIDE } from "@/lib/tea-guide";
import { TeaGuideCard } from "./TeaGuideCard";
import { baseUnit, clampPortion, startAmount } from "@/lib/portion-units";
import { CountText } from "./CountText";
import { useDailyNutrition, type DailyNutrition } from "./DailyNutritionPanel";
import {
  DayImpact,
  FACTS,
  MicroFacts,
  NeedCalculator,
  SimilarFoods,
  type FactKey,
} from "./FoodFacts";
import { HealthDot, HealthHint } from "./FoodHealthHint";
import { FoodPhoto } from "./FoodPhoto";
import { PillTabs } from "./PillTabs";
import { PortionControls, PortionPlate } from "./PortionStage";
import { MacroList, MacroStrip } from "./RecipeViews";
import { Sheet } from "./Sheet";

const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");
const n1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const PAGE = 48;
const MAX_COMPARE = 3;
type Person = { patientId: string; ownerId: string };
type Group = "todos" | "regionais" | Ingredient["group"];
type Order = "comuns" | "nome" | "protein" | "fiber" | "kcal" | "fat";
const ORDERS: { value: Order; label: string; fact: FactKey }[] = [
  { value: "comuns", label: "Mais comuns", fact: "protein" },
  { value: "nome", label: "De A a Z", fact: "protein" },
  { value: "protein", label: "Mais proteína", fact: "protein" },
  { value: "fiber", label: "Mais fibras", fact: "fiber" },
  { value: "kcal", label: "Menos calorias", fact: "protein" },
  { value: "fat", label: "Menos gordura", fact: "fat" },
];
type Filter = DietTag | "frequente";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "frequente", label: "Pode ser frequente" },
  ...(Object.keys(dietTagLabels) as DietTag[]).map((k) => ({ key: k, label: dietTagLabels[k] })),
];
const local = ingredients.filter((f) => f.kcal !== null);

/** Tabela de alimentos do banco; sem acesso a ela, a cópia que vem no aplicativo. */
function useCatalog() {
  const [foods, setFoods] = useState<Ingredient[] | null>(null);
  const [person, setPerson] = useState<Person | null>(null);
  useEffect(() => {
    let active = true;
    const db = supabase as any;
    void (async () => {
      const r = await db
        .from("care_food_catalog")
        .select("id,name,food_group,kcal,protein_g,carbs_g,fat_g,fiber_g,provenance,note,flags")
        .order("name")
        .limit(1000);
      if (!active) return;
      const old = (x: any) => (x.flags ?? []).includes("arquivado");
      const rows = (r.data ?? []).filter((x: any) => !old(x));
      setFoods(
        r.error || !rows.length
          ? local
          : withLocalFoods(
              rows.map(foodFromRow),
              (r.data ?? []).filter(old).map((x: any) => x.id),
            ),
      );
    })();
    void (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) return;
      const [grant, own] = await Promise.all([
        db.from("care_patient_access").select("patient_id").eq("user_id", data.user.id).limit(1),
        db.from("care_patients").select("id").eq("owner_id", data.user.id).limit(1),
      ]);
      const id = grant.data?.[0]?.patient_id ?? own.data?.[0]?.id;
      if (!id) return;
      const p = await db.from("care_patients").select("owner_id").eq("id", id).maybeSingle();
      if (active && p.data?.owner_id) setPerson({ patientId: id, ownerId: p.data.owner_id });
    })();
    return () => {
      active = false;
    };
  }, []);
  return { foods, person };
}

export function FoodLibrary() {
  const { foods, person } = useCatalog();
  return person ? (
    <WithDay foods={foods} person={person} />
  ) : (
    <Library foods={foods} person={null} day={null} />
  );
}
function WithDay({ foods, person }: { foods: Ingredient[] | null; person: Person }) {
  const day = useDailyNutrition(person.patientId, person.ownerId, 0);
  return <Library foods={foods} person={person} day={day} />;
}

function Library({
  foods,
  person,
  day,
}: {
  foods: Ingredient[] | null;
  person: Person | null;
  day: DailyNutrition | null;
}) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<Group>("todos");
  const [order, setOrder] = useState<Order>("comuns");
  const [filters, setFilters] = useState<Filter[]>([]);
  const [shown, setShown] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const all = useMemo(() => foods ?? [], [foods]);
  const byId = useMemo(() => new Map(all.map((f) => [f.id, f])), [all]);
  const rank = useMemo(() => showcaseRank(all), [all]);
  const list = useMemo(() => {
    const out = all.filter(
      (f) =>
        (group === "todos" ||
          (group === "regionais" ? regionalFoodIds.has(f.id) : f.group === group)) &&
        matchesFood(f.name, query) &&
        filters.every((k) =>
          k === "frequente" ? foodHealth(f).level === "frequente" : dietTags(f).includes(k),
        ),
    );
    const last = (v: number | null) => v ?? Infinity;
    if (order === "protein" || order === "fiber")
      out.sort((a, b) => (b[order] ?? -1) - (a[order] ?? -1));
    else if (order === "kcal" || order === "fat")
      out.sort((a, b) => last(a[order]) - last(b[order]));
    else
      out.sort(
        (a, b) =>
          (order === "comuns" ? rank.get(a.id)! - rank.get(b.id)! : 0) ||
          a.name.localeCompare(b.name, "pt-BR"),
      );
    return out;
  }, [all, rank, query, group, order, filters]);
  useEffect(() => setShown(PAGE), [query, group, order, filters]);
  const fact = FACTS.find((f) => f.key === ORDERS.find((o) => o.value === order)!.fact)!;
  const open = openId ? byId.get(openId) : undefined;
  const chosen = picked.flatMap((id) => byId.get(id) ?? []);
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id].slice(-MAX_COMPARE)));

  return (
    <section aria-label="Biblioteca alimentar" className="grid min-w-0 content-start gap-4 pb-24">
      <header className="flex min-w-0 flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-extrabold leading-tight">
            Biblioteca alimentar
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {foods ? `${n0(all.length)} alimentos` : "Alimentos"} com calorias, nutrientes e medidas
            caseiras.{" "}
            <Link
              to="/cliente"
              hash="cardapios"
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              Ir para Dietas e cardápios
            </Link>
          </p>
        </div>
        {day && <TodayStrip day={day} />}
      </header>

      <div className="grid min-w-0 gap-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <label className="relative min-w-0 flex-1 basis-64">
            <Search
              size={18}
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              autoComplete="off"
              type="search"
              aria-label="Pesquisar alimento"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Arroz, tambaqui, açaí…"
              className="h-12 w-full !rounded-2xl border border-border bg-card !pl-11 pr-3 text-base"
            />
          </label>
          <select
            aria-label="Ordenar alimentos"
            value={order}
            onChange={(e) => setOrder(e.target.value as Order)}
            className="h-12 !rounded-2xl border border-border bg-card px-4 text-sm font-semibold"
          >
            {ORDERS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <PillTabs
            value={group}
            onChange={setGroup}
            label="Grupo de alimentos"
            className="[&_button]:!h-9 [&_button]:!text-[13px]"
            options={[
              { value: "todos" as Group, label: "Todos" },
              { value: "regionais" as Group, label: "Do Acre" },
              ...foodGroups.map((g) => ({ value: g.key as Group, label: g.label })),
            ]}
          />
          <div className="flex min-w-0 flex-wrap gap-x-4 gap-y-1">
            {FILTERS.map((f) => (
              <label
                key={f.key}
                className="flex min-h-9 cursor-pointer items-center gap-2 text-[13px] font-medium"
              >
                <input
                  type="checkbox"
                  checked={filters.includes(f.key)}
                  onChange={() =>
                    setFilters((v) =>
                      v.includes(f.key) ? v.filter((x) => x !== f.key) : [...v, f.key],
                    )
                  }
                  className="size-4 accent-primary"
                />
                {f.label}
              </label>
            ))}
          </div>
        </div>
      </div>

      <p role="status" className="text-[13px] text-muted-foreground">
        {foods
          ? `${n0(list.length)} ${list.length === 1 ? "alimento" : "alimentos"}, valores por 100 g ou 100 ml`
          : "Carregando alimentos…"}
      </p>
      {foods && !list.length ? (
        <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          Nenhum alimento com essa busca e esses filtros.
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setGroup("todos");
              setFilters([]);
            }}
            className="h-10 rounded-xl bg-muted px-4 text-[13px] font-semibold text-foreground"
          >
            Limpar busca e filtros
          </button>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {list.slice(0, shown).map((f, i) => {
            const on = picked.includes(f.id);
            return (
              <li
                key={f.id}
                style={{ animationDelay: `${Math.min(i % PAGE, 12) * 25}ms` }}
                className={`nv-meal-card group relative min-w-0 overflow-hidden rounded-2xl border bg-card transition-colors ${on ? "border-primary" : "border-border hover:border-foreground/25"}`}
              >
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setOpenId(f.id)}
                  className="flex h-full w-full flex-col !rounded-none text-left"
                >
                  <span className="block h-28 w-full overflow-hidden">
                    <FoodPhoto
                      name={f.name}
                      className="size-full !rounded-none transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:transform-none"
                    />
                  </span>
                  <span className="flex w-full flex-1 flex-col gap-1.5 p-3">
                    <span className="flex flex-1 items-start justify-between gap-2">
                      <span className="min-w-0 leading-snug">
                        <span className="line-clamp-2 text-sm font-bold">{shortFood(f.name)}</span>
                        <span className="line-clamp-1 text-xs text-muted-foreground">
                          {foodDetail(f.name)}
                        </span>
                      </span>
                      <HealthDot food={f} className="mt-1.5" />
                    </span>
                    <span className="flex flex-wrap justify-between gap-x-2 text-[12.5px] tabular-nums text-muted-foreground">
                      <span>
                        <b className="text-foreground">{n0(f.kcal ?? 0)}</b> kcal
                      </span>
                      <span>
                        <b className="text-foreground">{n1(f[fact.key] ?? 0)}</b> g{" "}
                        {fact.key === "protein" ? "prot." : fact.label.toLowerCase()}
                      </span>
                    </span>
                    <MacroStrip
                      n={{ protein: f.protein ?? 0, carbs: f.carbs ?? 0, fat: f.fat ?? 0 }}
                    />
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`${on ? "Tirar da" : "Pôr na"} comparação: ${shortFood(f.name)}`}
                  title="Comparar"
                  onClick={() => toggle(f.id)}
                  className={`absolute right-2 top-2 grid size-9 place-items-center rounded-full transition-colors ${on ? "bg-primary text-primary-foreground" : "bg-black/60 text-white hover:bg-black/80"}`}
                >
                  {on ? <Check size={16} /> : <Scale size={15} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {list.length > shown && (
        <button
          type="button"
          onClick={() => setShown((v) => v + PAGE)}
          className="mx-auto h-11 rounded-xl bg-muted px-6 text-sm font-semibold hover:brightness-110"
        >
          Mostrar mais {Math.min(PAGE, list.length - shown)}
        </button>
      )}

      {chosen.length > 0 && !open && !comparing && (
        <div
          style={{ maxWidth: 576 }}
          className="nv-sheet-up fixed inset-x-3 bottom-[max(.75rem,env(safe-area-inset-bottom))] z-[70] mx-auto flex items-center gap-3 rounded-2xl border border-border bg-card p-2.5 shadow-2xl max-lg:bottom-[calc(5rem+env(safe-area-inset-bottom))]"
        >
          <ul className="flex min-w-0 flex-1 items-center gap-1.5">
            {chosen.map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  aria-label={`Tirar ${shortFood(f.name)}`}
                  onClick={() => toggle(f.id)}
                  className="group/x relative block"
                >
                  <FoodPhoto name={f.name} className="size-11" />
                  <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-foreground text-background">
                    <X size={11} />
                  </span>
                </button>
              </li>
            ))}
            {chosen.length < 2 && (
              <li className="ml-1 text-[13px] text-muted-foreground">Escolha mais um alimento</li>
            )}
          </ul>
          <button
            type="button"
            disabled={chosen.length < 2}
            onClick={() => setComparing(true)}
            className="h-11 shrink-0 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground disabled:opacity-40"
          >
            Comparar
          </button>
        </div>
      )}
      {comparing && chosen.length > 1 && (
        <CompareSheet
          foods={chosen}
          onClose={() => setComparing(false)}
          onOpen={(id) => {
            setComparing(false);
            setOpenId(id);
          }}
        />
      )}
      {open && (
        <FoodSheet
          key={open.id}
          food={open}
          foods={all}
          person={person}
          day={day}
          comparing={picked.includes(open.id)}
          onCompare={() => toggle(open.id)}
          onPick={setOpenId}
          onClose={() => setOpenId(null)}
        />
      )}
    </section>
  );
}

function TodayStrip({ day }: { day: DailyNutrition }) {
  return (
    <ul
      aria-label="Seu dia até agora"
      className="grid min-w-0 flex-1 grid-cols-2 gap-x-5 gap-y-2.5 sm:max-w-2xl sm:grid-cols-4"
    >
      {FACTS.slice(0, 4).map((f) => {
        const k = f.key as "kcal" | "protein" | "carbs" | "fat";
        return (
          <li key={k} className="min-w-0 text-[13px]">
            <span className="text-muted-foreground">{f.label} hoje</span>
            <span className="block tabular-nums">
              <b className="text-base">
                <CountText>{n0(day.total[k])}</CountText>
              </b>
              <span className="text-muted-foreground">
                {" "}
                de {n0(day.target[k])} {f.unit}
              </span>
            </span>
            <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-foreground/10">
              <i
                className="block h-full rounded-full transition-[width] duration-700 ease-out"
                style={{
                  width: `${Math.min(100, (day.total[k] / (day.target[k] || 1)) * 100)}%`,
                  background: f.color,
                }}
              />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function FoodSheet({
  food,
  foods,
  person,
  day,
  comparing,
  onCompare,
  onPick,
  onClose,
}: {
  food: Ingredient;
  foods: Ingredient[];
  person: Person | null;
  day: DailyNutrition | null;
  comparing: boolean;
  onCompare: () => void;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const guide = TEA_GUIDE[food.id];
  const [amount, setAmount] = useState(startAmount(food));
  const [tab, setTab] = useState<"guia" | "dia" | "vitaminas" | "inverso" | "comparar">(
    guide ? "guia" : day ? "dia" : "vitaminas",
  );
  const [state, setState] = useState<{ busy?: boolean; ok?: string; error?: string }>({});
  // A mesma tentativa repete o identificador, para não registrar duas vezes.
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const n = nutrientsFor(food, amount);
  const unit = baseUnit(food);
  const credit = PHOTO_CREDIT[foodPhoto(food.name) ?? ""];
  const change = (v: number) => {
    setAmount(clampPortion(v));
    setRequestId(crypto.randomUUID());
    setState({});
  };
  async function register() {
    if (!person || state.busy) return;
    setState({ busy: true });
    const { error } = await logFoodPortion({
      p_patient_id: person.patientId,
      p_food_id: food.id,
      p_grams: amount,
      p_request_id: requestId,
    });
    if (error) return setState({ error: `Não foi possível registrar: ${error.message}` });
    setRequestId(crypto.randomUUID());
    setState({ ok: `${n1(amount)} ${unit} no seu dia.` });
    day?.refresh();
  }
  const left = day
    ? {
        kcal: Math.max(0, day.target.kcal - day.total.kcal),
        protein: Math.max(0, day.target.protein - day.total.protein),
        carbs: Math.max(0, day.target.carbs - day.total.carbs),
        fat: Math.max(0, day.target.fat - day.total.fat),
      }
    : undefined;
  return (
    <Sheet
      title={food.name}
      width={920}
      onClose={onClose}
      footer={
        <>
          <p
            role={state.error ? "alert" : "status"}
            className={`mr-auto min-w-0 flex-1 basis-40 text-[13px] empty:hidden ${state.error ? "text-destructive" : state.ok ? "font-semibold" : "text-muted-foreground"}`}
          >
            {state.error ?? state.ok ?? (person ? "" : "Entre na sua conta para registrar.")}
          </p>
          <button
            type="button"
            onClick={onCompare}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-muted px-4 text-sm font-semibold hover:brightness-110"
          >
            {comparing ? <Check size={16} /> : <Scale size={16} />}
            {comparing ? "Na comparação" : "Comparar"}
          </button>
          {person ? (
            <button
              type="button"
              disabled={state.busy || Boolean(state.ok)}
              onClick={() => void register()}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground hover:brightness-110 disabled:opacity-60"
            >
              {state.busy ? (
                <Loader2 size={16} className="animate-spin" />
              ) : state.ok ? (
                <Check size={16} />
              ) : (
                <Plus size={16} />
              )}
              {state.ok ? "Registrado" : `Registrar ${n1(amount)} ${unit}`}
            </button>
          ) : (
            <Link
              to="/entrar"
              className="inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground"
            >
              Entrar
            </Link>
          )}
        </>
      }
    >
      <div className="grid min-w-0 gap-3">
        {!guide && (
          <HealthHint food={food} onPick={(id) => foods.some((f) => f.id === id) && onPick(id)} />
        )}
        <div className="grid min-w-0 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-6">
          <PortionPlate food={food} amount={amount} />
          <div className="grid min-w-0 content-center gap-2.5">
            <p className="font-display text-4xl font-extrabold leading-none tabular-nums">
              <CountText>{n0(n.kcal)}</CountText>
              <span className="ml-2 font-sans text-sm font-medium text-muted-foreground">
                kcal em {n1(amount)} {unit}
              </span>
            </p>
            <PortionControls food={food} amount={amount} onAmount={change} />
            {/* O chá medicinal não tem macros: o espaço fica para o guia de uso. */}
            {!guide && (
              <div className="grid gap-1.5 max-sm:-ml-[7.25rem]">
                <MacroStrip n={n} className="h-2" />
                <MacroList n={n} />
              </div>
            )}
          </div>
        </div>
        <PillTabs
          value={tab}
          onChange={setTab}
          label="Mais sobre o alimento"
          className="justify-self-start [&_button]:!h-9 [&_button]:!text-[13px]"
          options={[
            ...(guide ? [{ value: "guia" as const, label: "Para que serve" }] : []),
            ...(day ? [{ value: "dia" as const, label: "No seu dia" }] : []),
            { value: "vitaminas" as const, label: "Vitaminas" },
            { value: "inverso" as const, label: "Quanto preciso?" },
            { value: "comparar" as const, label: "Parecidos" },
          ]}
        />
        <div key={tab} className="nv-fade-in min-w-0 sm:min-h-[8.5rem]">
          {tab === "guia" && guide && <TeaGuideCard guide={guide} />}
          {tab === "dia" && day && (
            <DayImpact
              // Depois de registrar, a porção já está no total do dia.
              add={state.ok ? { kcal: 0, protein: 0, carbs: 0, fat: 0 } : n}
              total={day.total}
              target={day.target}
            />
          )}
          {tab === "vitaminas" && <MicroFacts food={food} n={n} />}
          {tab === "inverso" && (
            <NeedCalculator food={food} foods={foods} left={left} onUse={change} onPick={onPick} />
          )}
          {tab === "comparar" && <SimilarFoods food={food} foods={foods} onPick={onPick} />}
        </div>
        {(food.note || food.provenance) && (
          <details className="group text-xs text-muted-foreground">
            <summary className="flex w-fit cursor-pointer list-none items-center gap-1 rounded-lg font-semibold hover:text-foreground [&::-webkit-details-marker]:hidden">
              Sobre estes valores
              <ChevronDown size={14} className="transition-transform group-open:rotate-180" />
            </summary>
            <p className="mt-1">
              {food.note} {food.provenance && `Fonte: ${food.provenance}.`} Valores aproximados.
            </p>
            {credit && (
              <a
                href={credit.url}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-block underline underline-offset-2"
              >
                {credit.text}
              </a>
            )}
          </details>
        )}
      </div>
    </Sheet>
  );
}

function CompareSheet({
  foods,
  onClose,
  onOpen,
}: {
  foods: Ingredient[];
  onClose: () => void;
  onOpen: (id: string) => void;
}) {
  const [by, setBy] = useState<"100" | "porcao">("100");
  const cols = foods.map((f) => ({ f, amount: by === "100" ? 100 : startAmount(f) }));
  const grid = { gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))` };
  return (
    <Sheet title="Comparar alimentos" width={760} onClose={onClose}>
      <PillTabs
        value={by}
        onChange={setBy}
        label="Comparar por"
        options={[
          { value: "100", label: "Mesma quantidade (100)" },
          { value: "porcao", label: "Porção usual" },
        ]}
      />
      <div className="mt-2.5 grid gap-3" style={grid}>
        {cols.map(({ f, amount }) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onOpen(f.id)}
            className="group min-w-0 overflow-hidden !rounded-2xl border border-border text-left hover:border-foreground/25"
          >
            <FoodPhoto name={f.name} className="h-16 w-full !rounded-none sm:h-20" />
            <span className="block px-2.5 py-1.5">
              <span className="line-clamp-2 text-[13px] font-bold leading-snug sm:text-sm">
                {shortFood(f.name)}
              </span>
              <span className="text-xs tabular-nums text-muted-foreground">
                {n1(amount)} {baseUnit(f)}
              </span>
            </span>
          </button>
        ))}
      </div>
      <dl className="mt-3 grid gap-2">
        {FACTS.map((m) => {
          const values = cols.map(({ f, amount }) =>
            f[m.key] === null ? null : ((f[m.key] ?? 0) * amount) / 100,
          );
          const max = Math.max(0.1, ...values.map((v) => v ?? 0));
          return (
            <div key={m.key}>
              <dt className="text-[13px] font-semibold">{m.label}</dt>
              <dd className="grid gap-3" style={grid}>
                {values.map((v, i) => (
                  <span key={cols[i].f.id} className="min-w-0">
                    <b className="text-[15px] leading-tight tabular-nums">
                      {v === null ? "sem dado" : `${n1(v)} ${m.unit}`}
                    </b>
                    <span className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-foreground/10">
                      <i
                        className="block h-full rounded-full transition-[width] duration-500 ease-out"
                        style={{ width: `${((v ?? 0) / max) * 100}%`, background: m.color }}
                      />
                    </span>
                  </span>
                ))}
              </dd>
            </div>
          );
        })}
      </dl>
    </Sheet>
  );
}
