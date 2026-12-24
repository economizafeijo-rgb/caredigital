const tz = "America/Rio_Branco";

const mealSlots: [number, string][] = [
  [7, "Café da manhã"],
  [10, "Lanche da manhã"],
  [12.5, "Almoço"],
  [15.5, "Lanche da tarde"],
  [19, "Jantar"],
  [21, "Ceia"],
];
const acreDayStart = () =>
  Date.parse(
    new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date()) + "T00:00:00-05:00",
  );

/** Próxima refeição: cerca de 3 h após a última refeição registrada, alinhada aos horários usuais do dia. */
export function nextMealPlan(entries: { at: string; entryType?: string }[], now = Date.now()) {
  const day = acreDayStart();
  const meals = entries
    .filter((e) => e.entryType !== "beverage")
    .map((e) => Date.parse(e.at))
    .sort((a, b) => a - b);
  const last = meals.at(-1) ?? null;
  const slotAt = (h: number) => day + h * 3_600_000;
  const at = last
    ? last + 3 * 3_600_000
    : (mealSlots.map(([h]) => slotAt(h)).find((t) => t > now - 45 * 60_000) ?? null);
  if (at === null || at > slotAt(21.5)) return null;
  const hour = (at - day) / 3_600_000;
  const name = mealSlots.reduce((best, cur) =>
    Math.abs(cur[0] - hour) < Math.abs(best[0] - hour) ? cur : best,
  )[1];
  return { at, from: last, name };
}
