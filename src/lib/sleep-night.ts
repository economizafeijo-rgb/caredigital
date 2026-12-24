const DAY = 1440;
/** Minuto do dia no horário do Acre, contado a partir das 18h: a noite não quebra à meia-noite. */
const sinceEvening = (iso: string) => {
  const m = Math.round((Date.parse(iso) - 5 * 3_600_000) / 60_000);
  return (((m - 18 * 60) % DAY) + DAY) % DAY;
};

/** Horário médio de costume; com menos de 3 noites ainda não há costume. */
export function usualClock(times: string[]): number | null {
  if (times.length < 3) return null;
  return times.reduce((t, x) => t + sinceEvening(x), 0) / times.length;
}

/** "25 min mais tarde que o costume"; até 10 min de diferença conta como igual. */
export function sameClock(iso: string, usual: number | null): string | null {
  if (usual === null) return null;
  const d = Math.round(sinceEvening(iso) - usual);
  if (Math.abs(d) <= 10) return "no horário de costume";
  const m = Math.abs(d);
  const text = m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
  return `${text} mais ${d > 0 ? "tarde" : "cedo"} que o costume`;
}

/** Os três pedaços da nota da noite, com os mesmos pesos de `sleepScore`. */
export function nightParts(
  log: { quality: number; awakenings: number },
  hours: number,
  backs: number,
  goal: number,
) {
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v)));
  return [
    {
      label: "Duração",
      got: clamp(Math.min(1, hours / goal) * 60 - Math.max(0, hours - goal - 1.5) * 6, 60),
      max: 60,
    },
    { label: "Qualidade", got: clamp(log.quality * 6, 30), max: 30 },
    { label: "Sono contínuo", got: clamp(10 - (log.awakenings + backs) * 3, 10), max: 10 },
  ];
}
