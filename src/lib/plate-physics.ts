/** Física do prato: porções redondas que se empurram, param na borda e voltam a se juntar no meio. */
export type Piece = {
  id: string;
  /** Raio de repouso e raio mostrado agora (cresce ao ser servido). */
  r: number;
  shown: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
};

/** Raio útil do fundo do prato. */
export const WELL = 108;
const MIN = 20;
const GAP = 4;

/**
 * Área da porção proporcional ao que ela soma. O prato enche conforme a meta anda, sem nunca
 * passar do que cabe (círculos lado a lado aproveitam cerca de 60% da área).
 */
export function radii(parts: number[]): number[] {
  const sum = parts.reduce((t, p) => t + Math.max(0, p), 0) || 1;
  const area = WELL ** 2 * (0.3 + 0.28 * Math.min(1, sum)) * (parts.length < 3 ? 0.8 : 1);
  let r = parts.map((p) => Math.min(60, Math.sqrt((Math.max(0, p) / sum) * area)));
  r = r.map((x) => Math.max(MIN, x));
  const used = r.reduce((t, x) => t + (x + GAP) ** 2, 0);
  const max = WELL ** 2 * 0.6;
  const k = used > max ? Math.sqrt(max / used) : 1;
  return r.map((x) => x * k);
}

/** Mantém as porções que já estavam no prato onde estavam e serve as novas em espiral. */
export function place(sizes: { id: string; part: number }[], old: Piece[]): Piece[] {
  const had = new Map(old.map((p) => [p.id, p]));
  const r = radii(sizes.map((s) => s.part));
  return sizes.map((s, i) => {
    const p = had.get(s.id);
    if (p) return { ...p, r: r[i] };
    const a = i * 2.4 - 1.9;
    const d = sizes.length === 1 ? 0 : 18 + i * 9;
    return {
      id: s.id,
      r: r[i],
      shown: r[i] * 0.4,
      x: Math.cos(a) * d,
      y: Math.sin(a) * d,
      vx: 0,
      vy: 0,
    };
  });
}

/** Avança a cena. Devolve se ainda há movimento. */
export function step(
  list: Piece[],
  dt: number,
  by: { held?: { id: string; x: number; y: number } | null; spin?: number } = {},
): boolean {
  let energy = 0;
  const turn = (by.spin ?? 0) * dt;
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  for (const p of list) {
    p.shown += (p.r - p.shown) * (1 - Math.exp(-9 * dt));
    if (turn) [p.x, p.y] = [p.x * c - p.y * s, p.x * s + p.y * c];
    if (by.held?.id === p.id) {
      // A porção segue o dedo por uma mola: tem peso, não gruda.
      const k = 1 - Math.exp(-22 * dt);
      const [nx, ny] = [p.x + (by.held.x - p.x) * k, p.y + (by.held.y - p.y) * k];
      p.vx = (nx - p.x) / Math.max(dt, 0.001);
      p.vy = (ny - p.y) / Math.max(dt, 0.001);
      [p.x, p.y] = [nx, ny];
    } else {
      p.vx = (p.vx - p.x * 5 * dt) * Math.exp(-3.4 * dt);
      p.vy = (p.vy - p.y * 5 * dt) * Math.exp(-3.4 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }
  for (let n = 0; n < 6; n++) {
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const [a, b] = [list[i], list[j]];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const need = a.shown + b.shown + GAP;
        let d = Math.hypot(dx, dy);
        if (d >= need) continue;
        if (d < 0.01) [dx, dy, d] = [0.7, 0.7, 1];
        const [ux, uy] = [dx / d, dy / d];
        const over = need - d;
        const wa = by.held?.id === a.id ? 0 : by.held?.id === b.id ? 1 : 0.5;
        a.x -= ux * over * wa;
        a.y -= uy * over * wa;
        b.x += ux * over * (1 - wa);
        b.y += uy * over * (1 - wa);
        const hit = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
        if (n === 0 && hit < 0) {
          a.vx += ux * hit * wa;
          a.vy += uy * hit * wa;
          b.vx -= ux * hit * (1 - wa);
          b.vy -= uy * hit * (1 - wa);
        }
      }
    for (const p of list) {
      const d = Math.hypot(p.x, p.y);
      const max = Math.max(0, WELL - p.shown);
      if (d <= max) continue;
      const [ux, uy] = [p.x / d, p.y / d];
      p.x = ux * max;
      p.y = uy * max;
      const out = p.vx * ux + p.vy * uy;
      if (out > 0) {
        p.vx -= ux * out * 1.4;
        p.vy -= uy * out * 1.4;
      }
    }
  }
  for (const p of list) energy += Math.hypot(p.vx, p.vy) + Math.abs(p.r - p.shown) * 4;
  return energy > 1.4 * Math.max(1, list.length);
}

/** Posição final sem animação, para quem prefere menos movimento. */
export function settle(list: Piece[]) {
  for (const p of list) p.shown = p.r;
  for (let i = 0; i < 240; i++) step(list, 0.016);
}
