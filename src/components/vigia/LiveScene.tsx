import { useEffect, useRef } from "react";

/** Cenas vivas do painel: cada uma tem física própria, reage ao toque e segue o dado do usuário. */
export type SceneKind =
  | "liquid"
  | "pills"
  | "food"
  | "run"
  | "bike"
  | "sky"
  | "pulse"
  | "fire"
  | "scale"
  | "bmi"
  | "climb"
  | "rings";

export type SceneProps = {
  kind: SceneKind;
  /** Quanto da meta foi cumprido: 0 a 1 (pode passar de 1). `null` = ainda sem registro. */
  value: number | null;
  color: string;
  /** Itens da cena: doses programadas e tomadas, macronutrientes ou metas. */
  items?: { label: string; value: number; color: string }[];
  className?: string;
  label: string;
  /** Apresentação curta: uma gota cai (ou os itens saltam) ao abrir, sem linha de meta. */
  intro?: boolean;
};

type Pt = { x: number; y: number };
type Live = {
  kind: SceneKind;
  value: number;
  empty: boolean;
  color: string;
  items: Item[];
  goal: boolean;
};
type Item = { label: string; value: number; color: string };
type Scene = {
  frame: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number) => void;
  down?: (p: Pt) => void;
  move?: (p: Pt, dragging: boolean) => void;
  up?: () => void;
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

/* ── Figuras 3D das cenas (Microsoft Fluent Emoji, licença MIT em /icons/cenas/LICENSE.txt) ── */
const pics = new Map<string, HTMLImageElement>();
const onPic = new Set<() => void>();
function pic(name: string) {
  let im = pics.get(name);
  if (!im) {
    im = new Image();
    im.onload = () => onPic.forEach((f) => f());
    im.src = `/icons/cenas/${name}.webp`;
    pics.set(name, im);
  }
  return im;
}
/** Desenha a figura centrada no ponto, com giro, espelho e sombra opcionais. */
function figure(
  ctx: CanvasRenderingContext2D,
  name: string,
  x: number,
  y: number,
  size: number,
  opt: { rot?: number; flip?: boolean; alpha?: number; sy?: number } = {},
) {
  const im = pic(name);
  if (!im.complete || !im.naturalWidth) return;
  ctx.save();
  ctx.translate(x, y);
  if (opt.rot) ctx.rotate(opt.rot);
  ctx.scale(opt.flip ? -1 : 1, opt.sy ?? 1);
  ctx.globalAlpha = opt.alpha ?? 1;
  ctx.drawImage(im, -size / 2, -size / 2, size, size);
  ctx.restore();
}
/** Sombra de contato no chão. */
function shade(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, a = 0.35) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(1, rx), Math.max(1, rx * 0.16), 0, 0, TAU);
  ctx.fillStyle = `rgba(0,0,0,${a})`;
  ctx.fill();
}
/** Alimentos que representam cada macronutriente. */
const FOODS = {
  proteina: ["ovo", "frango", "peixe", "carne", "leite", "camarao"],
  carbs: ["pao", "arroz", "banana", "batata", "macarrao", "milho"],
  gordura: ["abacate", "queijo", "azeitona", "amendoim", "manteiga", "coco"],
};
const foodsOf = (label: string) =>
  /prote/i.test(label)
    ? FOODS.proteina
    : /carb/i.test(label)
      ? FOODS.carbs
      : /gord/i.test(label)
        ? FOODS.gordura
        : ["ovo", "pao", "abacate", "frango", "banana", "queijo", "arroz"];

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
  const push = (x: number, force: number) => {
    const i = Math.round((x / size.w) * (h.length - 1));
    for (let k = -3; k <= 3; k += 1)
      if (v[i + k] !== undefined) v[i + k] += force * (1 - Math.abs(k) / 4);
  };
  return {
    down: (p) => drops.push({ x: p.x, y: Math.min(p.y, 24), vy: 60, vx: 0, r: 7, main: true }),
    move: (p) => {
      if (last) {
        const speed = p.y - last.y + (p.x - last.x) * 0.4;
        const surface = size.h * (1 - level);
        if (Math.abs(p.y - surface) < 70) push(p.x, clamp(speed, -22, 22) * 9);
      }
      last = p;
    },
    up: () => {
      last = null;
    },
    frame: (ctx, w, H, t, dt) => {
      size = { w, h: H };
      const n = Math.max(24, Math.ceil(w / 7));
      if (h.length !== n) {
        h = Array(n).fill(0);
        v = Array(n).fill(0);
      }
      const { value, color, goal: showGoal } = live();
      level = ease(level, 0.1 + clamp(value, 0, 1.08) * 0.72, 2.4, dt);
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
      const goal = H * (1 - 0.82);
      if (showGoal) {
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        ctx.moveTo(w * 0.62, goal);
        ctx.lineTo(w, goal);
        ctx.strokeStyle = "rgba(255,255,255,.4)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.setLineDash([]);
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
        next.push({ c: color, on: false, art: foodsOf(items[0]?.label ?? "")[i % 6] });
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
      const k = `${Math.round(w)}|${empty}|${color}|${items.map((i) => i.label + Math.round(i.value)).join()}`;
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
        } else figure(ctx, b.art, 0, 0, b.r * 2.3, { alpha: b.on ? 1 : 0.3 });
        ctx.restore();
      }
    },
  };
}

/* ── Movimento: tênis em passada ou bicicleta na estrada; cada toque acelera ── */
function ride(live: () => Live, what: "tenis" | "bicicleta"): Scene {
  let phase = 0;
  let dist = 0;
  let boost = 0;
  let hop = 0;
  const dust: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
  let lastStep = 0;
  const trees = Array.from({ length: 7 }, (_, i) => ({
    x: i * 0.21 + rand(0, 0.08),
    s: rand(0.7, 1.15),
    art: i % 3 ? "arvore" : "pinheiro",
  }));
  return {
    down: () => {
      boost = Math.min(2.6, boost + 1);
      hop = 1;
    },
    frame: (ctx, w, h, _t, dt) => {
      const { value, color } = live();
      boost = ease(boost, 0, 0.9, dt);
      hop = ease(hop, 0, 5, dt);
      const speed = 0.7 + clamp(value, 0, 1) * 0.7 + boost;
      phase += speed * 5 * dt;
      dist += speed * 150 * dt;
      const ground = h * 0.8;
      const hill = (k: number, base: number, amp: number, a: number) => {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w + 8; x += 8) {
          const q = (x + dist * k) / 150;
          ctx.lineTo(x, base - (Math.sin(q) * 0.6 + Math.sin(q * 2.3 + 1.4) * 0.4) * amp);
        }
        ctx.lineTo(w, h);
        ctx.fillStyle = tint(color, a);
        ctx.fill();
      };
      hill(0.08, h * 0.56, h * 0.08, 0.1);
      hill(0.2, h * 0.68, h * 0.06, 0.16);
      const span = w * 1.5;
      const size = clamp(h * 0.34, 34, 120);
      for (const tr of trees) {
        const x = ((((tr.x * span - dist * 0.55) % span) + span) % span) - size;
        figure(ctx, tr.art, x, ground - size * tr.s * 0.44, size * tr.s, { alpha: 0.85 });
      }
      const road = ctx.createLinearGradient(0, ground, 0, h);
      road.addColorStop(0, "#39414f");
      road.addColorStop(1, "#1d232e");
      ctx.fillStyle = road;
      ctx.fillRect(0, ground, w, h - ground);
      ctx.fillStyle = "rgba(255,255,255,.65)";
      for (let x = -(dist % 96); x < w; x += 96)
        ctx.fillRect(x, ground + (h - ground) * 0.56, 44, 3);

      const S = clamp(h * 0.46, 54, 190);
      const cx = w * 0.56;
      const base = ground + (h - ground) * 0.3;
      if (what === "bicicleta") {
        const y = base - S * 0.4 - hop * S * 0.22 - Math.abs(Math.sin(phase * 1.4)) * 2;
        shade(ctx, cx, base, S * 0.44 * (1 - hop * 0.3));
        figure(ctx, "bicicleta", cx, y, S, {
          flip: true,
          rot: -hop * 0.22 + Math.sin(phase * 0.7) * 0.015,
        });
      } else {
        // Passada: um pé apoia enquanto o outro sobe e avança.
        for (const side of [Math.PI, 0]) {
          const p = phase + side;
          const lift = Math.max(0, Math.sin(p));
          const x = cx + Math.cos(p) * -S * 0.46;
          const y = base - S * 0.3 - lift * S * 0.42 - (side ? S * 0.07 : 0);
          shade(ctx, x, base - (side ? S * 0.05 : 0), S * 0.36 * (1 - lift * 0.45), 0.4);
          figure(ctx, "tenis", x, y, S * (side ? 0.8 : 0.86), {
            rot: -0.62 + Math.cos(p) * -0.2 + lift * 0.3,
          });
        }
      }
      const step = Math.floor(phase / Math.PI);
      if (step !== lastStep) {
        lastStep = step;
        for (let i = 0; i < 5; i += 1)
          dust.push({
            x: cx - S * 0.4,
            y: base,
            vx: rand(-130, -40) * speed,
            vy: rand(-60, -10),
            life: 1,
          });
      }
      for (let i = dust.length - 1; i >= 0; i -= 1) {
        const d = dust[i];
        d.life -= dt * 2;
        if (d.life <= 0) {
          dust.splice(i, 1);
          continue;
        }
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        ctx.beginPath();
        ctx.arc(d.x, d.y, 5 * (1.5 - d.life), 0, TAU);
        ctx.fillStyle = `rgba(226,214,196,${0.3 * d.life})`;
        ctx.fill();
      }
    },
  };
}

/* ── Fogo: a chama cresce com a sequência de dias; tocar solta faíscas e passar perto a inclina ── */
function fire(live: () => Live): Scene {
  let grow = 0;
  let puff = 0;
  let lean = 0;
  let aim = 0;
  let width = 1;
  let due = 0;
  const sparks: { x: number; y: number; vx: number; vy: number; life: number; r: number }[] = [];
  const spit = (x: number, y: number, n: number, force: number) => {
    for (let i = 0; i < n; i += 1)
      sparks.push({
        x: x + rand(-18, 18),
        y,
        vx: rand(-60, 60) * force,
        vy: rand(-190, -80) * force,
        life: 1,
        r: rand(1.4, 3.4),
      });
  };
  return {
    down: (p) => {
      puff = 1;
      spit(p.x, p.y, 26, 1.3);
    },
    move: (p) => {
      aim = clamp((p.x - width * 0.6) / width, -0.5, 0.5);
    },
    up: () => {
      aim = 0;
    },
    frame: (ctx, w, h, t, dt) => {
      width = w;
      const { value, empty } = live();
      grow = ease(grow, empty ? 0.35 : 0.6 + clamp(value, 0, 1) * 0.4, 2, dt);
      puff = ease(puff, 0, 4, dt);
      lean = ease(lean, aim, 5, dt);
      const x = w * 0.6;
      const S = Math.min(h * 0.74, w * 0.5) * grow * (1 + puff * 0.16);
      const floor = h * 0.93;
      const glow = ctx.createRadialGradient(x, floor - S * 0.4, 0, x, floor - S * 0.4, S * 1.25);
      glow.addColorStop(0, `rgba(251,146,60,${0.34 + Math.sin(t * 7) * 0.03})`);
      glow.addColorStop(1, "rgba(251,146,60,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
      const sy = 1 + Math.sin(t * 8.3) * 0.025 + Math.sin(t * 13.1) * 0.018 + puff * 0.1;
      ctx.save();
      ctx.translate(x, floor);
      ctx.transform(1, 0, -lean * 0.7 + Math.sin(t * 5) * 0.025, 1, 0, 0);
      figure(ctx, "fogo", 0, (-S * sy) / 2, S, { sy });
      ctx.restore();
      due -= dt;
      if (due <= 0) {
        due = 0.16;
        spit(x + rand(-S * 0.2, S * 0.2), floor - S * 0.6, 1, 0.7);
      }
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const k = sparks[i];
        k.life -= dt * 0.8;
        if (k.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        k.vx += Math.sin(t * 6 + i) * 90 * dt;
        k.x += k.vx * dt;
        k.y += k.vy * dt;
        ctx.beginPath();
        ctx.arc(k.x, k.y, k.r * k.life, 0, TAU);
        ctx.fillStyle = `rgba(255,${Math.round(140 + 90 * k.life)},80,${k.life})`;
        ctx.fill();
      }
    },
  };
}

/* ── Subida: quem caminha está onde o progresso está; o troféu espera no alto ── */
function climb(live: () => Live): Scene {
  let pos = 0;
  let hop = 0;
  let vh = 0;
  let shine = 0;
  let size = { w: 1, h: 1 };
  return {
    down: (p) => {
      if (p.x > size.w * 0.72) shine = 1;
      else vh = 4.2;
    },
    frame: (ctx, w, h, t, dt) => {
      size = { w, h };
      const { value, color } = live();
      pos = ease(pos, clamp(value, 0, 1), 1.6, dt);
      hop += vh * dt;
      vh -= 14 * dt;
      if (hop < 0) {
        hop = 0;
        vh = 0;
      }
      shine = ease(shine, 0, 1.6, dt);
      const at = (k: number): Pt => ({
        x: w * (0.1 + 0.76 * k),
        y: h * (0.88 - 0.34 * k ** 1.5) - Math.sin(k * 9) * h * 0.018,
      });
      const back = ctx.createLinearGradient(0, h * 0.3, 0, h);
      back.addColorStop(0, tint(color, 0.05));
      back.addColorStop(1, tint(color, 0.24));
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.7);
      ctx.lineTo(w * 0.24, h * 0.5);
      ctx.lineTo(w * 0.42, h * 0.64);
      ctx.lineTo(w * 0.7, h * 0.34);
      ctx.lineTo(w, h * 0.6);
      ctx.lineTo(w, h);
      ctx.fillStyle = back;
      ctx.fill();
      const path = () => {
        ctx.beginPath();
        ctx.moveTo(0, h * 0.89);
        for (let k = 0; k <= 1.2; k += 0.03)
          ctx.lineTo(at(Math.min(k, 1)).x + Math.max(0, k - 1) * w, at(Math.min(k, 1)).y);
      };
      path();
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      const soil = ctx.createLinearGradient(0, h * 0.5, 0, h);
      soil.addColorStop(0, "#2f6b45");
      soil.addColorStop(1, "#123021");
      ctx.fillStyle = soil;
      ctx.fill();
      path();
      ctx.strokeStyle = "#6fce8f";
      ctx.lineWidth = 3;
      ctx.stroke();
      const F = clamp(h * 0.3, 34, 110);
      for (const [k, art, s] of [
        [0.3, "pinheiro", 0.8],
        [0.52, "arvore", 0.7],
        [0.68, "pinheiro", 0.62],
      ] as const)
        figure(ctx, art, at(k).x, at(k).y - F * s * 0.42, F * s);
      const top = at(1);
      figure(
        ctx,
        "trofeu",
        top.x,
        top.y - F * 0.5,
        F * (1.05 + shine * 0.25 + Math.sin(t * 2) * 0.015),
        { rot: Math.sin(t * 16) * 0.12 * shine },
      );
      const me = at(pos * 0.86);
      shade(ctx, me.x, me.y, F * 0.24 * (1 - hop * 0.3));
      figure(ctx, "caminhada", me.x, me.y - F * 0.56 - hop * F * 0.7, F * 1.2, {
        flip: true,
        rot: Math.sin(t * 3) * 0.03,
      });
    },
  };
}

/* ── Noite: a lua sobe conforme as horas dormidas; mover inclina o céu e tocar solta um cometa ── */
function sky(live: () => Live): Scene {
  const stars = Array.from({ length: 70 }, () => ({
    x: Math.random(),
    y: Math.random() * 0.85,
    z: rand(0.25, 1),
    p: rand(0, TAU),
  }));
  const comets: { x: number; y: number; life: number }[] = [];
  let tilt = { x: 0, y: 0 };
  let aim = { x: 0, y: 0 };
  let pos = 0;
  let size = { w: 1, h: 1 };
  return {
    down: (p) => comets.push({ x: p.x, y: p.y, life: 1 }),
    move: (p) => {
      aim = { x: p.x / size.w - 0.5, y: p.y / size.h - 0.5 };
    },
    up: () => {
      aim = { x: 0, y: 0 };
    },
    frame: (ctx, w, h, t, dt) => {
      size = { w, h };
      const { value, color } = live();
      tilt = { x: ease(tilt.x, aim.x, 4, dt), y: ease(tilt.y, aim.y, 4, dt) };
      pos = ease(pos, clamp(value, 0, 1), 1.8, dt);
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, tint(color, 0.08));
      g.addColorStop(1, tint(color, 0.42));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      for (const s of stars) {
        const x = (((s.x * w - tilt.x * 60 * s.z - t * 3 * s.z) % w) + w) % w;
        const y = s.y * h - tilt.y * 34 * s.z;
        ctx.beginPath();
        ctx.arc(x, y, s.z * 1.7, 0, TAU);
        ctx.fillStyle = `rgba(255,255,255,${(0.35 + 0.45 * Math.sin(t * 1.8 + s.p)) * s.z + 0.12})`;
        ctx.fill();
      }
      // Trajeto da noite e a lua sobre ele.
      const at = (k: number): Pt => ({
        x: w * (0.14 + 0.72 * k) - tilt.x * 14,
        y: h * (0.86 - Math.sin(k * Math.PI * 0.62) * 0.56) - tilt.y * 10,
      });
      ctx.beginPath();
      for (let k = 0; k <= 1.001; k += 0.04) ctx.lineTo(at(k).x, at(k).y);
      ctx.setLineDash([3, 7]);
      ctx.strokeStyle = "rgba(255,255,255,.3)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
      const m = at(pos);
      const R = clamp(h * 0.16, 16, 52);
      const halo = ctx.createRadialGradient(m.x, m.y, R, m.x, m.y, R * (2.9 + Math.sin(t) * 0.25));
      halo.addColorStop(0, "rgba(226,232,255,.34)");
      halo.addColorStop(1, "rgba(226,232,255,0)");
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);
      figure(ctx, "lua", m.x, m.y, R * 2.2, { rot: tilt.x * 0.4 });
      const cloud = (k: number, y: number, s: number, a: number) => {
        const x =
          ((((t * 7 * s + k * w - tilt.x * 90 * s) % (w * 1.3)) + w * 1.3) % (w * 1.3)) - w * 0.15;
        figure(ctx, "nuvem", x, h * y - tilt.y * 26, h * 0.34 * s, { alpha: a });
      };
      cloud(0.2, 0.52, 0.8, 0.3);
      cloud(0.9, 0.66, 1.1, 0.42);
      for (let layer = 0; layer < 2; layer += 1) {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w + 8; x += 8)
          ctx.lineTo(
            x,
            h * (0.86 + layer * 0.06) -
              Math.sin(x / 90 + layer * 2 + tilt.x * (layer + 1)) * h * 0.035,
          );
        ctx.lineTo(w, h);
        ctx.fillStyle = layer ? "#0a0e17" : "#111827";
        ctx.fill();
        if (!layer) {
          const H = clamp(h * 0.26, 28, 84);
          figure(ctx, "casa", w * 0.8 - tilt.x * 20, h * 0.86 - H * 0.3, H);
        }
      }
      for (let i = comets.length - 1; i >= 0; i -= 1) {
        const c = comets[i];
        c.life -= dt * 1.1;
        if (c.life <= 0) {
          comets.splice(i, 1);
          continue;
        }
        c.x += 430 * dt;
        c.y += 170 * dt;
        const trail = ctx.createLinearGradient(c.x, c.y, c.x - 110, c.y - 44);
        trail.addColorStop(0, `rgba(255,255,255,${c.life})`);
        trail.addColorStop(1, "rgba(255,255,255,0)");
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(c.x - 110, c.y - 44);
        ctx.strokeStyle = trail;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
    },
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
  return {
    down: (p) => {
      shown = shown.map(() => 0);
      at = p;
    },
    move: (p) => {
      at = p;
    },
    up: () => {
      at = null;
    },
    frame: (ctx, w, h, t, dt) => {
      const { items, color, value } = live();
      const list = (
        items.length ? items : [{ label: "Metas do dia", value: value * 100, color }]
      ).slice(0, 7);
      if (shown.length !== list.length) shown = list.map(() => 0);
      const c = { x: w * 0.62, y: h * 0.54 };
      const R = Math.min(w * 0.27, h * 0.4);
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
          const till = -Math.PI / 2 + shown[i] * TAU;
          ctx.beginPath();
          ctx.arc(c.x, c.y, r, -Math.PI / 2, till);
          ctx.strokeStyle = tint(it.color, over < 0 || over === i ? 1 : 0.4);
          ctx.stroke();
          const p = -Math.PI / 2 + ((t * 0.22 + i * 0.13) % 1) * shown[i] * TAU;
          ctx.beginPath();
          ctx.arc(c.x + Math.cos(p) * r, c.y + Math.sin(p) * r, wide * 0.24, 0, TAU);
          ctx.fillStyle = "rgba(255,255,255,.85)";
          ctx.fill();
        }
      });
      const inner = R - (list.length - 0.4) * gap;
      if (inner > 9) figure(ctx, "alvo", c.x, c.y, inner * 1.9, { rot: Math.sin(t * 1.4) * 0.08 });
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
  food: (l) => bodies(l, "ball"),
  run: (l) => ride(l, "tenis"),
  bike: (l) => ride(l, "bicicleta"),
  sky,
  pulse,
  fire,
  scale: (l) => scale(l),
  bmi: (l) => scale(l, true),
  climb,
  rings,
};

export function LiveScene({ kind, value, color, items, className = "", label, intro }: SceneProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef<Live>({ kind, value: 0, empty: true, color, items: [], goal: true });
  live.current = {
    kind,
    value: value ?? 0,
    empty: value === null,
    color,
    items: items ?? [],
    goal: intro === undefined,
  };
  const redraw = useRef<() => void>(() => undefined);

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
      scene.move?.(pt(e), false);
      scene.down?.(pt(e));
    };
    const move = (e: PointerEvent) => scene.move?.(pt(e), dragging);
    const up = () => {
      dragging = false;
      scene.up?.();
    };
    // Movimento reduzido: a cena fica parada no valor certo, sem reagir.
    if (!calm) {
      el.addEventListener("pointerdown", down);
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", up);
      el.addEventListener("pointerleave", up);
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
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerleave", up);
    };
  }, [kind, intro]);

  const sig = `${value}|${color}|${items?.map((i) => i.label + i.value).join()}`;
  useEffect(() => {
    redraw.current();
  }, [sig]);

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      className={`absolute inset-0 size-full cursor-pointer touch-pan-y ${className}`}
    />
  );
}
