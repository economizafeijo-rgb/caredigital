import type { Live, Pt, Scene } from "../LiveScene";
import { fbm, mix } from "./noise";

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (from: number, to: number, speed: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-speed * dt));

/**
 * Passada de corrida, em graus, por fração do ciclo: o pé toca o chão em 0 e sai em 0,30.
 * Coxa: positivo é à frente. Joelho: flexão. Pé: positivo é ponta para cima.
 */
const GAIT: [at: number, thigh: number, knee: number, foot: number][] = [
  [0, 27, 16, 8],
  [0.12, 7, 38, 0],
  [0.3, -25, 14, -48],
  [0.45, -13, 78, -72],
  [0.6, 16, 106, -52],
  [0.75, 43, 86, -18],
  [0.88, 41, 40, 4],
];
function gait(phase: number) {
  const p = ((phase % 1) + 1) % 1;
  const n = GAIT.length;
  let i = n - 1;
  while (i > 0 && GAIT[i][0] > p) i -= 1;
  const row = (k: number) => GAIT[((k % n) + n) % n];
  const time = (k: number) => row(k)[0] + Math.floor(k / n);
  const t0 = time(i);
  const t1 = time(i + 1);
  const u = (p - t0) / (t1 - t0);
  // Hermite: a velocidade não quebra nos quadros-chave, e a perna não "engasga".
  const at = (c: 1 | 2 | 3) => {
    const a = row(i)[c];
    const b = row(i + 1)[c];
    const ma = ((b - row(i - 1)[c]) / (t1 - time(i - 1))) * (t1 - t0);
    const mb = ((row(i + 2)[c] - a) / (time(i + 2) - t0)) * (t1 - t0);
    const u2 = u * u;
    const u3 = u2 * u;
    return (
      (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * ma + (3 * u2 - 2 * u3) * b + (u3 - u2) * mb
    );
  };
  return { thigh: at(1) * RAD, knee: at(2) * RAD, foot: at(3) * RAD };
}

/** Ponto a uma distância, com o ângulo medido a partir da vertical para baixo (frente = direita). */
const reach = (p: Pt, len: number, ang: number): Pt => ({
  x: p.x + Math.sin(ang) * len,
  y: p.y + Math.cos(ang) * len,
});

/** Segmento do corpo: mais grosso em uma ponta que na outra. */
function limb(ctx: CanvasRenderingContext2D, a: Pt, ra: number, b: Pt, rb: number) {
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  ctx.beginPath();
  ctx.arc(a.x, a.y, ra, ang + Math.PI / 2, ang - Math.PI / 2);
  ctx.arc(b.x, b.y, rb, ang - Math.PI / 2, ang + Math.PI / 2);
  ctx.closePath();
  ctx.fill();
}

function shoe(ctx: CanvasRenderingContext2D, ankle: Pt, pitch: number, s: number) {
  ctx.save();
  ctx.translate(ankle.x, ankle.y);
  ctx.rotate(-pitch);
  ctx.beginPath();
  ctx.moveTo(-0.032 * s, -0.018 * s);
  ctx.quadraticCurveTo(-0.05 * s, 0.03 * s, -0.036 * s, 0.045 * s);
  ctx.lineTo(0.098 * s, 0.045 * s);
  ctx.quadraticCurveTo(0.112 * s, 0.026 * s, 0.08 * s, 0.016 * s);
  ctx.quadraticCurveTo(0.04 * s, 0.006 * s, 0.026 * s, -0.02 * s);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const THIGH = 0.245;
const SHANK = 0.245;
function leg(hip: Pt, phase: number, s: number) {
  const g = gait(phase);
  const knee = reach(hip, THIGH * s, g.thigh);
  const ankle = reach(knee, SHANK * s, g.thigh - g.knee);
  return { knee, ankle, foot: g.foot };
}
/** Quanto a perna alcança abaixo do quadril: é o que mantém o pé de apoio no chão. */
const depth = (phase: number) => {
  const l = leg({ x: 0, y: 0 }, phase, 1);
  return l.ankle.y + 0.045 * Math.cos(l.foot) + Math.max(0, Math.sin(-l.foot)) * 0.09;
};

function head(ctx: CanvasRenderingContext2D, neck: Pt, s: number, lean: number, helmet: boolean) {
  const c = reach(neck, -0.085 * s, -lean);
  ctx.beginPath();
  ctx.ellipse(c.x + 0.006 * s, c.y, 0.05 * s, 0.063 * s, lean, 0, TAU);
  ctx.fill();
  // Nariz e queixo: sem eles a silhueta vira um boneco.
  ctx.beginPath();
  ctx.moveTo(c.x + 0.045 * s, c.y - 0.022 * s);
  ctx.lineTo(c.x + 0.066 * s, c.y + 0.012 * s);
  ctx.lineTo(c.x + 0.05 * s, c.y + 0.02 * s);
  ctx.lineTo(c.x + 0.046 * s, c.y + 0.054 * s);
  ctx.lineTo(c.x, c.y + 0.056 * s);
  ctx.closePath();
  ctx.fill();
  if (helmet) {
    ctx.beginPath();
    ctx.ellipse(c.x - 0.004 * s, c.y - 0.022 * s, 0.078 * s, 0.056 * s, lean + 0.12, Math.PI, TAU);
    ctx.closePath();
    ctx.fill();
  }
}

function runner(ctx: CanvasRenderingContext2D, at: Pt, phase: number, s: number) {
  const half = ((phase % 0.5) + 0.5) % 0.5;
  // Apoio: o quadril segue o pé no chão. Voo: um arco curto entre uma saída e a próxima chegada.
  const k = (half - 0.3) / 0.2;
  const up =
    half < 0.3 ? depth(half) : depth(0.3) + (depth(0) - depth(0.3)) * k + 4 * k * (1 - k) * 0.045;
  const hip = { x: at.x, y: at.y - up * s };
  const lean = 9 * RAD;
  const chest = reach(hip, -0.27 * s, -lean);
  const neck = reach(hip, -0.335 * s, -lean);
  const arm = (ph: number) => {
    const swing = -gait(ph).thigh * 1.05 - 8 * RAD;
    const elbow = reach(chest, 0.165 * s, swing);
    const hand = reach(elbow, 0.15 * s, swing + (88 + swing * 18) * RAD);
    limb(ctx, chest, 0.034 * s, elbow, 0.024 * s);
    limb(ctx, elbow, 0.024 * s, hand, 0.016 * s);
    ctx.beginPath();
    ctx.arc(hand.x, hand.y, 0.021 * s, 0, TAU);
    ctx.fill();
  };
  const drawLeg = (ph: number) => {
    const l = leg(hip, ph, s);
    limb(ctx, hip, 0.062 * s, l.knee, 0.036 * s);
    // Panturrilha: engrossa logo abaixo do joelho.
    const calf = {
      x: l.knee.x + (l.ankle.x - l.knee.x) * 0.32,
      y: l.knee.y + (l.ankle.y - l.knee.y) * 0.32,
    };
    limb(ctx, l.knee, 0.034 * s, calf, 0.037 * s);
    limb(ctx, calf, 0.037 * s, l.ankle, 0.018 * s);
    shoe(ctx, l.ankle, l.foot, s);
  };
  arm(phase + 0.5);
  drawLeg(phase + 0.5);
  limb(ctx, chest, 0.074 * s, hip, 0.06 * s);
  limb(ctx, neck, 0.03 * s, chest, 0.05 * s);
  drawLeg(phase);
  arm(phase);
  head(ctx, neck, s, lean, false);
}

/** Dobra o joelho para o pé alcançar o pedal. */
function bend(hip: Pt, foot: Pt, a: number, b: number): Pt {
  const dx = foot.x - hip.x;
  const dy = foot.y - hip.y;
  const d = Math.min(a + b - 0.001, Math.hypot(dx, dy));
  const ang = Math.atan2(dy, dx) - Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  return { x: hip.x + Math.cos(ang) * a, y: hip.y + Math.sin(ang) * a };
}

function cyclist(ctx: CanvasRenderingContext2D, at: Pt, turn: number, s: number) {
  const R = 0.2 * s;
  const y = at.y - R;
  const back = { x: at.x - 0.3 * s, y };
  const front = { x: at.x + 0.31 * s, y };
  const crank = { x: at.x - 0.03 * s, y: y + 0.02 * s };
  const seat = { x: at.x - 0.13 * s, y: y - 0.33 * s };
  const bars = { x: at.x + 0.24 * s, y: y - 0.34 * s };
  const line = (...pts: Pt[]) => {
    ctx.beginPath();
    pts.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.stroke();
  };
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const c of [back, front]) {
    ctx.lineWidth = 0.018 * s;
    ctx.beginPath();
    ctx.arc(c.x, c.y, R, 0, TAU);
    ctx.stroke();
    ctx.lineWidth = Math.max(0.5, 0.0028 * s);
    for (let i = 0; i < 14; i += 1) {
      const a = turn * 2.4 + (i / 14) * TAU;
      line(c, { x: c.x + Math.cos(a) * R, y: c.y + Math.sin(a) * R });
    }
  }
  ctx.lineWidth = 0.02 * s;
  const joint = { x: seat.x + 0.02 * s, y: seat.y + 0.07 * s };
  const stem = { x: at.x + 0.21 * s, y: y - 0.27 * s };
  line(back, crank, stem, joint, crank);
  line(back, joint);
  line(front, stem, { x: bars.x - 0.02 * s, y: bars.y });
  line({ x: bars.x - 0.02 * s, y: bars.y }, { x: bars.x + 0.04 * s, y: bars.y + 0.005 * s });
  line(
    { x: seat.x - 0.045 * s, y: seat.y + 0.01 * s },
    { x: seat.x + 0.05 * s, y: seat.y + 0.012 * s },
  );
  const hip = { x: seat.x, y: seat.y - 0.045 * s };
  const chest = { x: at.x + 0.055 * s, y: hip.y - 0.235 * s };
  const pedal = (a: number) => ({
    x: crank.x + Math.cos(a) * 0.085 * s,
    y: crank.y + Math.sin(a) * 0.085 * s,
  });
  const drawLeg = (a: number) => {
    const foot = pedal(a);
    const ankle = { x: foot.x - 0.035 * s, y: foot.y - 0.045 * s };
    ctx.lineWidth = 0.014 * s;
    line(crank, foot);
    const knee = bend(hip, ankle, 0.225 * s, 0.215 * s);
    limb(ctx, hip, 0.058 * s, knee, 0.034 * s);
    limb(ctx, knee, 0.035 * s, ankle, 0.018 * s);
    shoe(ctx, ankle, -0.12 + Math.sin(a) * 0.12, s);
  };
  drawLeg(turn + Math.PI);
  limb(ctx, hip, 0.062 * s, chest, 0.066 * s);
  const neck = { x: chest.x + 0.05 * s, y: chest.y - 0.045 * s };
  limb(ctx, chest, 0.05 * s, neck, 0.028 * s);
  drawLeg(turn);
  const shoulder = { x: chest.x + 0.02 * s, y: chest.y + 0.01 * s };
  const elbow = { x: shoulder.x + 0.075 * s, y: shoulder.y + 0.135 * s };
  limb(ctx, shoulder, 0.034 * s, elbow, 0.023 * s);
  limb(ctx, elbow, 0.022 * s, bars, 0.017 * s);
  head(ctx, neck, s, 0.22, true);
}

/** Fim de tarde na estrada, em contraluz. Mais minutos na meta, mais ritmo; tocar acelera. */
export function dusk(live: () => Live, who: "run" | "bike"): Scene {
  let dist = 0;
  let phase = 0;
  let boost = 0;
  let pace = 0;
  return {
    down: () => {
      boost = Math.min(1.4, boost + 0.7);
    },
    frame: (ctx, w, h, t, dt) => {
      const { value, color } = live();
      boost = ease(boost, 0, 0.7, dt);
      pace = ease(pace, 0.78 + clamp(value, 0, 1) * 0.42 + boost, 2.5, dt);
      const S = clamp(h * 0.62, 78, 230);
      const ground = h * 0.85;
      // Um ciclo da passada cobre sempre a mesma distância: o pé de apoio não escorrega no chão.
      phase += pace * 1.22 * dt;
      dist += pace * 1.22 * dt * S * 1.45;

      const horizon = h * 0.7;
      const sky = ctx.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, "#0c1428");
      sky.addColorStop(0.42, "#2a2c50");
      sky.addColorStop(0.74, mix("#8a4a58", color, 0.22));
      sky.addColorStop(1, mix("#f2a45f", color, 0.25));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, horizon + 1);
      const sun = { x: w * 0.72, y: horizon - h * 0.05 };
      const halo = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, Math.max(w, h) * 0.55);
      halo.addColorStop(0, "rgba(255,232,190,.95)");
      halo.addColorStop(0.07, "rgba(255,205,140,.62)");
      halo.addColorStop(0.3, "rgba(255,160,100,.2)");
      halo.addColorStop(1, "rgba(255,150,100,0)");
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);
      ctx.beginPath();
      ctx.arc(sun.x, sun.y, clamp(h * 0.065, 8, 24), 0, TAU);
      ctx.fillStyle = "#fff1d6";
      ctx.fill();

      const land = (
        seed: number,
        k: number,
        base: number,
        amp: number,
        freq: number,
        fill: string,
      ) => {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w + 5; x += 5)
          ctx.lineTo(x, h * base - fbm((x + dist * k) / freq + seed, seed, 4) * amp * h);
        ctx.lineTo(w + 5, h);
        ctx.fillStyle = fill;
        ctx.fill();
      };
      land(2, 0.02, 0.76, 0.24, 190, mix("#7b4a5c", color, 0.18));
      land(7, 0.06, 0.79, 0.17, 120, "#4a3148");
      // Copas ao longe: relevo de alta frequência, como uma linha de mata.
      land(13, 0.16, 0.83, 0.15, 26, "#291f33");

      const road = ctx.createLinearGradient(0, ground - h * 0.045, 0, h);
      road.addColorStop(0, "#4a3a46");
      road.addColorStop(0.25, "#2a2431");
      road.addColorStop(1, "#14131d");
      ctx.fillStyle = road;
      ctx.fillRect(0, ground - h * 0.045, w, h);
      ctx.fillStyle = "rgba(255,205,160,.16)";
      ctx.fillRect(0, ground - h * 0.045, w, 1);
      ctx.fillStyle = "rgba(255,226,200,.32)";
      const gap = S * 1.1;
      for (let x = -(dist % gap); x < w; x += gap) ctx.fillRect(x, h * 0.945, gap * 0.42, 2);

      // Sombra comprida, do lado oposto ao sol.
      const at = { x: w * 0.56, y: ground };
      const long = ctx.createLinearGradient(at.x + S * 0.12, 0, at.x - S * 0.95, 0);
      long.addColorStop(0, "rgba(6,6,14,.55)");
      long.addColorStop(1, "rgba(6,6,14,0)");
      ctx.beginPath();
      ctx.ellipse(at.x - S * 0.38, ground + 2, S * 0.56, Math.max(2, S * 0.022), 0, 0, TAU);
      ctx.fillStyle = long;
      ctx.fill();

      const body = (dx: number, dy: number, paint: string) => {
        ctx.fillStyle = paint;
        ctx.strokeStyle = paint;
        const p = { x: at.x + dx, y: at.y + dy };
        if (who === "bike") cyclist(ctx, p, phase * TAU * 0.8, S);
        else runner(ctx, p, phase, S);
      };
      // Luz do sol na borda do corpo e a silhueta por cima.
      body(S * 0.008, -S * 0.004, "#ffbf86");
      body(0, 0, "#0d0d17");

      // Capim perto da câmera: passa mais rápido e dá velocidade.
      ctx.strokeStyle = "#08080f";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      const step = 9;
      const shift = dist * 1.55;
      for (let i = Math.floor(shift / step); i * step - shift < w + 12; i += 1) {
        const n = fbm(i * 0.31, 4.2, 3);
        const tall = Math.max(0, n - 0.4) * h * 0.42;
        if (tall < 2) continue;
        const x = i * step - shift;
        ctx.moveTo(x, h);
        ctx.quadraticCurveTo(
          x - 1,
          h - tall * 0.6,
          x - 5 - pace * 2 + Math.sin(t * 3 + i) * 1.5,
          h - tall,
        );
      }
      ctx.stroke();
    },
  };
}

/** Amanhecer na serra: quem caminha está na altura do progresso, e a bandeira marca a meta. */
export function summit(live: () => Live): Scene {
  let pos = 0;
  let phase = 0.62;
  let walk = 0;
  return {
    down: () => {
      walk = 1.6;
    },
    frame: (ctx, w, h, t, dt) => {
      const { value, color } = live();
      const goal = clamp(value, 0, 1);
      const before = pos;
      pos = ease(pos, goal, 0.9, dt);
      walk = Math.max(0, walk - dt);
      const moving = Math.min(1, Math.abs(pos - before) / Math.max(dt, 0.001) / 0.08);
      phase += dt * (moving * 0.9 + (walk > 0 ? 0.9 : 0));

      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.8);
      sky.addColorStop(0, "#16233f");
      sky.addColorStop(0.55, mix("#5b6d92", color, 0.18));
      sky.addColorStop(1, mix("#f0c49a", color, 0.18));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      const sun = ctx.createRadialGradient(w * 0.3, h * 0.6, 0, w * 0.3, h * 0.6, w * 0.6);
      sun.addColorStop(0, "rgba(255,238,205,.75)");
      sun.addColorStop(0.2, "rgba(255,214,160,.28)");
      sun.addColorStop(1, "rgba(255,200,150,0)");
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, h);
      const range = (seed: number, base: number, amp: number, freq: number, fill: string) => {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w + 4; x += 4)
          ctx.lineTo(x, h * base - Math.abs(fbm(x / freq + seed, seed, 6) - 0.2) * amp * h);
        ctx.lineTo(w + 4, h);
        ctx.fillStyle = fill;
        ctx.fill();
      };
      range(5, 0.92, 0.85, 210, mix("#93a0ba", color, 0.12));
      range(9, 1, 0.75, 150, mix("#5a6885", color, 0.1));

      const at = (k: number): Pt => ({
        x: w * (0.1 + 0.76 * k),
        y: h * (0.9 - 0.42 * k ** 1.35) - (fbm(k * 7 + 3, 1.5, 4) - 0.47) * h * 0.06,
      });
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, at(0).y + h * 0.02);
      for (let k = 0; k <= 1.001; k += 0.02) ctx.lineTo(at(k).x, at(k).y);
      for (let x = at(1).x; x <= w + 4; x += 4)
        ctx.lineTo(x, at(1).y + (x - at(1).x) * 0.55 + (fbm(x / 30, 2.2, 4) - 0.47) * h * 0.06);
      ctx.lineTo(w + 4, h);
      const rock = ctx.createLinearGradient(0, h * 0.45, 0, h);
      rock.addColorStop(0, "#20293d");
      rock.addColorStop(1, "#0b101c");
      ctx.fillStyle = rock;
      ctx.fill();

      const S = clamp(h * 0.3, 34, 96);
      const top = at(1);
      const pole = S * 0.8;
      ctx.strokeStyle = "#e6eaf2";
      ctx.lineWidth = Math.max(1.2, S * 0.022);
      ctx.beginPath();
      ctx.moveTo(top.x, top.y + 2);
      ctx.lineTo(top.x, top.y - pole);
      ctx.stroke();
      ctx.beginPath();
      const L = S * 0.46;
      const wave = (k: number) => Math.sin(t * 3.4 - k * 5) * S * 0.035 * k;
      ctx.moveTo(top.x, top.y - pole);
      for (let k = 0; k <= 1.001; k += 0.1) ctx.lineTo(top.x + L * k, top.y - pole + wave(k));
      for (let k = 1; k >= -0.001; k -= 0.1)
        ctx.lineTo(top.x + L * k, top.y - pole + S * 0.27 + wave(k));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();

      const me = at(pos * 0.94);
      ctx.fillStyle = "#ffdcb0";
      hiker(ctx, { x: me.x - S * 0.008, y: me.y + S * 0.01 }, phase, S);
      ctx.fillStyle = "#0b0f1a";
      hiker(ctx, { x: me.x, y: me.y + S * 0.012 }, phase, S);
    },
  };
}

/** Caminhada com mochila e bastão: passada curta, sempre com um pé no chão. */
function hiker(ctx: CanvasRenderingContext2D, at: Pt, phase: number, s: number) {
  const pose = (ph: number) => {
    const a = ph * TAU;
    const thigh = Math.sin(a) * 24 * RAD + 5 * RAD;
    const knee = (8 + Math.max(0, Math.cos(a)) * 46) * RAD;
    return { thigh, knee };
  };
  const foot = (ph: number) => {
    const p = pose(ph);
    return THIGH * Math.cos(p.thigh) + SHANK * Math.cos(p.thigh - p.knee) + 0.045;
  };
  const hip = { x: at.x, y: at.y - Math.max(foot(phase), foot(phase + 0.5)) * s };
  const lean = 10 * RAD;
  const chest = reach(hip, -0.27 * s, -lean);
  const neck = reach(hip, -0.335 * s, -lean);
  const drawLeg = (ph: number) => {
    const p = pose(ph);
    const knee = reach(hip, THIGH * s, p.thigh);
    const ankle = reach(knee, SHANK * s, p.thigh - p.knee);
    limb(ctx, hip, 0.062 * s, knee, 0.038 * s);
    limb(ctx, knee, 0.038 * s, ankle, 0.024 * s);
    shoe(ctx, ankle, (p.thigh - p.knee) * 0.6, s * 1.05);
  };
  drawLeg(phase + 0.5);
  limb(ctx, chest, 0.076 * s, hip, 0.062 * s);
  limb(ctx, neck, 0.03 * s, chest, 0.05 * s);
  const pack = reach(hip, -0.2 * s, -lean);
  ctx.save();
  ctx.translate(pack.x - 0.1 * s, pack.y);
  ctx.rotate(lean);
  ctx.beginPath();
  ctx.roundRect(-0.07 * s, -0.13 * s, 0.13 * s, 0.24 * s, 0.045 * s);
  ctx.fill();
  ctx.restore();
  drawLeg(phase);
  const elbow = reach(chest, 0.16 * s, 12 * RAD + Math.sin(phase * TAU) * 12 * RAD);
  const hand = reach(elbow, 0.15 * s, 82 * RAD);
  limb(ctx, chest, 0.034 * s, elbow, 0.024 * s);
  limb(ctx, elbow, 0.024 * s, hand, 0.018 * s);
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = Math.max(1, 0.016 * s);
  ctx.beginPath();
  ctx.moveTo(hand.x + 0.01 * s, hand.y - 0.05 * s);
  ctx.lineTo(hand.x + 0.07 * s, at.y - 0.02 * s);
  ctx.stroke();
  head(ctx, neck, s, lean, false);
}
