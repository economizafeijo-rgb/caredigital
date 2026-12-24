import type { MeasureKey } from "./body-metrics";

/**
 * Manequim 3D das medidas do corpo, em metros, para uma pessoa de 1,75 m olhando para +z.
 * O corpo é uma superfície única calculada por cortes; cada medida alarga a sua região.
 */
export type Sex = "male" | "female";
export type Sizes = Record<MeasureKey, number>;
type V3 = [number, number, number];
/** Corte: altura, centro x, meia largura, meia profundidade, centro z. */
type Cut = [number, number, number, number, number];
type Side = 1 | -1;

const TRUNK: Record<Sex, Cut[]> = {
  male: [
    [0.8, 0, 0.1, 0.085, -0.004],
    [0.86, 0, 0.158, 0.112, -0.004],
    [0.92, 0, 0.172, 0.118, -0.006],
    [1.0, 0, 0.162, 0.11, 0],
    [1.06, 0, 0.154, 0.108, 0.004],
    [1.14, 0, 0.148, 0.103, 0.003],
    [1.23, 0, 0.16, 0.112, 0],
    [1.32, 0, 0.172, 0.114, -0.004],
    [1.38, 0, 0.166, 0.1, -0.012],
    [1.43, 0, 0.128, 0.074, -0.018],
    [1.465, 0, 0.078, 0.062, -0.018],
    [1.5, 0, 0.06, 0.06, -0.012],
    [1.56, 0, 0.055, 0.058, 0],
    [1.62, 0, 0.05, 0.055, 0.004],
  ],
  female: [
    [0.8, 0, 0.1, 0.085, -0.004],
    [0.86, 0, 0.166, 0.112, -0.006],
    [0.92, 0, 0.18, 0.117, -0.008],
    [1.0, 0, 0.163, 0.105, -0.002],
    [1.06, 0, 0.142, 0.097, 0.002],
    [1.14, 0, 0.123, 0.087, 0.002],
    [1.23, 0, 0.136, 0.094, 0],
    [1.31, 0, 0.147, 0.096, -0.006],
    [1.38, 0, 0.142, 0.084, -0.014],
    [1.43, 0, 0.108, 0.062, -0.018],
    [1.465, 0, 0.064, 0.052, -0.016],
    [1.5, 0, 0.049, 0.05, -0.01],
    [1.56, 0, 0.046, 0.05, 0],
    [1.62, 0, 0.044, 0.05, 0.004],
  ],
};
const ARM: Record<Sex, Cut[]> = {
  male: [
    [0.83, 0.292, 0.026, 0.021, 0.034],
    [0.88, 0.284, 0.027, 0.023, 0.026],
    [0.96, 0.27, 0.036, 0.034, 0.01],
    [1.05, 0.255, 0.045, 0.043, -0.006],
    [1.12, 0.244, 0.042, 0.041, -0.014],
    [1.18, 0.234, 0.046, 0.046, -0.014],
    [1.26, 0.22, 0.05, 0.052, -0.013],
    [1.325, 0.205, 0.053, 0.057, -0.012],
    [1.375, 0.188, 0.05, 0.054, -0.013],
    [1.405, 0.168, 0.034, 0.038, -0.015],
  ],
  female: [
    [0.83, 0.272, 0.021, 0.017, 0.034],
    [0.88, 0.263, 0.022, 0.019, 0.026],
    [0.96, 0.246, 0.03, 0.028, 0.01],
    [1.05, 0.227, 0.036, 0.035, -0.006],
    [1.12, 0.215, 0.034, 0.034, -0.014],
    [1.18, 0.206, 0.038, 0.039, -0.014],
    [1.26, 0.193, 0.041, 0.044, -0.013],
    [1.325, 0.178, 0.042, 0.047, -0.012],
    [1.375, 0.162, 0.04, 0.044, -0.013],
    [1.405, 0.144, 0.028, 0.031, -0.015],
  ],
};
const LEG: Record<Sex, Cut[]> = {
  male: [
    [0.05, 0.106, 0.036, 0.042, -0.026],
    [0.1, 0.105, 0.036, 0.042, -0.024],
    [0.2, 0.103, 0.044, 0.05, -0.022],
    [0.34, 0.101, 0.057, 0.06, -0.02],
    [0.42, 0.099, 0.052, 0.054, -0.008],
    [0.49, 0.097, 0.053, 0.056, 0.004],
    [0.56, 0.095, 0.063, 0.066, 0.004],
    [0.7, 0.09, 0.08, 0.087, 0.002],
    [0.8, 0.087, 0.084, 0.095, -0.002],
    [0.88, 0.084, 0.08, 0.09, -0.004],
  ],
  female: [
    [0.05, 0.1, 0.031, 0.037, -0.024],
    [0.1, 0.099, 0.031, 0.037, -0.022],
    [0.2, 0.098, 0.04, 0.046, -0.02],
    [0.34, 0.097, 0.052, 0.056, -0.018],
    [0.42, 0.096, 0.048, 0.05, -0.008],
    [0.49, 0.095, 0.05, 0.053, 0.002],
    [0.56, 0.094, 0.061, 0.064, 0.002],
    [0.7, 0.092, 0.081, 0.086, 0],
    [0.8, 0.09, 0.087, 0.095, -0.004],
    [0.88, 0.088, 0.083, 0.09, -0.006],
  ],
};
/** Volumes arredondados: centro e raios (x vale para os dois lados quando não é zero). */
const BUMPS: Record<Sex, { c: V3; r: V3; k: number }[]> = {
  male: [
    { c: [0, 1.652, 0.008], r: [0.074, 0.1, 0.094], k: 0.02 },
    { c: [0, 1.592, 0.03], r: [0.053, 0.056, 0.06], k: 0.03 },
    { c: [0.078, 1.325, 0.066], r: [0.078, 0.052, 0.036], k: 0.05 },
    { c: [0.07, 0.905, -0.066], r: [0.07, 0.074, 0.056], k: 0.05 },
  ],
  female: [
    { c: [0, 1.65, 0.006], r: [0.07, 0.098, 0.09], k: 0.02 },
    { c: [0, 1.592, 0.028], r: [0.047, 0.052, 0.056], k: 0.03 },
    { c: [0.066, 1.292, 0.062], r: [0.055, 0.053, 0.045], k: 0.045 },
    { c: [0.074, 0.905, -0.066], r: [0.074, 0.076, 0.058], k: 0.05 },
  ],
};

const ease = (t: number) => t * t * (3 - 2 * t);
const step = (a: number, b: number, v: number) => ease(Math.max(0, Math.min(1, (v - a) / (b - a))));
/** Valores do corte na altura `y`, com passagem suave entre os vizinhos (Catmull-Rom). */
function cutAt(cuts: Cut[], y: number, out: number[]) {
  const n = cuts.length;
  let i = 0;
  while (i < n - 2 && y > cuts[i + 1][0]) i++;
  const a = cuts[i];
  const b = cuts[i + 1];
  const p = cuts[Math.max(0, i - 1)];
  const q = cuts[Math.min(n - 1, i + 2)];
  const h = b[0] - a[0];
  const t = Math.max(0, Math.min(1, (y - a[0]) / h));
  const t2 = t * t;
  const t3 = t2 * t;
  for (let j = 1; j < 5; j++) {
    const ma = ((b[j] - p[j]) / (b[0] - p[0] || 1)) * h;
    const mb = ((q[j] - a[j]) / (q[0] - a[0] || 1)) * h;
    out[j] =
      (2 * t3 - 3 * t2 + 1) * a[j] +
      (t3 - 2 * t2 + t) * ma +
      (3 * t2 - 2 * t3) * b[j] +
      (t3 - t2) * mb;
  }
}
const c = [0, 0, 0, 0, 0];
function loft(cuts: Cut[], x: number, y: number, z: number) {
  cutAt(cuts, y, c);
  const dx = x - c[1];
  const dz = z - c[4];
  const m = Math.min(c[2], c[3]);
  const flat = (Math.sqrt((dx * dx) / (c[2] * c[2]) + (dz * dz) / (c[3] * c[3])) - 1) * m;
  const lo = cuts[0][0];
  const hi = cuts[cuts.length - 1][0];
  const over = y < lo ? lo - y : y > hi ? y - hi : 0;
  if (!over) return flat;
  // Fora das pontas, fecha em cúpula.
  return Math.hypot(Math.max(0, flat + m), over) - m;
}
const ball = (x: number, y: number, z: number, o: V3, r: V3) => {
  const k = Math.hypot((x - o[0]) / r[0], (y - o[1]) / r[1], (z - o[2]) / r[2]);
  return (k - 1) * Math.min(r[0], r[1], r[2]);
};
const rod = (x: number, y: number, z: number, a: V3, b: V3, ra: number, rb: number, flat = 1) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const p = [x - a[0], y - a[1], z - a[2]];
  const t = Math.max(
    0,
    Math.min(1, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)),
  );
  return (
    Math.hypot((p[0] - d[0] * t) * flat, p[1] - d[1] * t, p[2] - d[2] * t) - (ra + (rb - ra) * t)
  );
};
/** União suave: junta dois volumes sem emenda aparente. */
const join = (a: number, b: number, k: number) => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};

function trunk(sex: Sex, x: number, y: number, z: number) {
  const ax = Math.abs(x);
  let d = loft(TRUNK[sex], x, y, z);
  for (const b of BUMPS[sex]) d = join(d, ball(b.c[0] ? ax : x, y, z, b.c, b.r), b.k);
  return d;
}
/** Braço com a mão, do lado +x. */
function arm(sex: Sex, x: number, y: number, z: number) {
  let d = loft(ARM[sex], x, y, z);
  if (y < 0.92) {
    const s = sex === "male" ? 1 : 0.86;
    const o = ARM[sex][0][1];
    d = join(
      d,
      rod(x, y, z, [o + 0.004, 0.81, 0.038], [o + 0.012, 0.76, 0.044], 0.036 * s, 0.034 * s, 1.9),
      0.02,
    );
    for (let i = 0; i < 4; i++) {
      const f = (i - 1.5) * 0.0175 * s;
      const len = [0.062, 0.076, 0.072, 0.054][i];
      d = join(
        d,
        rod(
          x,
          y,
          z,
          [o + 0.012, 0.75, 0.044 - f],
          [o + 0.008, 0.75 - len, 0.052 - f],
          0.0098 * s,
          0.0074 * s,
        ),
        0.008,
      );
    }
    d = join(
      d,
      rod(x, y, z, [o + 0.002, 0.805, 0.062], [o - 0.006, 0.752, 0.092], 0.0135 * s, 0.009 * s),
      0.014,
    );
  }
  return d;
}
/** Perna com o pé, do lado +x. */
function leg(sex: Sex, x: number, y: number, z: number) {
  let d = loft(LEG[sex], x, y, z);
  if (y < 0.2) {
    const s = sex === "male" ? 1 : 0.9;
    const o = LEG[sex][0][1];
    d = join(
      d,
      rod(x, y, z, [o, 0.036, -0.045], [o + 0.006, 0.05, 0.02], 0.036 * s, 0.038 * s),
      0.03,
    );
    d = join(
      d,
      rod(x, y, z, [o + 0.006, 0.04, 0.02], [o + 0.016, 0.022, 0.135 * s], 0.04 * s, 0.024, 0.82),
      0.03,
    );
    d = Math.max(d, 0.002 - y);
  }
  return d;
}
function skin(sex: Sex, x: number, y: number, z: number) {
  const ax = Math.abs(x);
  let d = trunk(sex, x, y, z);
  if (y > 0.6) {
    const a = arm(sex, ax, y, z);
    d = join(d, a, 0.004 + 0.05 * step(1.27, 1.4, y));
  }
  if (y < 1.05) d = join(d, leg(sex, ax, y, z), 0.035);
  return d;
}

/** Onde cada medida é tirada: parte do corpo, altura e lado. */
export const PLACE: Record<
  MeasureKey,
  { part: "trunk" | "arm" | "leg" | "all"; y: number; side: Side; yaw: number }
> = {
  neck: { part: "trunk", y: 1.505, side: 1, yaw: 0.35 },
  shoulders: { part: "all", y: 1.375, side: 1, yaw: 0 },
  chest: { part: "trunk", y: 1.305, side: 1, yaw: 0.35 },
  waist: { part: "trunk", y: 1.14, side: 1, yaw: 0.35 },
  abdomen: { part: "trunk", y: 1.045, side: 1, yaw: 0.35 },
  hip: { part: "trunk", y: 0.905, side: 1, yaw: 0.7 },
  // Direita e esquerda são as da pessoa, que está de frente para quem olha.
  arm_r: { part: "arm", y: 1.255, side: -1, yaw: 0.6 },
  arm_l: { part: "arm", y: 1.255, side: 1, yaw: -0.6 },
  forearm: { part: "arm", y: 1.055, side: -1, yaw: 0.6 },
  thigh_r: { part: "leg", y: 0.69, side: -1, yaw: 0.45 },
  thigh_l: { part: "leg", y: 0.69, side: 1, yaw: -0.45 },
  calf: { part: "leg", y: 0.34, side: -1, yaw: 0.9 },
};
const KEYS = Object.keys(PLACE) as MeasureKey[];

const RING = 96;
/** Contorno da parte na altura da medida, esticado como uma fita (sem entrar nas dobras). */
function baseRing(sex: Sex, key: MeasureKey): V3[] {
  const p = PLACE[key];
  const at = [0, 0, 0, 0, 0];
  const cuts = p.part === "arm" ? ARM[sex] : p.part === "leg" ? LEG[sex] : TRUNK[sex];
  cutAt(cuts, p.y, at);
  const cx = p.part === "trunk" || p.part === "all" ? 0 : at[1];
  const cz = at[4];
  // O braço é inclinado: a fita acompanha.
  const tilt = p.part === "arm" ? 0.16 : 0;
  const inside = (x: number, y: number, z: number) =>
    p.part === "arm"
      ? arm(sex, x, y, z)
      : p.part === "leg"
        ? leg(sex, x, y, z)
        : p.part === "all"
          ? skin(sex, x, y, z)
          : trunk(sex, x, y, z);
  const flat: [number, number][] = [];
  for (let i = 0; i < RING; i++) {
    const a = (i / RING) * Math.PI * 2;
    const ux = Math.sin(a);
    const uz = Math.cos(a);
    let lo = 0;
    let hi = 0.34;
    if (p.part !== "all") hi = p.part === "trunk" ? 0.24 : 0.12;
    for (let n = 0; n < 16; n++) {
      const r = (lo + hi) / 2;
      const x = cx + ux * r * Math.cos(tilt);
      if (inside(x, p.y + ux * r * Math.sin(tilt), cz + uz * r) < 0) lo = r;
      else hi = r;
    }
    flat.push([ux * lo, uz * lo]);
  }
  const tight = hull(flat);
  return tight.map(([u, v]) => [
    p.side * (cx + u * Math.cos(tilt)),
    p.y + u * Math.sin(tilt),
    cz + v,
  ]);
}
/** Envoltória convexa reamostrada em passos iguais, começando na frente. */
function hull(pts: [number, number][]): [number, number][] {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o: number[], a: number[], b: number[]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: [number, number][]) => {
    const h: [number, number][] = [];
    for (const p of list) {
      while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
      h.push(p);
    }
    h.pop();
    return h;
  };
  const loop = [...half(s), ...half(s.reverse())].reverse();
  const front = loop.reduce(
    (b, p, i) => (p[1] - Math.abs(p[0]) > loop[b][1] - Math.abs(loop[b][0]) ? i : b),
    0,
  );
  const l = [...loop.slice(front), ...loop.slice(0, front)];
  const len = l.map((p, i) =>
    Math.hypot(l[(i + 1) % l.length][0] - p[0], l[(i + 1) % l.length][1] - p[1]),
  );
  const total = len.reduce((a, b) => a + b, 0);
  const out: [number, number][] = [];
  let i = 0;
  let gone = 0;
  for (let n = 0; n < RING; n++) {
    const want = (n / RING) * total;
    while (i < l.length - 1 && gone + len[i] < want) gone += len[i++];
    const t = len[i] ? (want - gone) / len[i] : 0;
    const b = l[(i + 1) % l.length];
    out.push([l[i][0] + (b[0] - l[i][0]) * t, l[i][1] + (b[1] - l[i][1]) * t]);
  }
  return out;
}
export const ringLength = (r: V3[]) =>
  r.reduce((sum, p, i) => {
    const q = r[(i + 1) % r.length];
    return sum + Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  }, 0);

export type BodyForm = {
  sex: Sex;
  /** Posição de repouso, três números por ponto. */
  rest: Float32Array;
  index: Uint32Array;
  /** Peso de cada parte no ponto: tronco, braço, perna. */
  parts: Float32Array;
  rings: Record<MeasureKey, V3[]>;
  /** Circunferência do manequim em repouso, em cm. */
  base: Sizes;
};

function partWeights(sex: Sex, x: number, y: number, z: number): V3 {
  const ax = Math.abs(x);
  const w = [
    trunk(sex, x, y, z),
    y > 0.6 ? arm(sex, ax, y, z) : 1,
    y < 1.05 ? leg(sex, ax, y, z) : 1,
  ].map((d) => Math.exp(-Math.max(-0.02, d) / 0.014));
  const sum = w[0] + w[1] + w[2];
  return [w[0] / sum, w[1] / sum, w[2] / sum];
}

/** Quanto cada região estica em relação ao repouso, já com as passagens entre medidas. */
export type Stretch = Record<MeasureKey, number>;
export const stretchOf = (form: BodyForm, sizes: Partial<Sizes>): Stretch =>
  Object.fromEntries(
    KEYS.map((k) => [k, Math.max(0.6, Math.min(2.1, (sizes[k] ?? form.base[k]) / form.base[k]))]),
  ) as Stretch;

const between = (stops: [number, number][], y: number) => {
  if (y <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++)
    if (y <= stops[i][0]) {
      const [a, va] = stops[i - 1];
      const [b, vb] = stops[i];
      return va + (vb - va) * ease((y - a) / (b - a));
    }
  return stops[stops.length - 1][1];
};
const soft = (s: number, by: number) => 1 + (s - 1) * by;

/** Prepara a função que leva um ponto do repouso para o corpo com as medidas pedidas. */
export function shaper(form: BodyForm, s: Stretch) {
  const { sex } = form;
  const trunkS: [number, number][] = [
    [0.905, s.hip],
    [1.045, s.abdomen],
    [1.14, s.waist],
    [1.305, s.chest],
    [1.39, s.shoulders * 0.7 + s.chest * 0.3],
    [1.505, s.neck],
    [1.6, soft(s.neck, 0.25)],
    [1.66, 1],
  ];
  const cut = [0, 0, 0, 0, 0];
  // A barriga cresce para os lados e empurra os braços para fora.
  let push = 0;
  for (let y = 0.88; y < 1.28; y += 0.04) {
    cutAt(TRUNK[sex], y, cut);
    const grown = cut[2] * Math.max(0, between(trunkS, y) - 1);
    push = Math.max(push, grown / ((1.42 - y) / 0.5));
  }
  const wide = (sex === "male" ? 0.186 : 0.158) * (s.shoulders - 1);
  const limb = (side: Side) => {
    const up = side < 0 ? s.arm_r : s.arm_l;
    const th = side < 0 ? s.thigh_r : s.thigh_l;
    return {
      arm: [
        [0.8, 1],
        [0.88, soft(s.forearm, 0.35)],
        [1.055, s.forearm],
        [1.14, (soft(up, 0.6) + soft(s.forearm, 0.6)) / 2],
        [1.255, up],
        [1.4, up * 0.5 + s.shoulders * 0.5],
      ] as [number, number][],
      leg: [
        [0.05, 1],
        [0.12, soft(s.calf, 0.35)],
        [0.34, s.calf],
        [0.49, (soft(s.calf, 0.5) + soft(th, 0.5)) / 2],
        [0.69, th],
        [0.88, th * 0.4 + s.hip * 0.6],
      ] as [number, number][],
      out: (sex === "male" ? 0.08 : 0.084) * Math.max(0, th - 1) * 0.9,
    };
  };
  const sides = { 1: limb(1), [-1]: limb(-1) } as Record<Side, ReturnType<typeof limb>>;
  return (x: number, y: number, z: number, w: ArrayLike<number>, at: number, out: number[]) => {
    const side: Side = x < 0 ? -1 : 1;
    const L = sides[side];
    let nx = 0;
    let nz = 0;
    if (w[at] > 0.002) {
      const k = between(trunkS, y);
      cutAt(TRUNK[sex], y, cut);
      // Abdômen e cintura crescem mais para a frente do que para as costas.
      const belly = step(0.9, 1.04, y) * (1 - step(1.18, 1.34, y));
      nx += w[at] * x * k;
      nz += w[at] * (cut[4] + (z - cut[4]) * k + belly * cut[3] * Math.max(-0.1, k - 1) * 0.45);
    }
    if (w[at + 1] > 0.002) {
      const k = between(L.arm, y);
      cutAt(ARM[sex], Math.max(0.83, y), cut);
      const swing = push > 0 ? push * Math.max(0, (1.42 - y) / 0.5) : 0;
      nx += w[at + 1] * side * (cut[1] + (Math.abs(x) - cut[1]) * k + wide + swing);
      nz += w[at + 1] * (cut[4] + (z - cut[4]) * k);
    }
    if (w[at + 2] > 0.002) {
      const k = between(L.leg, y);
      cutAt(LEG[sex], Math.max(0.05, y), cut);
      nx += w[at + 2] * side * (cut[1] + (Math.abs(x) - cut[1]) * k + L.out);
      nz += w[at + 2] * (cut[4] + (z - cut[4]) * k);
    }
    out[0] = nx;
    out[1] = y;
    out[2] = nz;
  };
}

/** A fita na medida pedida, já sobre o corpo com as medidas atuais. */
export function tapeRing(form: BodyForm, shape: ReturnType<typeof shaper>, key: MeasureKey): V3[] {
  const p = PLACE[key];
  const one = p.part === "arm" ? [0, 1, 0] : p.part === "leg" ? [0, 0, 1] : [1, 0, 0];
  const out = [0, 0, 0];
  return form.rings[key].map(([x, y, z]) => {
    shape(x, y, z, p.part === "all" ? partWeights(form.sex, x, y, z) : one, 0, out);
    return [out[0], out[1], out[2]];
  });
}

/** Silhueta de partida quando faltam medidas: parte do repouso e segue altura e peso. */
export function guessSizes(base: Sizes, weightKg: number | null, heightCm: number | null): Sizes {
  const bmi = weightKg && heightCm ? weightKg / (heightCm / 100) ** 2 : 24;
  const d = Math.max(-7, Math.min(20, bmi - 24));
  const per: Sizes = {
    neck: 0.55,
    shoulders: 1.5,
    chest: 1.9,
    waist: 2.5,
    abdomen: 2.6,
    hip: 1.8,
    arm_r: 0.8,
    arm_l: 0.8,
    forearm: 0.35,
    thigh_r: 1.2,
    thigh_l: 1.2,
    calf: 0.65,
  };
  return Object.fromEntries(KEYS.map((k) => [k, base[k] + per[k] * d])) as Sizes;
}

/** Medida mais próxima de um ponto tocado no corpo. */
export function nearestMeasure(x: number, y: number, parts: V3): MeasureKey {
  const side = x < 0 ? -1 : 1;
  const top = parts.indexOf(Math.max(...parts));
  if (top === 1 && y < 1.36) return y < 1.14 ? "forearm" : side < 0 ? "arm_r" : "arm_l";
  if (top === 2 && y < 0.8) return y < 0.49 ? "calf" : side < 0 ? "thigh_r" : "thigh_l";
  const list: MeasureKey[] = ["neck", "shoulders", "chest", "waist", "abdomen", "hip"];
  return list.reduce((a, b) => (Math.abs(PLACE[b].y - y) < Math.abs(PLACE[a].y - y) ? b : a));
}

type Tables = { edgeTable: ArrayLike<number>; triTable: ArrayLike<number> };
const forms = new Map<Sex, BodyForm>();
/** Calcula a superfície uma vez por sexo. Só metade é varrida: o corpo é simétrico. */
export function buildBody(sex: Sex, { edgeTable, triTable }: Tables, cell = 0.0095): BodyForm {
  const had = forms.get(sex);
  if (had) return had;
  const nx = Math.ceil(0.39 / cell) + 1;
  const ny = Math.ceil(1.8 / cell) + 1;
  const z0 = -0.17;
  const nz = Math.ceil(0.36 / cell) + 1;
  const y0 = -0.015;
  const field = new Float32Array(nx * ny * nz);
  const id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let j = 0; j < ny; j++)
    for (let k = 0; k < nz; k++)
      for (let i = 0; i < nx;) {
        const d = skin(sex, i * cell, y0 + j * cell, z0 + k * cell);
        field[id(i, j, k)] = d;
        // Longe da superfície, os vizinhos repetem o valor em vez de recalcular.
        let skip = Math.min(nx - i, Math.max(1, Math.floor((Math.abs(d) * 0.45) / cell)));
        while (--skip > 0) field[id(++i, j, k)] = d;
        i++;
      }
  const pos: number[] = [];
  const idx: number[] = [];
  const seen = new Map<number, number>();
  const corner = [
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
    [0, 0, 1],
    [1, 0, 1],
    [1, 1, 1],
    [0, 1, 1],
  ];
  const edges = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 0],
    [4, 5],
    [5, 6],
    [6, 7],
    [7, 4],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ];
  const total = nx * ny * nz;
  const cut = new Array<number>(12);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let bits = 0;
        for (let n = 0; n < 8; n++)
          if (field[id(i + corner[n][0], j + corner[n][1], k + corner[n][2])] < 0) bits |= 1 << n;
        const mask = edgeTable[bits];
        if (!mask) continue;
        for (let e = 0; e < 12; e++) {
          if (!(mask & (1 << e))) continue;
          const [a, b] = edges[e];
          const ia = id(i + corner[a][0], j + corner[a][1], k + corner[a][2]);
          const ib = id(i + corner[b][0], j + corner[b][1], k + corner[b][2]);
          const name = Math.min(ia, ib) * total + Math.max(ia, ib);
          let v = seen.get(name);
          if (v === undefined) {
            const t = field[ia] / (field[ia] - field[ib]);
            const at = (n: 0 | 1 | 2) => corner[a][n] + (corner[b][n] - corner[a][n]) * t;
            v = pos.length / 3;
            pos.push((i + at(0)) * cell, y0 + (j + at(1)) * cell, z0 + (k + at(2)) * cell);
            seen.set(name, v);
          }
          cut[e] = v;
        }
        for (let t = bits * 16; triTable[t] !== -1; t += 3)
          idx.push(cut[triTable[t]], cut[triTable[t + 2]], cut[triTable[t + 1]]);
      }
  // Espelha a outra metade; os pontos do meio são os mesmos.
  const n = pos.length / 3;
  const twin = new Int32Array(n);
  for (let v = 0; v < n; v++) {
    if (pos[v * 3] < 1e-6) twin[v] = v;
    else {
      twin[v] = pos.length / 3;
      pos.push(-pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
    }
  }
  const tris = idx.length;
  for (let t = 0; t < tris; t += 3) idx.push(twin[idx[t]], twin[idx[t + 2]], twin[idx[t + 1]]);
  const rest = new Float32Array(pos);
  const parts = new Float32Array(rest.length);
  for (let v = 0; v < rest.length; v += 3)
    parts.set(partWeights(sex, rest[v], rest[v + 1], rest[v + 2]), v);
  const rings = Object.fromEntries(KEYS.map((k) => [k, baseRing(sex, k)])) as BodyForm["rings"];
  const base = Object.fromEntries(KEYS.map((k) => [k, ringLength(rings[k]) * 100])) as Sizes;
  const form = { sex, rest, index: new Uint32Array(idx), parts, rings, base };
  forms.set(sex, form);
  return form;
}
