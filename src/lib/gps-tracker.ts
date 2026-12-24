// Motor de rastreamento GPS: filtra ruído, soma só o deslocamento real e detecta quando a pessoa parou.
export type Fix = {
  latitude: number;
  longitude: number;
  accuracy?: number;
  speed?: number | null;
  t: number;
};
export type TrackerCfg = {
  /** Descarta leituras com precisão pior que isto (m). */
  maxAccuracy: number;
  /** Velocidade máxima plausível (m/s); acima disso é salto de GPS. */
  maxSpeed: number;
  /** Velocidade mínima (m/s) para considerar que a pessoa está andando. */
  moveSpeed: number;
  /** Deslocamento mínimo (m) para contar. */
  minStep: number;
};
export type TrackerState = {
  anchor: Fix | null;
  distanceKm: number;
  lastMoveAt: number;
  moving: boolean;
  jumps: number;
};

export const trackerConfig = (type: string): TrackerCfg =>
  type === "ciclismo"
    ? { maxAccuracy: 40, maxSpeed: 22, moveSpeed: 1.5, minStep: 4 }
    : type === "corrida"
      ? { maxAccuracy: 35, maxSpeed: 9, moveSpeed: 1.2, minStep: 3 }
      : { maxAccuracy: 35, maxSpeed: 4.5, moveSpeed: 0.7, minStep: 2.5 };

export const initialTracker = (): TrackerState => ({
  anchor: null,
  distanceKm: 0,
  lastMoveAt: 0,
  moving: false,
  jumps: 0,
});

export function metersBetween(a: Fix, b: Fix) {
  const r = 6371000;
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180;
  const dLon = ((b.longitude - a.longitude) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.latitude * Math.PI) / 180) *
      Math.cos((b.latitude * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return r * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

/** Processa uma leitura. `accepted` indica um ponto de percurso novo (a pessoa se deslocou). */
export function ingest(
  state: TrackerState,
  fix: Fix,
  cfg: TrackerCfg,
): { state: TrackerState; accepted: boolean } {
  const acc = fix.accuracy ?? 0;
  if (acc > cfg.maxAccuracy) return { state, accepted: false };
  if (!state.anchor) {
    return {
      state: { ...state, anchor: fix, lastMoveAt: fix.t, moving: false },
      accepted: true,
    };
  }
  const dt = (fix.t - state.anchor.t) / 1000;
  if (dt <= 0) return { state, accepted: false };
  const d = metersBetween(state.anchor, fix);
  const implied = d / dt;
  if (implied > cfg.maxSpeed) {
    // Salto de GPS: ignora; se persistir, a pessoa realmente mudou de lugar (ex.: sinal voltou).
    const jumps = state.jumps + 1;
    if (jumps >= 6) return { state: { ...state, anchor: fix, jumps: 0 }, accepted: false };
    return { state: { ...state, jumps }, accepted: false };
  }
  const floor = Math.max(cfg.minStep, acc * 0.5);
  const gps = typeof fix.speed === "number" && fix.speed >= 0 ? fix.speed : null;
  const moved =
    gps !== null
      ? d >= floor && gps >= cfg.moveSpeed
      : d >= floor * 1.5 && implied >= cfg.moveSpeed;
  if (!moved) return { state: { ...state, moving: false, jumps: 0 }, accepted: false };
  return {
    state: {
      anchor: fix,
      distanceKm: state.distanceKm + d / 1000,
      lastMoveAt: fix.t,
      moving: true,
      jumps: 0,
    },
    accepted: true,
  };
}

/** Filtro de posição (Kalman simples): leituras precisas pesam mais e o zigue-zague do GPS diminui. */
export type Smooth = {
  latitude: number;
  longitude: number;
  variance: number;
  t: number;
  out: number;
};
const DRIFT: Record<string, number> = { caminhada: 3, corrida: 5, ciclismo: 10 };

export function smoothFix(
  prev: Smooth | null,
  fix: Fix,
  type: string,
): { smooth: Smooth; fix: Fix } {
  const acc = Math.max(3, fix.accuracy ?? 10);
  const fresh = {
    latitude: fix.latitude,
    longitude: fix.longitude,
    variance: acc * acc,
    t: fix.t,
    out: 0,
  };
  const dt = prev ? (fix.t - prev.t) / 1000 : 0;
  if (!prev || dt <= 0 || dt > 12) return { smooth: fresh, fix };
  const d = metersBetween({ ...prev }, fix);
  if (d > acc * 3 && d / dt > trackerConfig(type).maxSpeed * 1.5) {
    // Salto: o filtro não acompanha. Se insistir, aceita o novo lugar.
    if (prev.out >= 5) return { smooth: fresh, fix };
    return { smooth: { ...prev, out: prev.out + 1 }, fix };
  }
  const variance = prev.variance + dt * (DRIFT[type] ?? 4) ** 2;
  const k = variance / (variance + acc * acc);
  const latitude = prev.latitude + k * (fix.latitude - prev.latitude);
  const longitude = prev.longitude + k * (fix.longitude - prev.longitude);
  return {
    smooth: { latitude, longitude, variance: (1 - k) * variance, t: fix.t, out: 0 },
    fix: { ...fix, latitude, longitude },
  };
}

/**
 * Metros mostrados na tela entre uma leitura do GPS e outra. Avança na velocidade atual, no máximo
 * 4 m à frente do que já foi confirmado, e volta ao valor confirmado quando a pessoa para.
 */
export function advanceMeters(
  shown: number,
  confirmed: number,
  speed: number,
  dt: number,
  live: boolean,
) {
  if (confirmed - shown > 60) return confirmed;
  if (!live) return shown + (confirmed - shown) * Math.min(1, dt * 3);
  const step = shown + speed * dt;
  if (confirmed > step) return step + (confirmed - step) * Math.min(1, dt * 1.6);
  return Math.max(shown, Math.min(step, confirmed + Math.min(4, speed * 2)));
}

/** Conta passos pelo acelerômetro: um pico por passo, em ritmo humano e com pelo menos 4 seguidos. */
export function createStepCounter() {
  let mean = 9.81;
  let high = false;
  let last = 0;
  let run = 0;
  let steps = 0;
  const times: number[] = [];
  return {
    push(magnitude: number, t: number) {
      mean += (magnitude - mean) * 0.05;
      const a = magnitude - mean;
      if (!high && a > 1.1) {
        high = true;
        const gap = t - last;
        if (gap < 260) return steps;
        run = gap < 1500 ? run + 1 : 1;
        last = t;
        if (run === 4) steps += 4;
        else if (run > 4) steps += 1;
        times.push(t);
        if (times.length > 9) times.shift();
      } else if (high && a < 0.3) high = false;
      return steps;
    },
    /** Passos por minuto nos últimos passos; 0 quando parou. */
    cadence(now: number) {
      if (run < 4 || now - last > 2500 || times.length < 4) return 0;
      const span = times[times.length - 1] - times[0];
      return span > 0 ? Math.round(((times.length - 1) * 60_000) / span) : 0;
    },
    get steps() {
      return steps;
    },
  };
}

/** Parado: sem deslocamento do GPS e sem movimento do corpo há tempo suficiente. */
export const isStopped = (
  state: TrackerState,
  now: number,
  lastMotionAt: number,
  idleMs = 7000,
  motionMs = 5000,
) =>
  !!state.anchor &&
  state.lastMoveAt > 0 &&
  now - state.lastMoveAt > idleMs &&
  now - lastMotionAt > motionMs;

export const formatPace = (km: number, seconds: number) => {
  if (km < 0.02 || seconds <= 0) return "—";
  const s = seconds / km;
  if (s > 3600) return "—";
  return `${Math.floor(s / 60)}:${String(Math.round(s % 60) % 60).padStart(2, "0")}`;
};
