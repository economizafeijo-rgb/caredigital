import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Check, ChevronDown, ChevronUp, Info, Minus, PencilLine, Plus, Search } from "lucide-react";
import { HowItWorks, foodHowTo } from "./HowItWorks";
import { FoodThumb, foodVisual } from "./FoodArt";
import { NutritionInfoCard } from "./MealSuggestions";
import { LivePlate } from "./LivePlate";
import { useMealDays } from "./area-metrics";
import { TEA_GUIDE } from "@/lib/tea-guide";
import { FoodContents } from "./FoodContents";
import { PlateBuilder, PlateRows, plateItems, withoutItem } from "./PlateBuilder";
import { EditingHeader, KindRail, NutritionSummary, SidePanel, SwapButton } from "./IntakeParts";
import { foodKinds, mealCombos, typicalFoods, type FoodKind } from "@/lib/care-intake-categories";
import { measureUnit, parseFoodText, sumNutrients } from "@/lib/food-parser";
import { foodPhoto } from "@/lib/food-photo";
import { detectDrink, onlyDrink, type DetectedDrink } from "@/lib/drink-detect";
import { foodsForKind, isRegionalFood, searchFoods } from "@/lib/food-search";

/** Cor de cada tipo de refeição, usada nos setores, no cabeçalho e no prato. */
export const mealTone: Record<FoodKind, string> = {
  fruta: "#22a55a",
  cafe_manha: "#f59e0b",
  almoco: "#10b981",
  jantar: "#6366f1",
  lanche: "#f43f5e",
  ceia: "#8b5cf6",
  refeicao: "#14b8a6",
  salada: "#84cc16",
  sopa: "#f97316",
  sobremesa: "#ec4899",
};

/** Prato que representa cada refeição. */
const mealPhoto: Record<FoodKind, string> = {
  fruta: "fruta",
  cafe_manha: "pao",
  almoco: "feijoada",
  jantar: "frangoassado",
  lanche: "sanduiche",
  ceia: "iogurte",
  refeicao: "cozido",
  salada: "salada",
  sopa: "sopa",
  sobremesa: "bolochocolate",
};
const photoOf = (kind: FoodKind) => `/images/alimentos/${mealPhoto[kind]}.webp`;

type Item = { label: string; text: string };
const nf = (n: number, digits = 0) => n.toLocaleString("pt-BR", { maximumFractionDigits: digits });

/**
 * Alimentos e líquidos não se misturam: bebidas têm a sua própria área.
 * Trechos servidos em copo/xícara/caneca são líquidos (o açaí é tratado como alimento).
 */
const liquidSegment =
  /^(\d+([.,]\d+)?\s+)?(copos?|x[ií]caras?|canecas?|garrafas?)\s+(de\s+)?(?!a[cç]a[ií])/i;
const liquidLabel =
  /^(caf[eé]( preto)?|leite( morno)?|suco|ch[aá]|[aá]gua|refrigerante|nescau|achocolatado|vitamina|limonada|isot[oô]nico|energ[eé]tico)\b/i;
const comboLabels: Record<string, string> = {
  "Cuscuz com ovo e café com leite": "Cuscuz com ovo",
  "Tapioca com queijo e suco de acerola": "Tapioca com queijo",
  "Pão com ovo e Nescau": "Pão com ovo",
  "Café acreano reforçado": "Baixaria com banana cozida",
  "Sanduíche natural e suco de maracujá": "Sanduíche natural",
  "Baião de dois com salada": "Baião de dois com salada",
  "Leite morno com maçã": "Maçã",
  "Chá com biscoito": "Biscoitos",
};
const stripLiquids = (items: Item[]): Item[] => {
  const seen = new Set<string>();
  const out: Item[] = [];
  for (const item of items) {
    const parts = item.text.split(/\s*,\s*/);
    const food = parts.filter((part) => !liquidSegment.test(part));
    if (!food.length || (food.length === parts.length && liquidLabel.test(item.label.trim())))
      continue;
    const changed = food.length !== parts.length;
    const next = {
      label: changed ? (comboLabels[item.label] ?? food.join(" e ")) : item.label,
      text: food.join(", "),
    };
    if (seen.has(next.text)) continue;
    seen.add(next.text);
    out.push(next);
  }
  return out;
};

const stats = new Map<string, { kcal: number; grams: number }>();
function statsOf(text: string) {
  let hit = stats.get(text);
  if (!hit) {
    const foods = parseFoodText(text);
    hit = {
      kcal: Math.round(sumNutrients(foods.map((f) => f.nutrients)).kcal),
      grams: Math.round(foods.reduce((s, f) => s + f.grams, 0)),
    };
    stats.set(text, hit);
  }
  return hit;
}

type Props = {
  patientId?: string;
  kind: FoodKind;
  onKind: (kind: FoodKind) => void;
  /** Bebida que já está no mesmo registro. */
  drink?: { text: string; ml: number } | null;
  /** Coloca (ou tira, com null) a bebida no registro, sem sair desta tela. */
  onPickDrink?: (card: DetectedDrink | null) => void;
  /** Avisa quando o que está sendo digitado é uma bebida. */
  onDrinkTyped?: (typed: boolean) => void;
  description: string;
  onDescription: (value: string) => void;
  portion: string;
  onPortion: (value: string) => void;
  consumedAt: string;
  onConsumedAt: (value: string) => void;
  error: string;
  saving: boolean;
  onCancel: () => void;
  topSlot?: ReactNode;
  /** Edição em aberto no outro grupo (ex.: refeição montada enquanto escolhe bebida). */
  overview?: ReactNode;
  /** Totais do registro inteiro (alimentos + bebida), quando há itens nos dois grupos. */
  totals?: { kcal: number; protein: number; carbs: number; fat: number; fiber: number };
  registerNote?: string;
};

export function MealBoard({
  patientId,
  kind,
  onKind,
  drink,
  onPickDrink,
  onDrinkTyped,
  description,
  onDescription,
  portion,
  onPortion,
  consumedAt,
  onConsumedAt,
  error,
  saving,
  onCancel,
  topSlot,
  overview,
  totals,
  registerNote,
}: Props) {
  const tone = mealTone[kind];
  const category = foodKinds.find((c) => c.value === kind)!;
  const [query, setQuery] = useState("");
  const [info, setInfo] = useState<Item | null>(null);
  // Item em foco (mouse/toque): suas características ficam sempre visíveis, longe do painel do prato.
  const [focus, setFocus] = useState<Item | null>(null);
  const focusInfo = useMemo(() => {
    if (!focus) return null;
    const parsed = parseFoodText(focus.text);
    if (!parsed.length) return null;
    const n = sumNutrients(parsed.map((f) => f.nutrients));
    const grams = Math.round(parsed.reduce((sum, f) => sum + f.grams, 0));
    return { ...n, amount: `${grams} ${parsed.length === 1 ? measureUnit(parsed[0].id) : "g"}` };
  }, [focus]);

  const contents = useMemo(() => parseFoodText(description), [description]);
  const focusPhoto =
    (focus && focusInfo && (foodPhoto(focus.label) || foodPhoto(focus.text))) || photoOf(kind);

  const isOn = (text: string) => description.toLowerCase().includes(text.toLowerCase());
  const toggle = (text: string) => {
    if (isOn(text)) {
      const idx = description.toLowerCase().indexOf(text.toLowerCase());
      const rest = (description.slice(0, idx) + description.slice(idx + text.length))
        .split(/\s*,\s*/)
        .map((p) => p.trim())
        .filter(Boolean);
      onDescription(rest.join(", "));
    } else
      onDescription(
        description.trim() ? `${description.trim().replace(/,\s*$/, "")}, ${text}` : text,
      );
  };

  const combos = useMemo(() => stripLiquids(mealCombos[kind] ?? []), [kind]);
  // Frutas: mostra todas as do catálogo (inclusive regionais), não só as mais comuns.
  const typical = useMemo(
    () => (kind === "fruta" ? foodsForKind("fruta") : stripLiquids(typicalFoods[kind] ?? [])),
    [kind],
  );
  const q = query.trim();
  const search = useMemo(() => searchFoods(q), [q]);
  // Café, suco e outras bebidas ficam só na lista de bebidas, para não aparecerem duas vezes.
  const found = useMemo(() => search.items.filter((i) => !onlyDrink(i.text)), [search]);
  const detected = useMemo(
    () =>
      detectDrink(
        q,
        found.map((i) => i.label),
      ),
    [q, found],
  );
  const drinkHits = onPickDrink ? detected.cards : [];
  const isDrink = detected.isDrink && drinkHits.length > 0;
  useEffect(() => onDrinkTyped?.(isDrink), [isDrink, onDrinkTyped]);
  useEffect(() => () => onDrinkTyped?.(false), [onDrinkTyped]);
  // A categoria é só uma sugestão: destaca a mais provável, sem limitar a busca.
  const suggestedKind = q.length >= 2 ? search.suggestedKind : null;

  // Texto livre: o que foi digitado é reconhecido pelo leitor de alimentos, mesmo fora das categorias.
  const typed = useMemo(() => (q.length >= 2 ? parseFoodText(q) : []), [q]);
  const drinkOn = (c: DetectedDrink) => drink?.text === c.text;
  const addTyped = () => {
    if (isDrink) {
      if (!drinkOn(drinkHits[0])) onPickDrink?.(drinkHits[0]);
      return;
    }
    if (!typed.length || isOn(q)) return;
    toggle(q);
    setQuery("");
  };

  const foods = useMemo(() => parseFoodText(`${portion} ${description}`), [portion, description]);
  const hasSelection = description.trim().length > 0;
  // No celular a lista fica aberta enquanto a pessoa escolhe vários alimentos; a barra leva ao prato.
  const [showPlate, setShowPlate] = useState(hasSelection);
  const onPlate = (hasSelection || !!drink) && showPlate;
  const [writing, setWriting] = useState(!hasSelection);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const total = useMemo(() => sumNutrients(foods.map((f) => f.nutrients)), [foods]);

  const items = useMemo(() => plateItems(description), [description]);

  // Quanto do dia esta refeição ocupa: soma o que já foi registrado na data escolhida.
  const days = useMealDays(patientId);
  const day = days?.find((d) => d.day === consumedAt.slice(0, 10)) ?? null;
  const meal = totals ?? total;
  const forecast = (
    [
      ["calorias", "Calorias", "kcal", "#f59e0b", day?.kcal, meal.kcal],
      ["proteina", "Proteínas", "g", "#f43f5e", day?.protein, meal.protein],
    ] as const
  ).flatMap(([metric, label, unit, color, before, add]) => {
    const target = day?.goals.find((g) => g.metric === metric)?.target;
    return target ? [{ label, unit, color, target, before: before ?? 0, add }] : [];
  });

  const card = (item: Item, index: number, prefix: string) => {
    const on = isOn(item.text),
      shown = info?.label === item.label,
      s = statsOf(item.text),
      v = foodVisual(item.text, item.label);
    return (
      <li
        key={`${prefix}-${item.label}`}
        className="nv-rise"
        style={{ animationDelay: `${Math.min(index, 14) * 20}ms` }}
      >
        <div
          className="nv-ft"
          data-on={on || undefined}
          draggable={!on}
          onDragStart={(e) => {
            e.dataTransfer.setData("text/x-nv-food", item.text);
            e.dataTransfer.effectAllowed = "copy";
          }}
        >
          <button
            type="button"
            aria-pressed={on}
            aria-label={`${on ? "Remover" : "Adicionar"} ${item.label}`}
            onClick={() => {
              setFocus(item);
              toggle(item.text);
            }}
            onMouseEnter={() => setFocus(item)}
            onFocus={() => setFocus(item)}
            className="nv-ft-main"
          >
            <span className="nv-ft-pic">
              <FoodThumb text={item.text} label={item.label} visual={v} className="size-full" />
              <span aria-hidden="true" className="nv-ft-add">
                {on ? <Check size={16} strokeWidth={3} /> : <Plus size={16} strokeWidth={2.5} />}
              </span>
              {isRegionalFood(item.text) && <span className="nv-ft-tag">Regional</span>}
            </span>
            <span className="nv-ft-txt">
              <strong>{item.label}</strong>
              <span>{s.kcal > 0 ? `${s.kcal} kcal · ${s.grams} g` : "porção usual"}</span>
            </span>
          </button>
          <button
            type="button"
            aria-label={`Informações nutricionais de ${item.label}`}
            aria-expanded={shown}
            title="Informações nutricionais"
            onClick={() => setInfo(shown ? null : item)}
            className="nv-ft-info"
          >
            <Info size={15} />
          </button>
        </div>
      </li>
    );
  };

  const section = (title: string, hint: string, items: Item[], prefix: string) =>
    items.length ? (
      <section aria-label={title}>
        <h3>
          <button
            type="button"
            aria-expanded={!closed[prefix]}
            onClick={() => setClosed((all) => ({ ...all, [prefix]: !all[prefix] }))}
            className="nv-ft-head"
          >
            {title} <span>{hint}</span>
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        </h3>
        {!closed[prefix] && (
          <ul className="nv-ft-grid">{items.map((item, i) => card(item, i, prefix))}</ul>
        )}
      </section>
    ) : null;

  const guided = (c: DetectedDrink) => parseFoodText(c.text).some((f) => TEA_GUIDE[f.id]);

  const drinkSection = drinkHits.length > 0 && (
    <section aria-label="Bebidas encontradas">
      <h3 className="nv-ft-head">
        Bebidas{" "}
        <span>{isDrink ? "vai junto no registro e na hidratação" : "também encontradas"}</span>
      </h3>
      <ul className="nv-ft-grid">
        {drinkHits.map((c, i) => {
          const on = drinkOn(c);
          const ml = on ? drink!.ml : c.ml;
          const step = (n: number) =>
            onPickDrink?.({ ...c, ml: Math.min(1500, Math.max(10, ml + n)) });
          return (
            <li key={c.key} className="nv-rise" style={{ animationDelay: `${i * 20}ms` }}>
              <div className="nv-ft nv-ft-drink" data-on={on || undefined}>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={`${on ? "Remover" : "Adicionar"} ${c.label}`}
                  onClick={() => onPickDrink?.(on ? null : c)}
                  className="nv-ft-main"
                >
                  <span className="nv-ft-pic">
                    <FoodThumb text={c.text} label={c.label} className="size-full" />
                    <span aria-hidden="true" className="nv-ft-add">
                      {on ? (
                        <Check size={16} strokeWidth={3} />
                      ) : (
                        <Plus size={16} strokeWidth={2.5} />
                      )}
                    </span>
                    <span className="nv-ft-tag">Bebida</span>
                  </span>
                  <span className="nv-ft-txt">
                    <strong>{c.label}</strong>
                    {!on && <span>{c.ml} ml</span>}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`${guided(c) ? "Para que serve e como tomar" : "Informações nutricionais de"} ${c.label}`}
                  title={guided(c) ? "Para que serve e como tomar" : "Informações nutricionais"}
                  onClick={() => setInfo({ label: c.label, text: `${ml} ml de ${c.text}` })}
                  className="nv-ft-info"
                >
                  <Info size={15} />
                </button>
                {guided(c) && (
                  <button
                    type="button"
                    onClick={() => setInfo({ label: c.label, text: `${ml} ml de ${c.text}` })}
                    className="w-full border-t border-border px-2.5 py-2 text-left text-xs font-bold text-primary"
                  >
                    Para que serve e como tomar
                  </button>
                )}
                {on && (
                  <div className="nv-ft-ml" role="group" aria-label={`Volume de ${c.label}`}>
                    <button type="button" aria-label="Menos 50 ml" onClick={() => step(-50)}>
                      <Minus size={14} />
                    </button>
                    <b aria-live="polite">{ml} ml</b>
                    <button type="button" aria-label="Mais 50 ml" onClick={() => step(50)}>
                      <Plus size={14} />
                    </button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 lg:grid lg:grid-cols-[12rem_minmax(0,1fr)_24rem] lg:overflow-hidden">
      <div className={onPlate ? "hidden lg:contents" : "contents"}>
        <KindRail
          legend="Qual refeição?"
          group="food"
          items={foodKinds.map((c) => ({
            value: c.value,
            label: c.label,
            hint: c.hint,
            color: mealTone[c.value],
            photo: photoOf(c.value),
          }))}
          active={kind}
          suggested={suggestedKind}
          onPick={(value) => onKind(value as FoodKind)}
          topSlot={topSlot}
        />
      </div>

      <div
        className={`min-w-0 lg:min-h-0 lg:overflow-y-auto lg:pr-1 ${onPlate ? "max-lg:hidden" : ""}`}
      >
        <div className="sticky top-0 z-10 -mt-px bg-card/95 pb-2 backdrop-blur">
          <div className="nv-mh" style={{ "--tone": tone } as CSSProperties}>
            <img key={focusPhoto} src={focusPhoto} alt="" className="nv-mh-pic" />
            <div className="nv-mh-txt" aria-live="polite">
              <h2>{focus && focusInfo ? focus.label : category.label}</h2>
              {focus && focusInfo ? (
                <p>
                  <strong>{nf(focusInfo.kcal)} kcal</strong> em {focusInfo.amount}
                  <span>Proteínas {nf(focusInfo.protein, 1)} g</span>
                  <span>Carboidratos {nf(focusInfo.carbs, 1)} g</span>
                  <span>Gorduras {nf(focusInfo.fat, 1)} g</span>
                </p>
              ) : (
                <p>Toque nos alimentos para montar o prato</p>
              )}
            </div>
            <label className="nv-mh-find">
              <span className="sr-only">Buscar alimento</span>
              <Search size={16} aria-hidden="true" />
              <input
                autoComplete="off"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addTyped();
                  }
                }}
                placeholder="Buscar alimento ou bebida"
              />
            </label>
          </div>
        </div>

        {info && (
          <div className="mb-3">
            <NutritionInfoCard item={info} onClose={() => setInfo(null)} />
          </div>
        )}

        <div className="grid gap-4">
          {q.length >= 2 && typed.length > 0 && !isDrink && (
            <button
              type="button"
              onClick={addTyped}
              className="flex items-center justify-between gap-2 border border-primary/40 bg-primary/10 px-3 py-2 text-left text-xs font-semibold hover:bg-primary/15 active:scale-[.99]"
            >
              <span>
                Adicionar “{q}” ao prato
                <span className="ml-1 font-normal text-muted-foreground">
                  · reconhecido como {typed.map((f) => f.name.split(",")[0]).join(" + ")}
                </span>
              </span>
              <Check size={14} />
            </button>
          )}
          {isDrink && drinkSection}
          {q.length >= 2 ? (
            found.length ? (
              section(
                `Resultados para “${query.trim()}”`,
                `${found.length} alimento${found.length === 1 ? "" : "s"}`,
                found,
                "busca",
              )
            ) : drinkHits.length ? null : (
              <p className="border border-dashed border-border p-4 text-sm text-muted-foreground">
                Nenhum alimento ou bebida com esse nome. Descreva no campo “O que você comeu?”.
              </p>
            )
          ) : (
            <>
              {section("Refeições prontas", "combinações comuns", combos, "combo")}
              {section(
                kind === "fruta"
                  ? "Todas as frutas"
                  : `Alimentos típicos de ${category.label.toLowerCase()}`,
                "toque para adicionar ou remover",
                typical,
                "tipico",
              )}
            </>
          )}
          {!isDrink && drinkSection}
        </div>
        {(hasSelection || drink) && (
          <button type="button" onClick={() => setShowPlate(true)} className="nv-mb-bar">
            <span>
              {items.length > 0 &&
                `${items.length} ${items.length === 1 ? "alimento" : "alimentos"}`}
              {drink ? `${items.length > 0 ? " e " : ""}1 bebida` : " no prato"}
            </span>
            <strong>{nf(meal.kcal)} kcal</strong>
            <span>
              Ver prato <ChevronUp size={16} aria-hidden="true" />
            </span>
          </button>
        )}
      </div>

      <SidePanel
        label="Seu prato"
        title="Seu registro"
        tone={tone}
        pinned={overview}
        registerNote={registerNote}
        hiddenOnMobile={(hasSelection || !!drink) && !showPlate}
        summary={
          overview ? undefined : totals || foods.length > 0 ? (
            <NutritionSummary
              kcal={(totals ?? total).kcal}
              protein={(totals ?? total).protein}
              carbs={(totals ?? total).carbs}
              fat={(totals ?? total).fat}
              fiber={(totals ?? total).fiber}
              tone={tone}
              caption={totals ? "kcal no registro" : "kcal no prato"}
              note="Cálculo automático com porções usuais; valores aproximados."
            />
          ) : undefined
        }
        onClear={
          description.trim()
            ? () => {
                onDescription("");
                onPortion("");
                setInfo(null);
              }
            : undefined
        }
        consumedAt={consumedAt}
        onConsumedAt={onConsumedAt}
        error={error}
        saving={saving}
        onCancel={onCancel}
      >
        {overview ? <EditingHeader title={`Seu prato · ${category.label}`} tone={tone} /> : null}
        <SwapButton label="Adicionar outro alimento" onClick={() => setShowPlate(false)} />

        <LivePlate
          items={items}
          onDropText={(text) => {
            if (!isOn(text)) toggle(text);
          }}
          onRemove={(item) => onDescription(withoutItem(description, item))}
        />

        <FoodContents foods={contents} title="O que tem no seu prato" />

        {forecast.length > 0 && meal.kcal > 0 && (
          <section aria-label="Seu dia depois desta refeição" className="nv-fc">
            <h4>Seu dia depois desta refeição</h4>
            {forecast.map((f) => {
              const after = f.before + f.add;
              const scale = Math.max(f.target, after);
              const left = f.target - after;
              return (
                <div key={f.label}>
                  <p>
                    <span>{f.label}</span>
                    <strong>
                      {nf(after)} de {nf(f.target)} {f.unit}
                    </strong>
                  </p>
                  <div className="nv-fc-bar" style={{ "--c": f.color } as CSSProperties}>
                    <i style={{ width: `${(f.before / scale) * 100}%` }} />
                    <b style={{ width: `${(f.add / scale) * 100}%` }} />
                  </div>
                  <small>
                    {nf(f.before)} já registrados + {nf(f.add)} agora.{" "}
                    {left >= 0
                      ? `Restam ${nf(left)} ${f.unit}.`
                      : `${nf(-left)} ${f.unit} acima da meta.`}
                  </small>
                </div>
              );
            })}
          </section>
        )}

        {items.length > 0 && <PlateRows description={description} onDescription={onDescription} />}

        <details
          open={writing}
          onToggle={(e) => setWriting(e.currentTarget.open)}
          className="nv-mw"
        >
          <summary>
            <PencilLine size={16} aria-hidden="true" /> Escrever o que comi
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <label className="block text-xs font-semibold">
            <span className="block">O que você comeu?</span>
            <textarea
              rows={2}
              maxLength={1000}
              value={description}
              onChange={(e) => onDescription(e.target.value)}
              placeholder={category.example}
              className="field mt-1 block min-h-[54px] w-full resize-y text-sm"
            />
          </label>
          {/* Com alimentos reconhecidos, a quantidade já é editada em cada linha. */}
          {foods.length === 0 && (
            <label className="mt-2 block text-xs font-semibold">
              <span className="block">Quantidade ou porção (opcional)</span>
              <input
                autoComplete="off"
                type="text"
                className="field mt-1 block min-h-[36px] w-full text-sm"
                maxLength={100}
                value={portion}
                onChange={(e) => onPortion(e.target.value)}
                placeholder="Ex.: 1 unidade, 100 g, 1 prato"
              />
            </label>
          )}
        </details>

        <PlateBuilder description={description} onDescription={onDescription} tone={tone} />

        <HowItWorks>{foodHowTo}</HowItWorks>
      </SidePanel>
    </div>
  );
}
