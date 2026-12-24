import { useEffect, useRef } from "react";
import { foodPhoto } from "@/lib/food-photo";
import { FoodThumb } from "./FoodArt";
import { night } from "./scenes/night";

/** Cenas vivas do painel: cada uma tem física própria, reage ao toque e segue o dado do usuário. */
export type SceneKind = "liquid" | "pills" | "food" | "sky" | "pulse" | "scale" | "bmi" | "rings";

export type SceneItem = {
  label: string;
  value: number;
  color: string;
  /** Registro real: vira uma peça só, com a foto do que foi consumido e tamanho pelo valor. */
  id?: string;
  /** Valor escrito embaixo do nome. */
  note?: string;
  /** Texto dentro da peça (ml, horário). */
  text?: string;
};
export type SceneProps = {
  kind: SceneKind;
  /** Quanto da meta foi cumprido: 0 a 1 (pode passar de 1). `null` = ainda sem registro. */
  value: number | null;
  color: string;
  /** Itens da cena: doses programadas e tomadas, macronutrientes ou metas. */
  items?: SceneItem[];
  /** Toque num registro da cena. */
  onPick?: (id: string) => void;
  /** Registro em destaque. */
  active?: string | null;
  /** Só registros reais: dia vazio fica vazio, sem peças de exemplo. */
  strict?: boolean;
  /** Altura ocupada pelo título sobre a cena; a mesa de alimentos começa abaixo dele. */
  head?: number;
  /** Desenha a linha da meta no líquido (padrão: sim). */
  goalLine?: boolean;
  /** Tela cheia: peças maiores e centralizadas. */
  big?: boolean;
  className?: string;
  label: string;
  /** Apresentação curta: uma gota cai (ou os itens saltam) ao abrir, sem linha de meta. */
  intro?: boolean;
};

export type Pt = { x: number; y: number };
export type Live = {
  kind: SceneKind;
  value: number;
  empty: boolean;
  color: string;
  items: Item[];
  goal: boolean;
  active: string | null;
  strict: boolean;
  head: number;
  /** Tela cheia: peças maiores e centralizadas. */
  big?: boolean;
};
type Item = SceneItem;
export type Scene = {
  frame: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number) => void;
  down?: (p: Pt) => void;
  move?: (p: Pt, dragging: boolean) => void;
  up?: () => void;
  /** Registro sob o ponto. */
  hit?: (p: Pt) => string | null;
  /** Há algo para arrastar sob o ponto (a mão do cursor e a rolagem do celular seguem isto). */
  grab?: (p: Pt) => boolean;
  /** Devolve as peças arrastadas ao lugar. */
  tidy?: () => void;
};

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Cor #rrggbb com transparência. */
const tint = (hex: string, a: number) =>
  hex +
  Math.round(clamp(a, 0, 1) * 255)
    .toString(16)
    .padStart(2, "0");
const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** Aproxima suavemente, igual em qualquer taxa de quadros. */
const ease = (from: number, to: number, speed: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-speed * dt));

/* ── Fotos dos alimentos usadas nas cenas ── */
const pics = new Map<string, HTMLImageElement>();
const onPic = new Set<() => void>();
function pic(name: string) {
  const src =
    name.includes("/") || name.startsWith("data:") ? name : `/images/alimentos/${name}.webp`;
  let im = pics.get(src);
  if (!im) {
    im = new Image();
    im.onload = () => onPic.forEach((f) => f());
    im.src = src;
    pics.set(src, im);
  }
  return im;
}
const RIM = "#d5dce6";
/** Ilustração do alimento sem foto, já convertida em imagem. */
const drawn = new Map<string, string>();
/** Peça de um registro: foto real, ilustração ou gota de vidro com o volume escrito. */
function recordDisc(ctx: CanvasRenderingContext2D, it: SceneItem, r: number, on: boolean) {
  const art = foodPhoto(it.label) ?? drawn.get(it.label);
  if (art && !it.text) {
    ctx.save();
    if (art.startsWith("data:")) {
      // Sem foto: a ilustração vai num prato claro, no mesmo tom das fotos.
      foodDisc(ctx, "", r, RIM, true, "#e9edf2");
      ctx.drawImage(pic(art), -r * 0.6, -r * 0.6, r * 1.2, r * 1.2);
    } else foodDisc(ctx, art, r, RIM, true);
    ctx.restore();
  } else {
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
    g.addColorStop(0, "rgba(255,255,255,.95)");
    g.addColorStop(0.45, tint(it.color, 0.95));
    g.addColorStop(1, tint(it.color, 0.75));
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.75)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (it.text) {
      ctx.font = `800 ${Math.round(clamp(r * 0.56, 10, 17))}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = "#08121f";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(it.text, 0, 1, r * 1.8);
      ctx.textAlign = "start";
    }
  }
  if (on) {
    ctx.beginPath();
    ctx.arc(0, 0, r + 3, 0, TAU);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}
/** Sombra de contato no chão. */
function shade(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, a = 0.35) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(1, rx), Math.max(1, rx * 0.16), 0, 0, TAU);
  ctx.fillStyle = `rgba(0,0,0,${a})`;
  ctx.fill();
}
/** Alimentos que representam cada macronutriente (fotos de /images/alimentos). */
const FOODS = {
  proteina: ["frango", "ovocozido", "peixe", "feijao", "carne", "iogurte"],
  carbs: ["arroz", "banana", "pao", "batata", "milho", "laranja"],
  gordura: ["abacate", "queijo", "amendoim", "manteiga", "ovo"],
};
const MIXED = ["ovocozido", "pao", "abacate", "frango", "banana", "salada", "arroz"];
const foodsOf = (label: string) =>
  /prote/i.test(label)
    ? FOODS.proteina
    : /carb/i.test(label)
      ? FOODS.carbs
      : /gord/i.test(label)
        ? FOODS.gordura
        : MIXED;
/** Foto do alimento numa ficha redonda, com borda da cor do macronutriente. */
function foodDisc(
  ctx: CanvasRenderingContext2D,
  name: string,
  r: number,
  rim: string,
  on: boolean,
  plain?: string,
) {
  const im = plain ? null : pic(name);
  ctx.globalAlpha = on ? 1 : 0.4;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = rim;
  ctx.fill();
  const k = r - Math.max(1.5, r * 0.05);
  if (!im) {
    ctx.beginPath();
    ctx.arc(0, 0, k, 0, TAU);
    ctx.fillStyle = plain ?? "";
    ctx.fill();
    return;
  }
  if (!im.complete || !im.naturalWidth) return;
  ctx.beginPath();
  ctx.arc(0, 0, k, 0, TAU);
  ctx.clip();
  ctx.drawImage(im, -k, -k, k * 2, k * 2);
}

type Mover = Pt & { vx: number; vy: number; r: number };
/** Peças que se encostam se empurram; a que está na mão não cede. */
function shove(list: Mover[], held: Mover | null, gap = 4) {
  for (let i = 0; i < list.length; i += 1)
    for (let j = i + 1; j < list.length; j += 1) {
      const a = list[i];
      const b = list[j];
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 0.01;
      const lap = a.r + b.r + gap - d;
      if (lap <= 0) continue;
      const nx = (b.x - a.x) / d;
      const ny = (b.y - a.y) / d;
      const ka = a === held ? 0 : b === held ? 1 : 0.5;
      a.x -= nx * lap * ka;
      a.y -= ny * lap * ka;
      b.x += nx * lap * (1 - ka);
      b.y += ny * lap * (1 - ka);
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel >= 0) continue;
      a.vx += rel * nx * ka * 0.9;
      a.vy += rel * ny * ka * 0.9;
      b.vx -= rel * nx * (1 - ka) * 0.9;
      b.vy -= rel * ny * (1 - ka) * 0.9;
    }
}

/* ── Líquido: superfície feita de molas; o toque solta uma gota e o movimento faz onda ── */
function liquid(live: () => Live): Scene {
  let h: number[] = [];
  let v: number[] = [];
  let level = 0;
  let size = { w: 1, h: 1 };
  const drops: { x: number; y: number; vy: number; vx: number; r: number; main: boolean }[] = [];
  const bubbles = Array.from({ length: 16 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: rand(1.2, 4),
    s: rand(14, 38),
  }));
  let last: Pt | null = null;
  // Cada bebida (ou ida ao banheiro) registrada fica suspensa no líquido.
  // Dá para pegar, erguer para fora e soltar: ela cai, espirra e boia onde ficou.
  type Float = Mover & { it: SceneItem; /** Onde a pessoa soltou. */ at: number | null };
  let floats: Float[] = [];
  let held: Float | null = null;
  let hand: Pt = { x: 0, y: 0 };
  const under = (p: Pt) =>
    [...floats].reverse().find((f) => Math.hypot(f.x - p.x, f.y - p.y) < f.r + 4) ?? null;
  let key = "";
  const push = (x: number, force: number) => {
    const i = Math.round((x / size.w) * (h.length - 1));
    for (let k = -3; k <= 3; k += 1)
      if (v[i + k] !== undefined) v[i + k] += force * (1 - Math.abs(k) / 4);
  };
  return {
    hit: (p) => under(p)?.it.id ?? null,
    grab: (p) => Boolean(held || under(p)),
    tidy: () => {
      for (const f of floats) f.at = null;
    },
    down: (p) => {
      hand = p;
      held = under(p);
      if (held) return;
      drops.push({ x: p.x, y: Math.min(p.y, 24), vy: 60, vx: 0, r: 7, main: true });
      for (const f of floats) {
        const d = Math.max(20, Math.hypot(f.x - p.x, f.y - p.y));
        const k = Math.max(0, 1 - d / 170) * 260;
        f.vx += ((f.x - p.x) / d) * k;
        f.vy += ((f.y - p.y) / d) * k;
      }
    },
    move: (p) => {
      hand = p;
      if (last && !held) {
        const speed = p.y - last.y + (p.x - last.x) * 0.4;
        const surface = size.h * (1 - level);
        if (Math.abs(p.y - surface) < 70) push(p.x, clamp(speed, -22, 22) * 9);
      }
      last = p;
    },
    up: () => {
      last = null;
      if (held) held.at = clamp(held.x + held.vx * 0.12, held.r, size.w - held.r) / size.w;
      held = null;
    },
    frame: (ctx, w, H, t, dt) => {
      size = { w, h: H };
      const n = Math.max(24, Math.ceil(w / 7));
      if (h.length !== n) {
        h = Array(n).fill(0);
        v = Array(n).fill(0);
      }
      const { value, color, goal: showGoal } = live();
      // Tela cheia no celular: a meta fica abaixo do título e das setas.
      const small = live().big && w < 1024;
      const full = small ? 0.72 : 0.82;
      level = ease(level, 0.1 + clamp(value, 0, 1.08) * (full - 0.1), 2.4, dt);
      for (let i = 0; i < n; i += 1) {
        const l = h[i - 1] ?? h[i];
        const r = h[i + 1] ?? h[i];
        v[i] += ((l + r - 2 * h[i]) * 420 - h[i] * 14) * dt;
        v[i] *= Math.exp(-1.5 * dt);
      }
      for (let i = 0; i < n; i += 1) h[i] = clamp(h[i] + v[i] * dt, -46, 46);
      const base = H * (1 - level);
      const yAt = (x: number, phase = 0, amp = 3) => {
        const f = (x / w) * (n - 1);
        const i = Math.floor(f);
        const a = h[i] ?? 0;
        const b = h[i + 1] ?? a;
        return base + a + (b - a) * (f - i) + Math.sin(x / 46 + t * 1.5 + phase) * amp;
      };
      const wave = (phase: number, amp: number, fill: string | CanvasGradient) => {
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let x = 0; x <= w + 6; x += 6) ctx.lineTo(x, yAt(x, phase, amp));
        ctx.lineTo(w, H);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      };
      wave(2.2, 6, tint(color, 0.3));
      const g = ctx.createLinearGradient(0, base, 0, H);
      g.addColorStop(0, tint(color, 0.85));
      g.addColorStop(1, tint(color, 0.35));
      wave(0, 3, g);
      ctx.beginPath();
      for (let x = 0; x <= w + 6; x += 6) ctx.lineTo(x, yAt(x));
      ctx.strokeStyle = "rgba(255,255,255,.55)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      for (const b of bubbles) {
        b.y -= (b.s * dt) / H;
        const x = b.x * w + Math.sin(t * 2 + b.r * 9) * 5;
        const y = b.y * H;
        if (y < yAt(x) + b.r) {
          b.y = 1.05;
          b.x = Math.random();
        } else {
          ctx.beginPath();
          ctx.arc(x, y, b.r, 0, TAU);
          ctx.fillStyle = "rgba(255,255,255,.28)";
          ctx.fill();
        }
      }
      // Linha da meta.
      const goal = H * (1 - full);
      if (showGoal) {
        const { big } = live();
        ctx.beginPath();
        // Começa depois do título, para não riscar o número.
        ctx.moveTo(small ? 0 : big ? Math.max(w * 0.3, 280) : w * 0.62, goal);
        ctx.lineTo(w, goal);
        ctx.setLineDash([5, 6]);
        ctx.strokeStyle = big ? tint(color, 0.95) : "rgba(255,255,255,.4)";
        ctx.lineWidth = big ? 1.5 : 1;
        ctx.stroke();
        ctx.setLineDash([]);
        if (big) {
          ctx.font = "700 13px Inter, system-ui, sans-serif";
          const said = value >= 1 ? "Meta atingida" : "Meta do dia";
          const wide = ctx.measureText(said).width + 20;
          ctx.beginPath();
          ctx.roundRect(w - wide - 16, goal - 13, wide, 26, 13);
          ctx.fillStyle = "rgba(8,14,22,.88)";
          ctx.fill();
          ctx.fillStyle = "#fff";
          ctx.textBaseline = "middle";
          ctx.fillText(said, w - wide - 6, goal + 1);
          ctx.textBaseline = "alphabetic";
        }
      }
      const real = live().items.filter((i) => i.id);
      const now = `${Math.round(w)}|${real.map((i) => i.id).join()}`;
      const cols = Math.min(real.length, Math.max(3, Math.floor(w / 58)));
      const rows = Math.ceil(real.length / Math.max(1, cols));
      if (now !== key) {
        key = now;
        floats = real.map((it, i) => ({
          x: ((i % cols) + 0.5) * (w / cols),
          y: -30 - i * 34,
          vx: 0,
          vy: 0,
          r: 20,
          it,
          at: null,
        }));
        held = null;
      }
      const most = Math.max(1, ...real.map((i) => i.value));
      floats.forEach((f, i) => {
        f.it = real[i];
        const slotW = w / cols;
        const R = clamp(Math.min(slotW * 0.46, (H * 0.62) / rows / 2), 13, live().big ? 58 : 40);
        f.r = R * (0.68 + 0.32 * Math.sqrt(f.it.value / most));
        const row = Math.floor(i / cols);
        const inRow = Math.min(cols, real.length - row * cols);
        const hx = ((i % cols) + 0.5) * (w / inRow) + Math.sin(t * 0.7 + i * 1.7) * 3;
        const first = clamp(
          Math.max(base + R + 10, Math.min(128 + R, H * 0.55)),
          R,
          H - 8 - R - (rows - 1) * R * 2.1,
        );
        const hy = first + row * R * 2.1 + Math.sin(t * 1.3 + i) * 4;
        const above = f.y < base;
        if (f === held) {
          f.vx = (hand.x - f.x) * 18;
          f.vy = (hand.y - f.y) * 18;
        } else if (above) {
          // No ar só a gravidade manda.
          f.vy += 1500 * dt;
          f.vx *= Math.exp(-0.6 * dt);
        } else {
          f.vx += ((f.at === null ? hx : f.at * w) - f.x) * (f.at === null ? 26 : 9) * dt;
          f.vy += (hy - f.y) * 26 * dt;
          f.vx *= Math.exp(-4.2 * dt);
          f.vy *= Math.exp(-4.2 * dt);
        }
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (f.x < f.r || f.x > w - f.r) {
          f.x = clamp(f.x, f.r, w - f.r);
          f.vx *= -0.45;
        }
        f.y = Math.min(f.y, H - f.r);
        const depth = f.y >= base;
        if (above === depth) {
          const x = clamp(f.x, 0, w);
          const hard = clamp(Math.abs(f.vy), 120, 900);
          push(x, (depth ? 1 : -1) * hard * 0.42);
          if (hard > 260 && drops.length < 60)
            for (let k = 0; k < 9; k += 1)
              drops.push({
                x: x + rand(-f.r, f.r) * 0.7,
                y: base - 6,
                vy: -rand(0.25, 0.62) * hard,
                vx: rand(-130, 130),
                r: rand(1.5, 4),
                main: false,
              });
          if (depth && f !== held) f.vy *= 0.45;
        }
      });
      shove(floats, held);
      for (const f of held ? [...floats.filter((x) => x !== held), held] : floats) {
        const lift = f === held ? 1.1 : 1;
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(clamp(f.vx / 1400, -0.35, 0.35));
        ctx.scale(lift, lift);
        if (f === held) {
          ctx.shadowColor = "rgba(0,0,0,.45)";
          ctx.shadowBlur = 26;
          ctx.shadowOffsetY = 14;
        }
        recordDisc(ctx, f.it, f.r, f === held || live().active === f.it.id);
        ctx.restore();
      }
      for (let i = drops.length - 1; i >= 0; i -= 1) {
        const d = drops[i];
        d.vy += 900 * dt;
        d.y += d.vy * dt;
        d.x += d.vx * dt;
        if (d.y >= yAt(clamp(d.x, 0, w)) && d.vy > 0) {
          push(d.x, d.main ? 260 : 26);
          if (d.main)
            for (let k = 0; k < 7; k += 1)
              drops.push({
                x: d.x,
                y: d.y - 4,
                vy: rand(-290, -120),
                vx: rand(-90, 90),
                r: rand(1.5, 3.4),
                main: false,
              });
          drops.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, TAU);
        ctx.fillStyle = tint(color, 0.95);
        ctx.fill();
      }
    },
  };
}

/* ── Corpos com peso: comprimidos (doses) ou alimentos (gramas de cada macronutriente) ── */
function bodies(live: () => Live, shape: "pill" | "ball"): Scene {
  type Body = Pt & {
    vx: number;
    vy: number;
    a: number;
    va: number;
    r: number;
    c: string;
    on: boolean;
    art: string;
  };
  let list: Body[] = [];
  let key = "";
  let held: Body | null = null;
  let hand: Pt = { x: 0, y: 0 };
  const build = (w: number, h: number) => {
    const { items, color, empty } = live();
    // Dia sem registro: nada na tela que possa parecer consumo.
    if (live().strict) {
      list = [];
      return;
    }
    const next: { c: string; on: boolean; art: string }[] = [];
    for (const it of items)
      for (let i = 0; i < Math.min(14, Math.round(it.value)); i += 1)
        next.push({
          c: it.color,
          on: it.label !== "pendente",
          art: foodsOf(it.label)[i % foodsOf(it.label).length],
        });
    if (!next.length)
      for (let i = 0; i < 7; i += 1)
        next.push({ c: color, on: false, art: foodsOf(items[0]?.label ?? "")[i % 5] });
    const r =
      shape === "pill"
        ? clamp(Math.min(w, h) * 0.085, 12, 26) * (next.length < 11 ? 1.55 : 1)
        : clamp(Math.min(w, h) * 0.13, 17, 46) *
          (next.length > 20 ? 0.78 : next.length < 8 ? 1.35 : 1);
    list = next.map((n, i) => ({
      ...n,
      x: rand(r * 2, w - r * 2),
      y: -r * 2 - i * r * 1.6,
      vx: rand(-40, 40),
      vy: 0,
      a: rand(0, TAU),
      va: rand(-3, 3),
      r: shape === "pill" ? r : r * rand(0.88, 1.1),
    }));
  };
  return {
    grab: (p) => Boolean(held || list.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < b.r * 1.7)),
    down: (p) => {
      hand = p;
      held = list.find((b) => Math.hypot(b.x - p.x, b.y - p.y) < b.r * 1.7) ?? null;
      if (!held)
        for (const b of list) {
          const dx = b.x - p.x;
          const dy = b.y - p.y;
          const d = Math.max(24, Math.hypot(dx, dy));
          const f = Math.max(0, 1 - d / 260) * 620;
          b.vx += (dx / d) * f;
          b.vy += (dy / d) * f - f * 0.7;
          b.va += rand(-7, 7);
        }
    },
    move: (p) => {
      hand = p;
    },
    up: () => {
      held = null;
    },
    frame: (ctx, w, h, _t, dt) => {
      const { items, empty, color } = live();
      const k = `${Math.round(w)}|${empty}|${color}|${items.map((i) => (i.id ?? i.label) + Math.round(i.value)).join()}`;
      if (k !== key) {
        key = k;
        build(w, h);
      }
      const steps = 3;
      const s = dt / steps;
      for (let q = 0; q < steps; q += 1) {
        for (const b of list) {
          if (b === held) {
            b.vx = (hand.x - b.x) * 16;
            b.vy = (hand.y - b.y) * 16;
          } else b.vy += 1150 * s;
          b.x += b.vx * s;
          b.y += b.vy * s;
          b.a += b.va * s;
          if (b.x < b.r) {
            b.x = b.r;
            b.vx = Math.abs(b.vx) * 0.45;
          } else if (b.x > w - b.r) {
            b.x = w - b.r;
            b.vx = -Math.abs(b.vx) * 0.45;
          }
          if (b.y > h - b.r - 6) {
            b.y = h - b.r - 6;
            b.vy = Math.abs(b.vy) < 40 ? 0 : -Math.abs(b.vy) * 0.38;
            b.vx *= Math.exp(-5 * s);
            b.va = ease(b.va, b.vx / b.r, 12, s);
          }
        }
        for (let i = 0; i < list.length; i += 1)
          for (let j = i + 1; j < list.length; j += 1) {
            const a = list[i];
            const b = list[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const min = (a.r + b.r) * (shape === "pill" ? 1.12 : 1);
            const d = Math.hypot(dx, dy) || 0.01;
            if (d >= min) continue;
            const nx = dx / d;
            const ny = dy / d;
            const fix = (min - d) / 2;
            a.x -= nx * fix;
            a.y -= ny * fix;
            b.x += nx * fix;
            b.y += ny * fix;
            const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
            if (rel < 0) {
              const imp = rel * 0.62;
              a.vx += imp * nx;
              a.vy += imp * ny;
              b.vx -= imp * nx;
              b.vy -= imp * ny;
              a.va = ease(a.va, 0, 4, s);
              b.va = ease(b.va, 0, 4, s);
            }
          }
      }
      for (const b of list) {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.a);
        if (shape === "pill") {
          const L = b.r * 1.32;
          const R = b.r * 0.62;
          const body = () => {
            ctx.beginPath();
            ctx.roundRect(-L, -R, L * 2, R * 2, R);
          };
          if (b.on) {
            // Cápsula com volume: luz em cima, sombra embaixo, emenda e brilho.
            const half = ctx.createLinearGradient(0, -R, 0, R);
            half.addColorStop(0, "#ffffff");
            half.addColorStop(0.55, "#e9edf3");
            half.addColorStop(1, "#a9b2c0");
            body();
            ctx.fillStyle = half;
            ctx.fill();
            ctx.save();
            body();
            ctx.clip();
            ctx.fillStyle = b.c;
            ctx.fillRect(-L, -R, L * 1.06, R * 2);
            const vol = ctx.createLinearGradient(0, -R, 0, R);
            vol.addColorStop(0, "rgba(255,255,255,.45)");
            vol.addColorStop(0.42, "rgba(255,255,255,0)");
            vol.addColorStop(1, "rgba(20,8,24,.45)");
            ctx.fillStyle = vol;
            ctx.fillRect(-L, -R, L * 2, R * 2);
            ctx.fillStyle = "rgba(20,8,24,.28)";
            ctx.fillRect(L * 0.04, -R, 1.5, R * 2);
            ctx.restore();
            ctx.beginPath();
            ctx.roundRect(-L * 0.78, -R * 0.66, L * 1.5, R * 0.26, R * 0.13);
            ctx.fillStyle = "rgba(255,255,255,.6)";
            ctx.fill();
          } else {
            body();
            ctx.fillStyle = tint(b.c, 0.14);
            ctx.fill();
            ctx.strokeStyle = tint(b.c, 0.7);
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        } else foodDisc(ctx, b.art, b.r, b.c, b.on);
        ctx.restore();
      }
    },
  };
}

/** Nome cortado com reticências na largura dada. */
function clip(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let n = text.length;
  while (n > 1 && ctx.measureText(`${text.slice(0, n)}…`).width > max) n -= 1;
  return `${text.slice(0, n).trimEnd()}…`;
}

/* ── Mesa: um alimento consumido por lugar, com foto, nome e valor; o toque abre o registro ── */
function table(live: () => Live): Scene {
  type Plate = Mover & { it: SceneItem; /** Lugar escolhido pela pessoa. */ at: Pt | null };
  let list: Plate[] = [];
  let area = { x0: 0, y0: 0, x1: 1, y1: 1 };
  let key = "";
  let over: Pt | null = null;
  let held: Plate | null = null;
  const at = (p: Pt) => list.find((b) => Math.hypot(b.x - p.x, b.y - p.y) < b.r + 8) ?? null;
  return {
    hit: (p) => at(p)?.it.id ?? null,
    grab: (p) => Boolean(held || at(p)),
    tidy: () => {
      for (const b of list) b.at = null;
    },
    down: (p) => {
      over = p;
      held = at(p);
    },
    move: (p) => {
      over = p;
    },
    up: () => {
      if (held)
        // Continua um pouco no embalo do arremesso antes de parar.
        held.at = {
          x: clamp(held.x + held.vx * 0.16, area.x0, area.x1),
          y: clamp(held.y + held.vy * 0.16, area.y0, area.y1),
        };
      held = null;
      over = null;
    },
    frame: (ctx, W, h, _t, dt) => {
      const real = live().items.filter((i) => i.id);
      if (!real.length) {
        list = [];
        key = "";
        return;
      }
      // Cena baixa: o título fica à esquerda e os alimentos ao lado dele.
      const { head, big } = live();
      const beside = head > 0 && h - head < 90 && W > 300;
      const HEAD = beside ? 8 : head;
      const left = beside ? 150 : 0;
      const w = W - left;
      const room = Math.max(60, h - HEAD - 8);
      // Mais colunas só quando as linhas não cabem com nome e tamanho confortável.
      let cols = Math.min(real.length, Math.max(2, Math.floor(w / (big ? 210 : 104))));
      const most = Math.floor(w / 46);
      while (cols < most && room / Math.ceil(real.length / cols) < 74) cols += 1;
      const rows = Math.ceil(real.length / cols);
      const cw = (w - 16) / cols;
      const named = room / rows >= 72 && cw >= 62;
      const ch = Math.min(big ? 230 : named ? 118 : 78, room / rows);
      const R = clamp(
        Math.min(cw * 0.4, (ch - (named ? (big ? 48 : 36) : 6)) / 2),
        12,
        big ? 86 : 34,
      );
      const now = `${Math.round(W)}|${real.map((i) => i.id).join()}`;
      const top = big ? HEAD + (room - rows * ch) / 2 : h - 8 - rows * ch;
      const home = (i: number): Pt => {
        const row = Math.floor(i / cols);
        const inRow = Math.min(cols, real.length - row * cols);
        return {
          x: left + w / 2 + ((i % cols) - (inRow - 1) / 2) * cw,
          y: top + row * ch + (named ? R + 2 : ch / 2),
        };
      };
      if (now !== key) {
        key = now;
        list = real.map((it, i) => ({
          ...home(i),
          y: home(i).y - 26,
          vx: 0,
          vy: 0,
          r: R,
          it,
          at: null,
        }));
        held = null;
      }
      const under = named ? (big ? 44 : 32) : 4;
      area = { x0: left + R, y0: HEAD + R, x1: W - R, y1: h - R - under };
      const peak = Math.max(...real.map((i) => i.value), 0.001);
      list.forEach((b, i) => {
        b.it = real[i];
        // O tamanho varia pouco: só sugere quem pesou mais na medida.
        const size = R * (0.82 + 0.18 * Math.sqrt(b.it.value / peak));
        const hot = over && !held && Math.hypot(b.x - over.x, b.y - over.y) < b.r + 8;
        b.r = ease(b.r, size * (hot ? 1.07 : 1), 16, dt);
        const to = b === held && over ? over : (b.at ?? home(i));
        // Mola firme na mão; solta, desliza e assenta com um leve balanço.
        const [pull, drag] = b === held ? [420, 24] : [90, 11];
        b.vx = (b.vx + (to.x - b.x) * pull * dt) * Math.exp(-drag * dt);
        b.vy = (b.vy + (to.y - b.y) * pull * dt) * Math.exp(-drag * dt);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      });
      if (held || list.some((b) => b.at)) shove(list, held, big ? 10 : 4);
      const order = held ? [...list.filter((b) => b !== held), held] : list;
      order.forEach((b) => {
        const up = b === held ? 1 : 0;
        shade(
          ctx,
          b.x + up * 6,
          b.y + b.r * (0.98 + up * 0.22),
          b.r * (0.8 + up * 0.1),
          0.3 - up * 0.1,
        );
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(clamp(b.vx / 1800, -0.25, 0.25));
        ctx.scale(1 + up * 0.08, 1 + up * 0.08);
        recordDisc(ctx, b.it, b.r, up === 1 || live().active === b.it.id);
        ctx.restore();
        if (!named) return;
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.font = `600 ${big ? 14 : 11.5}px Inter, system-ui, sans-serif`;
        ctx.fillStyle = getComputedStyle(ctx.canvas).color;
        ctx.fillText(clip(ctx, b.it.label, cw - 8), b.x, b.y + R + (big ? 20 : 16));
        if (b.it.note) {
          ctx.font = `500 ${big ? 13 : 11}px Inter, system-ui, sans-serif`;
          ctx.fillText(b.it.note, b.x, b.y + R + (big ? 38 : 30));
        }
        ctx.textAlign = "start";
      });
    },
  };
}
/** Alimentos: com registros reais, a mesa; sem eles, as peças de exemplo da apresentação. */
function food(live: () => Live): Scene {
  const real = table(live);
  const demo = bodies(live, "ball");
  const now = () => (live().strict || live().items.some((i) => i.id) ? real : demo);
  return {
    hit: (p) => now().hit?.(p) ?? null,
    grab: (p) => now().grab?.(p) ?? false,
    tidy: () => now().tidy?.(),
    down: (p) => now().down?.(p),
    move: (p, d) => now().move?.(p, d),
    up: () => now().up?.(),
    frame: (...a) => now().frame(...a),
  };
}

/* ── Batimento: coração e traçado; tocar provoca um batimento ── */
function pulse(live: () => Live): Scene {
  let clock = 0;
  let beat = 0;
  const trace: number[] = [];
  let carry = 0;
  // Onda P, complexo QRS e onda T, em fração do ciclo.
  const ecg = (p: number) =>
    0.14 * Math.exp(-(((p - 0.16) / 0.03) ** 2)) -
    0.14 * Math.exp(-(((p - 0.26) / 0.012) ** 2)) +
    1 * Math.exp(-(((p - 0.29) / 0.014) ** 2)) -
    0.3 * Math.exp(-(((p - 0.325) / 0.014) ** 2)) +
    0.26 * Math.exp(-(((p - 0.52) / 0.05) ** 2));
  return {
    down: () => {
      clock = 0.2;
    },
    frame: (ctx, w, h, _t, dt) => {
      const { color } = live();
      const before = clock;
      clock = (clock + dt * 1.15) % 1;
      if (before < 0.29 && clock >= 0.29) beat = 1;
      beat = ease(beat, 0, 6, dt);
      const step = 2.5;
      const n = Math.ceil(w / step);
      carry += dt * 150;
      while (carry >= step) {
        carry -= step;
        trace.push(ecg(clock));
      }
      while (trace.length > n) trace.shift();
      const mid = h * 0.68;
      const amp = h * 0.34;
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, tint(color, 0));
      g.addColorStop(1, color);
      ctx.beginPath();
      trace.forEach((y, i) => ctx.lineTo(w - (trace.length - i) * step, mid - y * amp));
      ctx.strokeStyle = g;
      ctx.lineWidth = 2.5;
      ctx.lineJoin = "round";
      ctx.stroke();
      if (trace.length) {
        ctx.beginPath();
        ctx.arc(w - step, mid - trace[trace.length - 1] * amp, 4.5, 0, TAU);
        ctx.fillStyle = "#fff";
        ctx.fill();
      }
      const s = clamp(h * 0.17, 18, 44) * (1 + beat * 0.2);
      ctx.save();
      ctx.translate(w * 0.8, h * 0.3);
      ctx.scale(s / 16, s / 16);
      ctx.beginPath();
      ctx.moveTo(0, 13);
      ctx.bezierCurveTo(-20, -2, -14, -17, -5, -15);
      ctx.bezierCurveTo(-2, -14.4, 0, -12, 0, -9.5);
      ctx.bezierCurveTo(0, -12, 2, -14.4, 5, -15);
      ctx.bezierCurveTo(14, -17, 20, -2, 0, 13);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
    },
  };
}

/* ── Balança: mostrador de metal e vidro com ponteiro de mola; empurre e ele volta ao valor real ── */
/** Faixas do IMC (OMS) na escala de 15 a 40. */
const BMI_BANDS: [number, number, string][] = [
  [15, 18.5, "#38bdf8"],
  [18.5, 25, "#34d399"],
  [25, 30, "#fbbf24"],
  [30, 40, "#fb7185"],
];
function scale(live: () => Live, bands = false): Scene {
  let a = -1;
  let va = 0;
  let size = { w: 1, h: 1 };
  let last: Pt | null = null;
  const SPREAD = 2.1;
  return {
    down: (p) => {
      va += p.x < size.w * 0.62 ? 9 : -9;
    },
    move: (p, dragging) => {
      if (last && dragging) va += clamp(p.x - last.x, -20, 20) * 0.5;
      last = p;
    },
    up: () => {
      last = null;
    },
    frame: (ctx, w, h, _t, dt) => {
      size = { w, h };
      const { value, color, empty } = live();
      const to = empty ? -1 : -1 + clamp(value, 0, 1) * 2;
      va += (to - a) * 60 * dt;
      va *= Math.exp(-3.1 * dt);
      a = clamp(a + va * dt, -1.2, 1.2);
      const R = Math.min(w * 0.3, h * 0.42);
      const c = { x: w * 0.64, y: h * 0.54 };
      const disc = (r: number, fill: string | CanvasGradient) => {
        ctx.beginPath();
        ctx.arc(c.x, c.y, r, 0, TAU);
        ctx.fillStyle = fill;
        ctx.fill();
      };
      shade(ctx, c.x, c.y + R * 1.08, R * 0.9, 0.45);
      const metal = ctx.createLinearGradient(c.x - R, c.y - R, c.x + R, c.y + R);
      metal.addColorStop(0, "#f4f6f9");
      metal.addColorStop(0.35, "#8b95a5");
      metal.addColorStop(0.6, "#e3e8ee");
      metal.addColorStop(1, "#59626f");
      disc(R, metal);
      disc(R * 0.93, "#3a424e");
      const face = ctx.createRadialGradient(c.x, c.y - R * 0.4, 0, c.x, c.y, R);
      face.addColorStop(0, "#ffffff");
      face.addColorStop(1, "#d9dfe7");
      disc(R * 0.9, face);
      const dir = (k: number, r: number): Pt => ({
        x: c.x + Math.sin(k * SPREAD) * r,
        y: c.y - Math.cos(k * SPREAD) * r,
      });
      const arc = (from: number, till: number, stroke: string) => {
        ctx.beginPath();
        ctx.arc(c.x, c.y, R * 0.8, -Math.PI / 2 + from * SPREAD, -Math.PI / 2 + till * SPREAD);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = R * 0.09;
        ctx.stroke();
      };
      if (bands)
        for (const [from, till, tone] of BMI_BANDS)
          arc(-1 + ((from - 15) / 25) * 2, -1 + ((till - 15) / 25) * 2, tone);
      else {
        arc(-1, 1, "#c3cad4");
        if (a > -0.99) arc(-1, clamp(a, -0.98, 1), color);
      }
      for (let i = 0; i <= 40; i += 1) {
        const k = -1 + i / 20;
        const p = dir(k, R * 0.72);
        const q = dir(k, R * (i % 5 ? 0.67 : 0.6));
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.strokeStyle = i % 5 ? "#7b8594" : "#1c232d";
        ctx.lineWidth = i % 5 ? 1 : 2;
        ctx.stroke();
      }
      const needle = (dx: number, dy: number, fill: string) => {
        const tip = dir(a, R * 0.74);
        const l = dir(a - Math.PI / 2 / SPREAD, R * 0.045);
        const r = dir(a + Math.PI / 2 / SPREAD, R * 0.045);
        const tail = dir(a + Math.PI / SPREAD, R * 0.2);
        ctx.beginPath();
        for (const p of [tip, r, tail, l]) ctx.lineTo(p.x + dx, p.y + dy);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      };
      needle(2, 4, "rgba(0,0,0,.25)");
      needle(0, 0, "#d92d3a");
      disc(R * 0.09, metal);
      // Reflexo do vidro.
      ctx.save();
      ctx.beginPath();
      ctx.arc(c.x, c.y, R * 0.9, 0, TAU);
      ctx.clip();
      ctx.beginPath();
      ctx.ellipse(c.x - R * 0.2, c.y - R * 0.72, R * 0.95, R * 0.5, -0.3, 0, TAU);
      ctx.fillStyle = "rgba(255,255,255,.28)";
      ctx.fill();
      ctx.restore();
    },
  };
}

/* ── Anéis: um por meta; passar por cima mostra qual é, tocar recomeça a volta ── */
function rings(live: () => Live): Scene {
  let shown: number[] = [];
  let over = -1;
  let at: Pt | null = null;
  // Arrastar gira o conjunto com inércia; ao soltar, volta para o topo.
  let turn = 0;
  let spin = 0;
  let mid: Pt = { x: 0, y: 0 };
  let grip: number | null = null;
  const angle = (p: Pt) => Math.atan2(p.y - mid.y, p.x - mid.x);
  return {
    grab: () => true,
    tidy: () => {
      shown = shown.map(() => 0);
    },
    down: (p) => {
      at = p;
      grip = angle(p);
    },
    move: (p) => {
      at = p;
      if (grip === null) return;
      const now = angle(p);
      const by = Math.atan2(Math.sin(now - grip), Math.cos(now - grip));
      grip = now;
      turn += by;
      spin = clamp(by * 60, -14, 14);
    },
    up: () => {
      at = null;
      grip = null;
    },
    frame: (ctx, w, h, t, dt) => {
      const { items, color, value } = live();
      const list = (
        items.length ? items : [{ label: "Metas do dia", value: value * 100, color }]
      ).slice(0, 7);
      if (shown.length !== list.length) shown = list.map(() => 0);
      const c = { x: w * (live().big ? 0.5 : 0.62), y: h * 0.54 };
      mid = c;
      if (grip === null) {
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        spin = (spin - turn * 9 * dt) * Math.exp(-2.4 * dt);
        turn += spin * dt;
      }
      const top = turn - Math.PI / 2;
      const R = Math.min(w * (live().big ? 0.42 : 0.27), h * (live().big ? 0.36 : 0.4));
      const gap = Math.min(R * 0.2, (R * 0.66) / list.length);
      const d = at ? Math.hypot(at.x - c.x, at.y - c.y) : -1;
      over = d >= 0 ? list.findIndex((_, i) => Math.abs(d - (R - i * gap)) < gap / 2) : -1;
      list.forEach((it, i) => {
        shown[i] = ease(shown[i], clamp(it.value / 100, 0, 1), 3.2 - i * 0.25, dt);
        const r = R - i * gap;
        const wide = gap * (over === i ? 0.82 : 0.56);
        ctx.lineCap = "round";
        ctx.lineWidth = wide;
        ctx.beginPath();
        ctx.arc(c.x, c.y, r, 0, TAU);
        ctx.strokeStyle = tint(it.color, 0.16);
        ctx.stroke();
        if (shown[i] > 0.004) {
          const till = top + shown[i] * TAU;
          ctx.beginPath();
          ctx.arc(c.x, c.y, r, top, till);
          ctx.strokeStyle = tint(it.color, over < 0 || over === i ? 1 : 0.4);
          ctx.stroke();
          const p = top + ((t * 0.22 + i * 0.13) % 1) * shown[i] * TAU;
          ctx.beginPath();
          ctx.arc(c.x + Math.cos(p) * r, c.y + Math.sin(p) * r, wide * 0.24, 0, TAU);
          ctx.fillStyle = "rgba(255,255,255,.85)";
          ctx.fill();
        }
      });
      const inner = R - (list.length - 0.4) * gap;
      if (inner > 14 && over < 0) {
        // Com título por perto, o centro repete o mesmo número dele: metas batidas no dia.
        const mean = live().big ? value : shown.reduce((a, b) => a + b, 0) / shown.length;
        ctx.font = `800 ${Math.round(Math.min(live().big ? 56 : 26, inner * 0.62))}px Inter, system-ui, sans-serif`;
        ctx.fillStyle = getComputedStyle(ctx.canvas).color;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`${Math.round(mean * 100)}%`, c.x, c.y + 1);
        ctx.textAlign = "start";
      }
      if (over >= 0) {
        ctx.font = "700 13px Inter, system-ui, sans-serif";
        const text = `${list[over].label}: ${Math.round(list[over].value)}%`;
        const tw = ctx.measureText(text).width + 20;
        const x = clamp(c.x - tw / 2, 6, w - tw - 6);
        ctx.beginPath();
        ctx.roundRect(x, c.y - 15, tw, 30, 9);
        ctx.fillStyle = "rgba(8,12,20,.94)";
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.textBaseline = "middle";
        ctx.fillText(text, x + 10, c.y + 1);
      }
    },
  };
}

const make: Record<SceneKind, (live: () => Live) => Scene> = {
  liquid,
  pills: (l) => bodies(l, "pill"),
  food,
  sky: night,
  pulse,
  scale: (l) => scale(l),
  bmi: (l) => scale(l, true),
  rings,
};

export function LiveScene({
  kind,
  value,
  color,
  items,
  className = "",
  label,
  intro,
  onPick,
  active = null,
  goalLine,
  big,
  strict = false,
  head = 104,
}: SceneProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const redraw = useRef<() => void>(() => undefined);
  const live = useRef<Live>({
    kind,
    value: 0,
    empty: true,
    color,
    items: [],
    goal: true,
    active,
    strict,
    big,
    head,
  });
  live.current = {
    kind,
    value: value ?? 0,
    empty: value === null,
    color,
    items: items ?? [],
    goal: goalLine ?? intro === undefined,
    active,
    strict,
    big,
    head,
  };
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  // Alimentos sem foto usam a ilustração da biblioteca, convertida em imagem para a cena.
  const art = useRef<HTMLSpanElement>(null);
  const missing = [
    ...new Set(
      (items ?? []).filter((i) => i.id && !i.text && !foodPhoto(i.label)).map((i) => i.label),
    ),
  ];
  const missingKey = missing.join("|");
  useEffect(() => {
    art.current?.querySelectorAll<HTMLElement>("[data-art]").forEach((box) => {
      const name = box.dataset.art ?? "";
      const svg = box.querySelector("svg");
      if (!svg || drawn.has(name)) return;
      const copy = svg.cloneNode(true) as SVGSVGElement;
      copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      copy.setAttribute("width", "136");
      copy.setAttribute("height", "136");
      drawn.set(name, `data:image/svg+xml;utf8,${encodeURIComponent(copy.outerHTML)}`);
    });
    redraw.current();
  }, [missingKey]);

  useEffect(() => {
    const el = ref.current;
    // Sem canvas (testes, navegadores muito antigos) o painel segue com os números.
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ctx = el.getContext("2d");
    if (!ctx) return undefined;
    const scene = make[kind](() => live.current);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let raf = 0;
    let prev = 0;
    let visible = true;
    let dragging = false;
    const paint = (t: number, dt: number) => {
      ctx.clearRect(0, 0, w, h);
      scene.frame(ctx, w, h, t, dt);
    };
    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - prev) / 1000 || 0.016);
      prev = now;
      if (w && h) paint(now / 1000, dt);
      raf = requestAnimationFrame(tick);
    };
    const settle = () => {
      if (!w || !h) return;
      for (let i = 0; i < 240; i += 1) scene.frame(ctx, w, h, 1, 0.02);
      paint(1, 0.0001);
    };
    const play = () => {
      cancelAnimationFrame(raf);
      if (calm) settle();
      else if (visible && !document.hidden) raf = requestAnimationFrame(tick);
    };
    const size = new ResizeObserver(() => {
      const box = el.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = el.clientWidth || box.width;
      h = el.clientHeight || box.height;
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (calm) settle();
    });
    size.observe(el);
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      play();
    });
    seen.observe(el);
    const pt = (e: PointerEvent): Pt => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const down = (e: PointerEvent) => {
      dragging = true;
      // Com a peça na mão, o arraste continua mesmo se o dedo sair da cena.
      if (e.isTrusted && scene.grab?.(pt(e))) el.setPointerCapture?.(e.pointerId);
      scene.move?.(pt(e), false);
      scene.down?.(pt(e));
    };
    const move = (e: PointerEvent) => {
      const p = pt(e);
      scene.move?.(p, dragging);
      el.style.cursor = !scene.grab?.(p) ? "" : dragging ? "grabbing" : "grab";
    };
    // No celular, a página só rola quando o dedo não pegou nenhuma peça.
    const hold = (e: TouchEvent) => {
      const r = el.getBoundingClientRect();
      const f = e.touches[0];
      if (f && scene.grab?.({ x: f.clientX - r.left, y: f.clientY - r.top })) e.preventDefault();
    };
    const tidy = () => scene.tidy?.();
    const up = () => {
      dragging = false;
      el.style.cursor = "";
      scene.up?.();
    };
    // Toque curto num registro abre os dados dele (vale também com movimento reduzido).
    let from: Pt | null = null;
    const press = (e: PointerEvent) => {
      from = pt(e);
    };
    const release = (e: PointerEvent) => {
      const p = pt(e);
      const id = from && Math.hypot(p.x - from.x, p.y - from.y) < 8 ? scene.hit?.(from) : null;
      from = null;
      if (!id || !pickRef.current) return;
      // O toque foi num registro: não abre a cena em tela cheia junto.
      e.stopPropagation();
      pickRef.current(id);
    };
    el.addEventListener("pointerdown", press);
    el.addEventListener("pointerup", release);
    // Movimento reduzido: a cena fica parada no valor certo, sem reagir.
    if (!calm) {
      el.addEventListener("pointerdown", down);
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", up);
      el.addEventListener("pointerleave", up);
      el.addEventListener("touchmove", hold, { passive: false });
      el.addEventListener("nv-react", tidy);
    }
    document.addEventListener("visibilitychange", play);
    const still = () => {
      if (calm) settle();
    };
    redraw.current = still;
    onPic.add(still);
    play();
    const first =
      intro && !calm && kind === "liquid"
        ? window.setTimeout(() => scene.down?.({ x: w * 0.68, y: 0 }), 260)
        : undefined;
    return () => {
      onPic.delete(still);
      window.clearTimeout(first);
      cancelAnimationFrame(raf);
      size.disconnect();
      seen.disconnect();
      document.removeEventListener("visibilitychange", play);
      el.removeEventListener("pointerdown", press);
      el.removeEventListener("pointerup", release);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerleave", up);
      el.removeEventListener("touchmove", hold);
      el.removeEventListener("nv-react", tidy);
    };
  }, [kind, intro]);

  const sig = `${value}|${color}|${items?.map((i) => (i.id ?? i.label) + i.value).join()}|${active}`;
  useEffect(() => {
    redraw.current();
  }, [sig]);

  return (
    <>
      {missing.length > 0 && (
        <span ref={art} hidden>
          {missing.map((name) => (
            <span key={name} data-art={name}>
              <FoodThumb text={name} />
            </span>
          ))}
        </span>
      )}
      <canvas
        ref={ref}
        role="img"
        aria-label={label}
        className={`absolute inset-0 size-full cursor-pointer touch-pan-y ${className}`}
      />
    </>
  );
}
