import type { Live, Scene } from "../LiveScene";
import { fbm } from "./noise";

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (from: number, to: number, speed: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-speed * dt));

const COLS = 72;
const ROWS = 96;
/** Do carvão ao branco: a cor do fogo segue a temperatura. */
const RAMP = Array.from({ length: 256 }, (_, i) => {
  const k = i / 255;
  return [
    255 * clamp(k * 2.5, 0, 1),
    255 * clamp((k - 0.24) * 1.75, 0, 0.95),
    255 * clamp((k - 0.66) * 2.1, 0, 0.78),
    255 * clamp(k * 2.8 - 0.12, 0, 1),
  ];
});

/** Fogo de verdade: um campo de calor em turbulência que sobe. A sequência de dias dá a altura. */
export function flame(live: () => Live): Scene {
  let sheet: HTMLCanvasElement | null = null;
  let img: ImageData | null = null;
  let grow = 0;
  let puff = 0;
  let lean = 0;
  let aim = 0;
  let width = 1;
  let clock = 0;
  let due = 0;
  const sparks: { x: number; y: number; vx: number; vy: number; life: number; r: number }[] = [];
  const spit = (x: number, y: number, n: number, force: number) => {
    for (let i = 0; i < n; i += 1)
      sparks.push({
        x: x + (Math.random() - 0.5) * 24,
        y,
        vx: (Math.random() - 0.5) * 90 * force,
        vy: (-60 - Math.random() * 110) * force,
        life: 1,
        r: 0.7 + Math.random() * 1.1,
      });
  };
  return {
    down: (p) => {
      puff = 1;
      spit(p.x, p.y, 18, 1.2);
    },
    move: (p) => {
      aim = clamp((p.x - width * 0.6) / width, -0.5, 0.5);
    },
    up: () => {
      aim = 0;
    },
    frame: (ctx, w, h, t, dt) => {
      width = w;
      if (!sheet) {
        sheet = document.createElement("canvas");
        sheet.width = COLS;
        sheet.height = ROWS;
      }
      const small = sheet.getContext("2d");
      if (!small) return;
      img ??= small.createImageData(COLS, ROWS);
      const { value, empty } = live();
      grow = ease(grow, empty ? 0.4 : 0.6 + clamp(value, 0, 1) * 0.4, 2, dt);
      puff = ease(puff, 0, 2.4, dt);
      lean = ease(lean, aim, 4, dt);
      clock += dt * (1 + puff * 0.8);

      const tall = grow * (1 + puff * 0.12);
      for (let j = 0; j < ROWS; j += 1) {
        const up = 1 - (j + 0.5) / ROWS;
        const k = up / tall;
        for (let i = 0; i < COLS; i += 1) {
          const sway =
            (fbm(up * 2.6 - clock * 1.5, 7.7, 3) - 0.44) * up * 0.9 + lean * up * up * 0.9;
          const x = ((i + 0.5) / COLS) * 2 - 1 - sway;
          // Larga embaixo, fina na ponta; a turbulência rasga as bordas.
          const half = 0.7 * Math.sqrt(clamp(k * 7 + 0.12, 0, 1)) * clamp(1 - k, 0, 1) ** 0.72;
          const n = fbm(x * 2.8 + 9, up * 3.2 - clock * 2.3, 4) - 0.47;
          const heat =
            (1 - Math.abs(x) / Math.max(0.02, half)) * (1.12 - k * 0.72) + n * (0.7 + k * 1.7);
          const c = RAMP[Math.round(clamp(heat, 0, 1) * 255)];
          const o = (j * COLS + i) * 4;
          img.data[o] = c[0];
          img.data[o + 1] = c[1];
          img.data[o + 2] = c[2];
          img.data[o + 3] = c[3] * clamp((1.04 - k) * 5, 0, 1) * clamp(up * 16, 0, 1);
        }
      }
      small.putImageData(img, 0, 0);

      const x = w * 0.6;
      const H = h * 0.9;
      const W = H * 0.82;
      const floor = h * 0.95;
      const flicker = 0.3 + fbm(clock * 4, 1.1, 2) * 0.14;
      const glow = ctx.createRadialGradient(x, floor - H * 0.3, 0, x, floor - H * 0.3, H * 1.1);
      glow.addColorStop(0, `rgba(255,128,40,${flicker})`);
      glow.addColorStop(1, "rgba(255,110,30,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(sheet, x - W / 2, floor - H, W, H);
      due -= dt;
      if (due <= 0) {
        due = 0.14;
        spit(x, floor - H * tall * 0.55, 1, 0.8);
      }
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i];
        s.life -= dt * 0.75;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        s.vx += Math.sin(t * 6 + i) * 80 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fillStyle = `rgba(255,${Math.round(130 + 90 * s.life)},70,${s.life})`;
        ctx.fill();
      }
      ctx.restore();
    },
  };
}
