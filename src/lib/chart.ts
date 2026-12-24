/** Curva suave que nunca passa do valor real entre dois pontos (interpolação monotônica). */
export function smoothPath(pts: { x: number; y: number }[]) {
  if (!pts.length) return "";
  if (pts.length === 1) return `M${pts[0].x},${pts[0].y}`;
  const n = pts.length;
  const d = pts.slice(1).map((p, i) => (p.y - pts[i].y) / (p.x - pts[i].x));
  const m = pts.map((_, i) => {
    if (i === 0) return d[0];
    if (i === n - 1) return d[n - 2];
    return d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  });
  let out = `M${pts[0].x.toFixed(2)},${pts[0].y.toFixed(2)}`;
  for (let i = 1; i < n; i += 1) {
    const h = (pts[i].x - pts[i - 1].x) / 3;
    out += `C${(pts[i - 1].x + h).toFixed(2)},${(pts[i - 1].y + m[i - 1] * h).toFixed(2)} ${(pts[i].x - h).toFixed(2)},${(pts[i].y - m[i] * h).toFixed(2)} ${pts[i].x.toFixed(2)},${pts[i].y.toFixed(2)}`;
  }
  return out;
}

/** Separa a série onde falta registro: um dia vazio interrompe a linha, não vira zero. */
export function runs<T>(items: (T | null)[]) {
  const out: T[][] = [];
  let open = false;
  for (const it of items) {
    if (it === null) open = false;
    else {
      if (!open) out.push([]);
      out[out.length - 1].push(it);
      open = true;
    }
  }
  return out;
}

/** Coluna com topo arredondado e base reta. */
export function columnPath(x: number, y: number, w: number, h: number, r = 4) {
  const k = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + k}Q${x},${y} ${x + k},${y}H${x + w - k}Q${x + w},${y} ${x + w},${y + k}V${y + h}Z`;
}

/** Marcas redondas do eixo, de zero até cobrir o maior valor. */
export function axisTicks(max: number, count = 4) {
  const raw = max / count;
  const p = 10 ** Math.floor(Math.log10(raw || 1));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw) ?? raw;
  return Array.from({ length: Math.ceil(max / step - 1e-9) + 1 }, (_, i) => i * step);
}
