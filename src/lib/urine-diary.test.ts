import { describe, expect, it } from "vitest";
import type { UrinationLog } from "./urination";
import {
  DAY,
  H1,
  dayStart,
  daysUntil,
  gapText,
  hourWindow,
  isNight,
  nextTrip,
  spread,
  toTrips,
  usualCurve,
} from "./urine-diary";

const at = (h: number, day = "2026-12-26") => dayStart(day) + h * H1;
const log = (t: number, ml: number | null = 200): UrinationLog => ({
  id: String(t),
  at: new Date(t).toISOString(),
  volume: "moderado",
  ml,
  notes: "",
});

describe("diário da micção", () => {
  it("ordena as idas e calcula o intervalo, inclusive entre dias", () => {
    const t = toTrips([log(at(13.5)), log(at(11.75)), log(at(23, "2026-12-25"), 0)]);
    expect(t.map((x) => x.gap && gapText(x.gap))).toEqual([null, "12h45", "1h45"]);
    expect(t[0]).toMatchObject({ day: "2026-12-25", night: true, ml: null });
    expect(gapText(25 * 60_000)).toBe("25 min");
  });
  it("marca a noite das 22h às 6h", () => {
    expect([21.9, 22, 5.9, 6].map((h) => isNight(at(h)))).toEqual([false, true, true, false]);
  });
  it("lista os dias do período", () => {
    expect(daysUntil("2027-01-01", 3)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
  });
  it("mostra pelo menos 8 horas, sem sair do dia", () => {
    expect(hourWindow([], null)).toEqual([6, 22]);
    for (const h of [0.2, 12, 23.8]) {
      const [a, b] = hourWindow([h], null);
      expect(b - a).toBe(8);
      expect(a >= 0 && b <= 24 && a <= h && b >= h).toBe(true);
    }
    expect(hourWindow([6.8, 21], null)).toEqual([5, 22]);
  });
  it("afasta marcas próximas sem sair do gráfico", () => {
    const x = spread([98, 99, 100], 20, 10, 100);
    expect(x).toEqual([60, 80, 100]);
    expect(spread([5], 20, 10, 100)).toEqual([10]);
    const cheio = spread(Array(20).fill(50), 20, 0, 100);
    expect(Math.min(...cheio)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...cheio)).toBeLessThanOrEqual(100);
  });
  it("acumula o costume hora a hora, sem contar hoje", () => {
    const day = (d: number, h: number, ml: number | null) => ({
      ...log(at(h), ml),
      id: `${d}-${h}`,
      at: new Date(new Date(at(h)).getTime() - d * 86_400_000).toISOString(),
    });
    const trips = toTrips([
      day(0, 7, 900),
      ...[1, 2, 3].flatMap((d) => [day(d, 7.5, 200), day(d, 12, d === 3 ? null : 400)]),
    ]);
    const today = trips[trips.length - 1].day;
    const c = usualCurve(trips, today, "idas")!;
    expect([c[7], c[8], c[12], c[24]]).toEqual([0, 1, 2, 2]);
    // Só 2 dias com todos os volumes: ainda não dá para comparar.
    expect(usualCurve(trips, today, "ml")).toBeNull();
  });
  it("estima a próxima ida só com histórico suficiente", () => {
    const few = toTrips([8, 10, 12].map((h) => log(at(h))));
    expect(nextTrip(few, at(13))).toBeNull();
    const t = toTrips([6, 8, 10, 12, 14, 16].map((h) => log(at(h))));
    expect(nextTrip(t, at(17))).toMatchObject({ at: at(18), progress: 0.5, late: false });
    expect(nextTrip(t, at(19))).toMatchObject({ progress: 1, late: true });
    expect(nextTrip(t, at(16) + DAY)).toBeNull();
  });
});
