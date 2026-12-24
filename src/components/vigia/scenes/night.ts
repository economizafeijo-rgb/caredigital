import type { Live, Pt, Scene } from "../LiveScene";
import { fbm, mix, noise } from "./noise";

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (from: number, to: number, speed: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-speed * dt));

function sheet(w: number, h: number) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  return el;
}

/** Lua iluminada de lado, com mares, crateras e borda escurecida. Calculada uma vez por página. */
let moonArt: HTMLCanvasElement | null = null;
function moon() {
  if (moonArt) return moonArt;
  const S = 260;
  const el = sheet(S, S);
  const ctx = el.getContext("2d");
  if (!ctx) return el;
  const img = ctx.createImageData(S, S);
  const craters = Array.from({ length: 46 }, (_, i) => ({
    x: noise(i * 3.7, 1.3) * 2 - 1,
    y: noise(i * 5.1, 8.9) * 2 - 1,
    r: 0.02 + noise(i * 2.3, 4.4) ** 3 * 0.16,
  }));
  const light = [-0.55, -0.42, 0.72];
  for (let py = 0; py < S; py += 1)
    for (let px = 0; px < S; px += 1) {
      const x = ((px + 0.5) / S) * 2 - 1;
      const y = ((py + 0.5) / S) * 2 - 1;
      const d2 = x * x + y * y;
      if (d2 > 1) continue;
      const z = Math.sqrt(1 - d2);
      const seas = clamp((fbm(x * 1.7 + 5.2, y * 1.7 + 2.1, 4) - 0.44) * 4.2, 0, 1);
      let tone = 0.93 - seas * 0.34 + (fbm(x * 9 + 20, y * 9, 4) - 0.47) * 0.3;
      for (const c of craters) {
        const dx = x - c.x;
        const dy = y - c.y;
        const q = Math.sqrt(dx * dx + dy * dy) / c.r;
        if (q > 1.35) continue;
        // Fundo escuro do lado da luz e borda clara do lado oposto.
        const side = (dx * light[0] + dy * light[1]) / c.r;
        if (q < 1) tone -= side * 0.22 * q + 0.05;
        else tone += (1.35 - q) * 0.3;
      }
      const lit = clamp(x * light[0] + y * light[1] + z * light[2], 0, 1);
      const shade = 0.035 + lit ** 0.72;
      const v = clamp(tone * shade * 1.12, 0, 1);
      const i = (py * S + px) * 4;
      img.data[i] = 255 * Math.min(1, v * 1.0);
      img.data[i + 1] = 250 * Math.min(1, v * 0.985);
      img.data[i + 2] = 236 * Math.min(1, v * 0.97);
      img.data[i + 3] = 255 * clamp((1 - Math.sqrt(d2)) * S * 0.5, 0, 1);
    }
  ctx.putImageData(img, 0, 0);
  moonArt = el;
  return el;
}

/** Faixa de nuvens altas que emenda nela mesma. */
let cloudArt: HTMLCanvasElement | null = null;
function clouds() {
  if (cloudArt) return cloudArt;
  const W = 640;
  const H = 150;
  const el = sheet(W, H);
  const ctx = el.getContext("2d");
  if (!ctx) return el;
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const n = fbm((x / W) * 5, (y / H) * 3.4, 5, 5);
      const edge = Math.sin((y / H) * Math.PI);
      const a = clamp((n - 0.47) * 3.4, 0, 1) * edge;
      const i = (y * W + x) * 4;
      img.data[i] = 176;
      img.data[i + 1] = 190;
      img.data[i + 2] = 222;
      img.data[i + 3] = a * 150;
    }
  ctx.putImageData(img, 0, 0);
  cloudArt = el;
  return el;
}

/** Noite no lago: a lua sobe conforme a meta de sono se completa. Tocar solta uma estrela cadente. */
export function night(live: () => Live): Scene {
  const stars = Array.from({ length: 170 }, (_, i) => ({
    x: noise(i * 7.31, 0.5),
    y: noise(i * 3.17, 9.5) ** 1.3,
    r: 0.35 + noise(i * 1.9, 3.3) ** 5 * 1.5,
    p: noise(i * 2.7, 6.1) * TAU,
    warm: i % 7 === 0,
  }));
  const pines = Array.from({ length: 34 }, (_, i) => ({
    x: (i + noise(i * 4.1, 2.2) * 0.9) / 34,
    s: 0.45 + noise(i * 2.9, 7.7) * 0.75,
  })).filter((p) => p.x < 0.3 || p.x > 0.74);
  const comets: { x: number; y: number; life: number }[] = [];
  let tilt: Pt = { x: 0, y: 0 };
  let aim: Pt = { x: 0, y: 0 };
  let size = { w: 1, h: 1 };
  let pos = 0;
  return {
    down: (p) => comets.push({ x: p.x, y: Math.min(p.y, size.h * 0.4), life: 1 }),
    move: (p) => {
      aim = { x: p.x / size.w - 0.5, y: p.y / size.h - 0.5 };
    },
    up: () => {
      aim = { x: 0, y: 0 };
    },
    frame: (ctx, w, h, t, dt) => {
      size = { w, h };
      const { value, color } = live();
      tilt = { x: ease(tilt.x, aim.x, 3, dt), y: ease(tilt.y, aim.y, 3, dt) };
      pos = ease(pos, clamp(value, 0, 1), 1.4, dt);
      const shore = h * 0.8;

      const sky = ctx.createLinearGradient(0, 0, 0, shore);
      sky.addColorStop(0, mix("#04070f", color, 0.05));
      sky.addColorStop(0.55, mix("#0b1430", color, 0.12));
      sky.addColorStop(1, mix("#2b3a66", color, 0.3));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, shore + 1);

      for (const s of stars) {
        const x = s.x * w - tilt.x * 10 * s.r;
        const y = s.y * shore * 0.86 - tilt.y * 6 * s.r;
        const a = (0.45 + 0.35 * Math.sin(t * (0.7 + s.r) + s.p)) * (1 - (y / shore) * 0.75);
        ctx.beginPath();
        ctx.arc(x, y, s.r, 0, TAU);
        ctx.fillStyle = s.warm ? `rgba(255,226,196,${a})` : `rgba(222,232,255,${a})`;
        ctx.fill();
      }

      const R = clamp(Math.min(h * 0.17, w * 0.13), 18, 62);
      const m = {
        x: w * (0.8 - pos * 0.08) - tilt.x * 12,
        y: shore * (0.66 - pos * 0.3) - tilt.y * 8,
      };
      const glow = (r: number, a: number) => {
        const g = ctx.createRadialGradient(m.x, m.y, R * 0.9, m.x, m.y, r);
        g.addColorStop(0, `rgba(214,224,255,${a})`);
        g.addColorStop(0.35, `rgba(188,204,255,${a * 0.32})`);
        g.addColorStop(1, "rgba(170,190,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, shore);
      };
      glow(R * 6.5, 0.2);
      glow(R * 2.1, 0.34);
      ctx.drawImage(moon(), m.x - R, m.y - R, R * 2, R * 2);

      const cw = Math.max(w * 1.25, 520);
      const drift = (t * 5 + tilt.x * 24) % cw;
      ctx.globalAlpha = 0.5;
      for (let x = -drift; x < w; x += cw)
        ctx.drawImage(clouds(), x, h * 0.16 - tilt.y * 8, cw, h * 0.46);
      ctx.globalAlpha = 1;

      // Serras: quanto mais longe, mais claras pela névoa.
      const ridge = (seed: number, base: number, amp: number, freq: number, shift: number) => {
        ctx.beginPath();
        ctx.moveTo(0, shore + 1);
        for (let x = 0; x <= w + 6; x += 6)
          ctx.lineTo(x, shore * base - fbm((x + shift) / freq + seed, seed, 5) * amp * h);
        ctx.lineTo(w + 6, shore + 1);
        ctx.closePath();
      };
      const slope = (top: string, foot: string) => {
        const g = ctx.createLinearGradient(0, shore * 0.6, 0, shore);
        g.addColorStop(0, top);
        g.addColorStop(1, foot);
        ctx.fillStyle = g;
        ctx.fill();
      };
      ridge(3, 1.02, 0.34, 210, tilt.x * 10);
      slope(mix("#22305a", color, 0.18), mix("#33436f", color, 0.28));
      ridge(11, 1.04, 0.24, 130, tilt.x * 20);
      slope(mix("#121b38", color, 0.1), mix("#212d52", color, 0.2));

      // Lago: céu refletido e o caminho de luz embaixo da lua.
      const lake = ctx.createLinearGradient(0, shore, 0, h);
      lake.addColorStop(0, mix("#26345e", color, 0.24));
      lake.addColorStop(1, mix("#060a16", color, 0.05));
      ctx.fillStyle = lake;
      ctx.fillRect(0, shore, w, h - shore);
      const rows = Math.max(8, Math.floor((h - shore) / 3.2));
      for (let i = 0; i < rows; i += 1) {
        const k = i / rows;
        const y = shore + 1.5 + k * (h - shore);
        const wobble = Math.sin(t * 1.3 + i * 1.7) + Math.sin(t * 0.8 + i * 0.6);
        const half = R * (0.35 + k * 0.75) * (0.62 + 0.24 * wobble);
        if (half <= 0) continue;
        const cx = m.x + Math.sin(t * 0.9 + i * 2.1) * (1 + k * 5);
        const g = ctx.createLinearGradient(cx - half, 0, cx + half, 0);
        g.addColorStop(0, "rgba(232,236,255,0)");
        g.addColorStop(
          0.5,
          `rgba(236,238,250,${(0.5 - k * 0.28) * (0.75 + 0.25 * Math.sin(t * 2 + i))})`,
        );
        g.addColorStop(1, "rgba(232,236,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(cx - half, y, half * 2, 1.3 + k * 1.3);
      }

      // Margem com pinheiros nas pontas, em contraluz.
      ctx.fillStyle = "#050812";
      for (const p of pines) {
        const H = h * 0.2 * p.s;
        const x = p.x * w - tilt.x * 28;
        const foot = shore + h * 0.015;
        ctx.beginPath();
        ctx.moveTo(x, foot - H);
        const tiers = 6;
        for (let i = 1; i <= tiers; i += 1) {
          const y = foot - H + (H * i) / tiers;
          ctx.lineTo(x + (H * 0.2 * i) / tiers, y);
          ctx.lineTo(x + (H * 0.1 * i) / tiers, y - H * 0.025);
        }
        for (let i = tiers; i >= 1; i -= 1) {
          const y = foot - H + (H * i) / tiers;
          ctx.lineTo(x - (H * 0.1 * i) / tiers, y - H * 0.025);
          ctx.lineTo(x - (H * 0.2 * i) / tiers, y);
        }
        ctx.closePath();
        ctx.fill();
      }
      for (const [from, to] of [
        [-0.05, 0.36],
        [0.7, 1.05],
      ]) {
        ctx.beginPath();
        ctx.ellipse(
          ((from + to) / 2) * w - tilt.x * 28,
          shore + h * 0.02,
          ((to - from) / 2) * w,
          h * 0.018,
          0,
          0,
          TAU,
        );
        ctx.fill();
      }

      for (let i = comets.length - 1; i >= 0; i -= 1) {
        const c = comets[i];
        c.life -= dt * 1.3;
        if (c.life <= 0) {
          comets.splice(i, 1);
          continue;
        }
        c.x += 520 * dt;
        c.y += 190 * dt;
        const trail = ctx.createLinearGradient(c.x, c.y, c.x - 130, c.y - 47);
        trail.addColorStop(0, `rgba(255,255,255,${c.life})`);
        trail.addColorStop(1, "rgba(255,255,255,0)");
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(c.x - 130, c.y - 47);
        ctx.strokeStyle = trail;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    },
  };
}
