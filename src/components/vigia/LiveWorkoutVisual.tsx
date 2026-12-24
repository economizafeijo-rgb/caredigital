export type LivePoint = {
  latitude: number;
  longitude: number;
  accuracy?: number;
  speed?: number | null;
  t?: number;
};
const R = 6371;
export function haversineKm(a: LivePoint, b: LivePoint) {
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180,
    dLon = ((b.longitude - a.longitude) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.latitude * Math.PI) / 180) *
      Math.cos((b.latitude * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}
/** Velocidade atual em km/h: usa a do GPS quando existe; senão, a média dos últimos ~12 s. */
export function currentSpeedKmh(route: LivePoint[]): number {
  const last = route.at(-1);
  if (!last) return 0;
  if (typeof last.speed === "number" && last.speed >= 0) return last.speed * 3.6;
  const recent = route.filter((p) => p.t && last.t && last.t - p.t <= 12_000);
  if (recent.length < 2 || !recent[0].t || !last.t) return 0;
  const km = recent.slice(1).reduce((sum, p, i) => sum + haversineKm(recent[i], p), 0);
  const h = (last.t - recent[0].t) / 3_600_000;
  return h > 0 ? km / h : 0;
}
export const paceLabel = (kmh: number) => {
  if (kmh < 0.8) return "—";
  const min = 60 / kmh;
  return `${Math.floor(min)}:${String(Math.round((min % 1) * 60) % 60).padStart(2, "0")}`;
};
/** Tempo de cada quilômetro completo, em segundos. */
export function kmSplits(route: LivePoint[]): number[] {
  const splits: number[] = [];
  let km = 0,
    mark = route[0]?.t ?? 0;
  for (let i = 1; i < route.length; i++) {
    km += haversineKm(route[i - 1], route[i]);
    if (km >= splits.length + 1 && route[i].t) {
      splits.push(Math.round((route[i].t! - mark) / 1000));
      mark = route[i].t!;
    }
  }
  return splits;
}
/** Gasto estimado (kcal) por MET: caminhada 3,8; corrida 9,8; outros 6. */
export const estimateKcal = (type: string, minutes: number, weightKg = 70) =>
  Math.round(
    (type === "corrida" ? 9.8 : type === "caminhada" ? 3.8 : 6) * weightKg * (minutes / 60),
  );

export function routePath(route: LivePoint[], w: number, h: number, pad = 14) {
  if (route.length < 2)
    return {
      d: "",
      end: null as null | [number, number],
      start: null as null | [number, number],
      pts: [] as [number, number][],
    };
  const lat = route.map((p) => p.latitude),
    lon = route.map((p) => p.longitude);
  const minLat = Math.min(...lat),
    maxLat = Math.max(...lat),
    minLon = Math.min(...lon),
    maxLon = Math.max(...lon);
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const spanX = Math.max((maxLon - minLon) * k, 1e-6),
    spanY = Math.max(maxLat - minLat, 1e-6);
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
  const ox = (w - spanX * scale) / 2,
    oy = (h - spanY * scale) / 2;
  const pts = route.map(
    (p) =>
      [ox + (p.longitude - minLon) * k * scale, h - (oy + (p.latitude - minLat) * scale)] as [
        number,
        number,
      ],
  );
  return {
    d: pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" "),
    end: pts.at(-1)!,
    start: pts[0],
    pts,
  };
}

export type LiveStatus = "searching" | "moving" | "auto" | "manual";
