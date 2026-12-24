import { describe, expect, it } from "vitest";
import {
  advanceMeters,
  createStepCounter,
  smoothFix,
  type Smooth,
  formatPace,
  ingest,
  initialTracker,
  isStopped,
  trackerConfig,
  type Fix,
} from "./gps-tracker";

const M = 1 / 111320; // 1 metro em graus de latitude
const fix = (m: number, t: number, extra: Partial<Fix> = {}): Fix => ({
  latitude: -9.97 + m * M,
  longitude: -67.8,
  accuracy: 8,
  t,
  ...extra,
});
const run = (fixes: Fix[], type = "caminhada") => {
  const cfg = trackerConfig(type);
  let s = initialTracker();
  for (const f of fixes) s = ingest(s, f, cfg).state;
  return s;
};

describe("rastreamento GPS", () => {
  it("parado com oscilação do GPS não acumula distância", () => {
    const jitter = [0, 3, -2, 4, -3, 2, 5, -4, 1, 3].map((m, i) =>
      fix(m, i * 1000, { speed: 0.1 }),
    );
    const s = run(jitter);
    expect(s.distanceKm).toBe(0);
    expect(s.moving).toBe(false);
  });
  it("soma o deslocamento real de uma caminhada (~1,4 m/s)", () => {
    const walk = Array.from({ length: 61 }, (_, i) => fix(i * 1.4, i * 1000, { speed: 1.4 }));
    const s = run(walk);
    expect(s.distanceKm).toBeGreaterThan(0.075);
    expect(s.distanceKm).toBeLessThan(0.09);
    expect(s.moving).toBe(true);
  });
  it("sem velocidade do aparelho, usa o deslocamento calculado", () => {
    const walk = Array.from({ length: 31 }, (_, i) => fix(i * 1.5, i * 1000));
    expect(run(walk).distanceKm).toBeGreaterThan(0.04);
  });
  it("descarta leituras imprecisas e saltos", () => {
    const s = run([
      fix(0, 0),
      fix(500, 1000), // salto impossível
      fix(1.5, 2000, { accuracy: 90, speed: 1.5 }), // impreciso
      fix(3, 3000, { speed: 1.5 }),
    ]);
    expect(s.distanceKm).toBeLessThan(0.005);
  });
  it("detecta quando a pessoa parou e quando o corpo ainda se move", () => {
    const s = run([fix(0, 0), fix(6, 3000, { speed: 1.4 })]);
    expect(isStopped(s, 4000, 0)).toBe(false);
    expect(isStopped(s, 12000, 0)).toBe(true);
    expect(isStopped(s, 12000, 10000)).toBe(false);
  });
  it("o filtro reduz o zigue-zague sem perder a distância real", () => {
    const noise = [0, 4, -4, 3, -3, 4, -2, 3, -4, 2];
    const lon = 1 / (111320 * Math.cos((9.97 * Math.PI) / 180));
    const walk = Array.from({ length: 121 }, (_, i) => ({
      ...fix(i * 1.4, i * 1000, { speed: 1.4 }),
      longitude: -67.8 + noise[i % 10] * lon,
    }));
    let f: Smooth | null = null;
    const clean = walk.map((w) => {
      const r = smoothFix(f, w, "caminhada");
      f = r.smooth;
      return r.fix;
    });
    const real = 0.168;
    expect(Math.abs(run(clean).distanceKm - real)).toBeLessThan(
      Math.abs(run(walk).distanceKm - real),
    );
    expect(run(clean).distanceKm).toBeGreaterThan(real * 0.94);
    expect(run(clean).distanceKm).toBeLessThan(real * 1.1);
  });
  it("os metros da tela andam entre as leituras sem se afastar do confirmado", () => {
    let m = 100;
    for (let i = 0; i < 600; i++) m = advanceMeters(m, 100, 3, 1 / 60, true);
    expect(m).toBeGreaterThan(103);
    expect(m).toBeLessThanOrEqual(104);
    for (let i = 0; i < 300; i++) m = advanceMeters(m, 100, 0, 1 / 60, false);
    expect(m).toBeCloseTo(100, 1);
  });
  it("conta passos do acelerômetro e ignora um solavanco isolado", () => {
    const c = createStepCounter();
    for (let t = 0; t < 10_000; t += 20)
      c.push(9.81 + 3 * Math.sin((2 * Math.PI * t) / 500), 5000 + t);
    expect(c.steps).toBeGreaterThanOrEqual(19);
    expect(c.steps).toBeLessThanOrEqual(21);
    expect(c.cadence(15_000)).toBeGreaterThan(110);
    expect(c.cadence(20_000)).toBe(0);
    const one = createStepCounter();
    one.push(9.8, 1000);
    one.push(16, 1020);
    one.push(9.8, 1100);
    expect(one.steps).toBe(0);
  });
  it("formata o ritmo em min/km", () => {
    expect(formatPace(1, 360)).toBe("6:00");
    expect(formatPace(0, 100)).toBe("—");
  });
});

import { buildMetrics, estimateKcalFull, effortOf } from "./workout-metrics";
describe("métricas da atividade", () => {
  it("calcula ritmo, velocidade média e quilocalorias", () => {
    const route = Array.from({ length: 11 }, (_, i) => ({
      latitude: -9.97 + (i * 101) / 111320,
      longitude: -67.8,
      t: i * 71_400,
    }));
    const m = buildMetrics({
      type: "caminhada",
      route,
      distanceKm: 1,
      movingSeconds: 714,
      totalSeconds: 800,
      autoPauses: 1,
    });
    expect(m.avg_pace_s_km).toBe(714);
    expect(m.avg_speed_kmh).toBeCloseTo(5.0, 0);
    expect(m.kcal_est).toBeGreaterThan(30);
    expect(m.route.length).toBe(11);
    expect(m.splits_s.length).toBe(1);
  });
  it("com batimento alto a estimativa de gasto sobe", () => {
    const base = estimateKcalFull("corrida", 1800, { avgSpeedKmh: 9 });
    const hi = estimateKcalFull("corrida", 1800, { avgSpeedKmh: 9, avgBpm: 175 });
    expect(hi).toBeGreaterThan(base);
    expect(effortOf(175, 9, "corrida")).toBe("intensa");
  });
});
