/** Ruído suave e repetível: relevo, nuvens e a superfície da lua saem daqui, sem imagens. */
const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Ruído de valor 2D, de 0 a 1. `wrap` faz a textura emendar na horizontal. */
export function noise(x: number, y: number, wrap = 0) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = smooth(x - xi);
  const v = smooth(y - yi);
  const c = (n: number) => (wrap ? ((n % wrap) + wrap) % wrap : n);
  const a = hash(c(xi), yi);
  const b = hash(c(xi + 1), yi);
  const d = hash(c(xi), yi + 1);
  const e = hash(c(xi + 1), yi + 1);
  return a + (b - a) * u + (d - a) * v + (a - b - d + e) * u * v;
}

/** Soma de oitavas: formas grandes com detalhe fino por cima. */
export function fbm(x: number, y: number, octaves = 5, wrap = 0) {
  let sum = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < octaves; i += 1) {
    sum += noise(x * f, y * f, wrap * f) * amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum;
}

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
/** Mistura duas cores #rrggbb. */
export const mix = (a: string, b: string, k: number) => {
  const p = rgb(a);
  const q = rgb(b);
  return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * k)).join(",")})`;
};
