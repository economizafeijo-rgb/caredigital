import { acreDateKey, acreTimeLabel } from "./acre-time";

/** O mínimo que um registro precisa ter para entrar numa refeição. */
export type MealPart = {
  at: string;
  /** Tipo escolhido no registro (almoço, lanche, fruta…). */
  kind?: string | null;
  entryType?: "meal" | "beverage" | "food";
};

export type Meal<T extends MealPart = MealPart> = {
  id: string;
  title: string;
  /** Primeiro e último registro da refeição. */
  at: string;
  until: string;
  drinksOnly: boolean;
  entries: T[];
};

const MAIN: Record<string, string> = {
  cafe_manha: "Café da manhã",
  almoco: "Almoço",
  jantar: "Jantar",
  ceia: "Ceia",
  lanche: "Lanche",
};
const SIDE: Record<string, string> = {
  fruta: "Fruta",
  salada: "Salada",
  sopa: "Sopa",
  sobremesa: "Sobremesa",
};
const MIN = 60_000;
/** O que é registrado neste intervalo faz parte do mesmo prato. */
const TOGETHER = 90 * MIN;
/** Mesma refeição do dia, registrada com mais demora. */
const SAME_MEAL = 180 * MIN;
const WITH_DRINK = 45 * MIN;
/** Água se bebe o dia todo: só entra no prato a que foi tomada junto. */
const WITH_WATER = 20 * MIN;

/** Nome da refeição pelo horário do Acre. */
export function mealByHour(hour: number) {
  if (hour < 4) return "Ceia";
  if (hour < 9.5) return "Café da manhã";
  if (hour < 11.5) return "Lanche da manhã";
  if (hour < 14.5) return "Almoço";
  if (hour < 18) return "Lanche da tarde";
  return hour < 21 ? "Jantar" : "Ceia";
}
const hourOf = (at: string) => {
  const [h, m] = acreTimeLabel(at).split(":").map(Number);
  return h + m / 60;
};

/**
 * Junta os registros que formam a mesma refeição. Cada alimento é salvo separado no banco
 * (biblioteca, foto, texto, bebida); aqui o prato volta a ser um só, na ordem do dia.
 */
export function groupMeals<T extends MealPart>(entries: T[]): Meal<T>[] {
  type Draft = { kind?: string; title: string; day: string; entries: T[] };
  const drafts: Draft[] = [];
  const time = (e: MealPart) => Date.parse(e.at);
  const sorted = entries.slice().sort((a, b) => time(a) - time(b));
  const gap = (d: Draft, e: T) => Math.min(...d.entries.map((x) => Math.abs(time(x) - time(e))));
  const nearest = (e: T, ok: (d: Draft, far: number) => boolean) => {
    const day = acreDateKey(e.at);
    return drafts
      .map((d) => ({ d, far: gap(d, e) }))
      .filter(({ d, far }) => d.day === day && ok(d, far))
      .sort((a, b) => a.far - b.far)[0]?.d;
  };
  const add = (e: T, to: Draft | undefined, title: string, kind?: string) => {
    if (to) to.entries.push(e);
    else drafts.push({ kind, title, day: acreDateKey(e.at), entries: [e] });
  };
  const isMain = (e: T) => Boolean(e.kind && MAIN[e.kind]);
  const foods = sorted.filter((e) => e.entryType !== "beverage");

  // Primeiro o que a pessoa disse que era: almoço é almoço, em qualquer horário.
  for (const e of foods.filter(isMain))
    add(
      e,
      nearest(
        e,
        (d, far) => d.kind === e.kind && far <= (e.kind === "lanche" ? TOGETHER : SAME_MEAL),
      ),
      MAIN[e.kind!],
      e.kind!,
    );
  // Depois os alimentos soltos entram na refeição mais próxima.
  for (const e of foods.filter((x) => !isMain(x))) {
    const title = mealByHour(hourOf(e.at));
    add(
      e,
      nearest(e, (d, far) => far <= TOGETHER || (d.title === title && far <= SAME_MEAL)),
      title,
    );
  }
  const alone: T[] = [];
  for (const e of sorted.filter((x) => x.entryType === "beverage")) {
    const to = nearest(e, (d, far) => far <= (e.kind === "agua" ? WITH_WATER : WITH_DRINK));
    if (to) to.entries.push(e);
    else alone.push(e);
  }

  const done = drafts.map((d) => {
    const eaten = d.entries.filter((e) => e.entryType !== "beverage");
    const list = d.entries.sort((a, b) => time(a) - time(b));
    const only = eaten.every((e) => e.kind && e.kind === eaten[0].kind) ? eaten[0].kind! : "";
    return {
      id: `${d.day}-${d.title}-${eaten[0].at}`,
      title: SIDE[only] ?? d.title,
      at: list[0].at,
      until: list.at(-1)!.at,
      drinksOnly: false,
      entries: list,
    };
  });
  const days = new Map<string, T[]>();
  for (const e of alone) days.set(acreDateKey(e.at), [...(days.get(acreDateKey(e.at)) ?? []), e]);
  for (const [day, list] of days)
    done.push({
      id: `${day}-bebidas`,
      title: list.length > 1 ? "Bebidas" : "Bebida",
      at: list[0].at,
      until: list.at(-1)!.at,
      drinksOnly: true,
      entries: list,
    });
  return done.sort((a, b) => time(a) - time(b));
}

/** "12:30" ou "12:30 às 13:05" quando a refeição teve mais de um registro. */
export function mealTime(m: Pick<Meal, "at" | "until">) {
  const [a, b] = [acreTimeLabel(m.at), acreTimeLabel(m.until)];
  return a === b ? a : `${a} às ${b}`;
}
/** "25/12". */
export const mealDate = (at: string) => acreDateKey(at).split("-").slice(1).reverse().join("/");
