import { useMemo, useState, type CSSProperties } from "react";
import { Candy, Droplet, Milk, Sprout, TriangleAlert, Wheat, type LucideIcon } from "lucide-react";
import {
  entryFoods,
  foodAlerts,
  mealMakeup,
  type MakeupFood,
  type PartId,
} from "@/lib/food-makeup";

const ICONS: Record<PartId, LucideIcon> = {
  sugar: Candy,
  salt: SaltIcon as unknown as LucideIcon,
  fat: Droplet,
  starch: Sprout,
  gluten: Wheat,
  lactose: Milk,
};
function SaltIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 8h8l2 13H6L8 8Z" />
      <path d="M8 8a4 4 0 0 1 8 0" />
      <path d="M10.5 5.5h.01M13.5 5.5h.01M12 4.5h.01" />
    </svg>
  );
}

const g = (v: number) =>
  `${v.toLocaleString("pt-BR", { maximumFractionDigits: v < 10 ? 1 : 0 })} g`;
const list = (names: string[]) => [...new Set(names)].join(", ");
type Entries = Parameters<typeof entryFoods>[0][];

/** Açúcar, sal, gordura, amido, glúten e lactose do que foi comido, e de qual alimento veio. */
export function FoodContents({
  foods,
  title = "O que tem nesta refeição",
}: {
  foods: MakeupFood[];
  title?: string;
}) {
  const [open, setOpen] = useState<PartId | null>(null);
  const alerts = foodAlerts.use();
  const { parts, allergens, glutenLevel } = useMemo(() => mealMakeup(foods), [foods]);
  if (!foods.length) return null;
  const cur = parts.find((p) => p.id === open);
  const recipes = foods
    .map((f) => mealMakeup([f]).parts.flatMap((p) => p.from)[0])
    .filter((x) => x && x.made.length > 1);
  const warn = [
    alerts.gluten &&
      glutenLevel &&
      (glutenLevel === "sim"
        ? `Tem glúten: ${list(
            parts
              .find((p) => p.id === "gluten")!
              .from.filter((x) => !x.maybe)
              .map((x) => x.name),
          )}. Você marcou doença celíaca no perfil.`
        : "Pode ter glúten. Confira o rótulo: você marcou doença celíaca no perfil."),
    alerts.lactose &&
      allergens.some((a) => a.id === "leite") &&
      `Leva leite, com cerca de ${g(parts.find((p) => p.id === "lactose")!.value)} de lactose. Você marcou intolerância no perfil.`,
  ].filter(Boolean);
  return (
    <section className="nv-fm" aria-label={title}>
      <h4>{title}</h4>
      {warn.map((w) => (
        <p key={w as string} className="nv-fm-warn" role="alert">
          <TriangleAlert size={16} aria-hidden="true" /> {w}
        </p>
      ))}
      <ul className="nv-fm-parts">
        {parts.map((p) => {
          const Icon = ICONS[p.id];
          const maybe = p.id === "gluten" && glutenLevel === "pode";
          const trace = p.id === "gluten" && glutenLevel === "sim" && p.value < 0.05;
          const pct = p.ref ? (p.value / p.ref) * 100 : 0;
          const none = p.value < 0.05 && !maybe && !trace;
          return (
            <li key={p.id}>
              <button
                type="button"
                aria-pressed={open === p.id}
                data-none={none || undefined}
                onClick={() => setOpen(open === p.id ? null : p.id)}
                style={{ "--c": p.color } as CSSProperties}
              >
                <span>
                  <Icon size={15} /> {p.label}
                </span>
                <b>{maybe ? "Pode ter" : trace ? "Tem" : none ? "Não leva" : g(p.value)}</b>
                <i data-over={pct > 100 || undefined}>
                  {!!p.ref && <em style={{ width: `${Math.min(100, pct)}%` }} />}
                </i>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="nv-fm-say" aria-live="polite">
        {cur ? (
          cur.from.length ? (
            <>
              <p>
                <b>{cur.label}</b>
                {cur.ref
                  ? `: ${Math.round((cur.value / cur.ref) * 100)}% do limite do dia (${cur.ref} g). Veio de:`
                  : " veio de:"}
              </p>
              <ul>
                {cur.from.map((x, i) => (
                  <li key={i}>
                    <span>{x.name}</span>
                    <b>{x.maybe ? "confira o rótulo" : x.value < 0.05 ? "um pouco" : g(x.value)}</b>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>
              {cur.id === "sugar"
                ? "Sem açúcar adicionado. O açúcar natural da fruta inteira não entra nesta conta."
                : `Nenhum alimento daqui tem ${cur.label.toLowerCase()}.`}
            </p>
          )
        ) : (
          <>
            {allergens.length > 0 && (
              <p>
                <b>Contém:</b> {allergens.map((a) => a.label.toLowerCase()).join(", ")}.
              </p>
            )}
            {recipes.slice(0, 3).map((x, i) => (
              <p key={i}>
                <b>{x.name}:</b> {x.made.join(", ")}.
              </p>
            ))}
            <p>Estimado pela receita comum. Toque em um item para ver de onde veio.</p>
          </>
        )}
      </div>
    </section>
  );
}

/** Resumo de uma linha: só o que chama atenção na refeição. */
export function ContentTags({ entries }: { entries: Entries }) {
  const alerts = foodAlerts.use();
  const { parts, allergens, glutenLevel } = useMemo(
    () => mealMakeup(entries.flatMap(entryFoods)),
    [entries],
  );
  const of = (id: PartId) => parts.find((p) => p.id === id)!.value;
  const tags = [
    glutenLevel === "sim" && { t: "Glúten", bad: alerts.gluten },
    allergens.some((a) => a.id === "leite") && { t: "Leite", bad: alerts.lactose },
    of("sugar") >= 1 && { t: `Açúcar ${g(of("sugar"))}`, bad: of("sugar") > 50 },
    of("salt") >= 0.3 && { t: `Sal ${g(of("salt"))}`, bad: of("salt") > 5 },
    of("starch") >= 5 && { t: `Amido ${g(of("starch"))}`, bad: false },
    of("fat") >= 5 && { t: `Gordura ${g(of("fat"))}`, bad: false },
  ].filter((x) => !!x);
  if (!tags.length) return null;
  return (
    <span className="nv-fm-tags">
      {tags.map((x) => (
        <span key={x.t} data-bad={x.bad || undefined}>
          {x.t}
        </span>
      ))}
    </span>
  );
}
