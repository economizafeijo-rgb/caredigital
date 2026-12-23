import { useEffect } from "react";

type State = {
  layer: HTMLElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  z: number;
  tz: number;
};

/**
 * Fotos com profundidade: dentro de um `[data-depth]`, a imagem marcada com `[data-depth-layer]`
 * acompanha o mouse ou o dedo com uma mola e volta sozinha. Um só ouvinte serve à página inteira.
 */
export function DepthMotion() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const active = new Map<Element, State>();
    let hovered: Element | null = null;
    let raf = 0;
    let prev = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.032, (now - prev) / 1000 || 0.016);
      prev = now;
      for (const [host, s] of active) {
        s.vx += ((s.tx - s.x) * 120 - s.vx * 15) * dt;
        s.vy += ((s.ty - s.y) * 120 - s.vy * 15) * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += (s.tz - s.z) * Math.min(1, dt * 9);
        const still = Math.abs(s.x) + Math.abs(s.y) + Math.abs(s.vx) + Math.abs(s.vy) < 0.06;
        if (!s.tz && still && s.z < 0.002) {
          s.layer.style.transform = "";
          active.delete(host);
        } else s.layer.style.transform = `translate3d(${s.x}px,${s.y}px,0) scale(${1 + s.z})`;
      }
      raf = active.size ? requestAnimationFrame(frame) : 0;
    };
    const leave = () => {
      const s = hovered && active.get(hovered);
      if (s) s.tx = s.ty = s.tz = 0;
      hovered = null;
    };
    const move = (e: PointerEvent) => {
      const host = (e.target as Element | null)?.closest?.("[data-depth]") ?? null;
      if (host !== hovered) leave();
      if (!host) return;
      hovered = host;
      let s = active.get(host);
      if (!s) {
        const layer = host.querySelector<HTMLElement>("[data-depth-layer]");
        if (!layer) return;
        s = { layer, x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, z: 0, tz: 0 };
        active.set(host, s);
      }
      const r = host.getBoundingClientRect();
      const f = s.layer.getBoundingClientRect();
      // O deslocamento nunca passa da sobra criada pela ampliação: a borda da foto não aparece.
      const zoom = 0.09;
      const reach = Math.min(f.width, f.height) * (zoom / 2) * 0.9;
      s.tx = -(((e.clientX - r.left) / r.width) * 2 - 1) * reach;
      s.ty = -(((e.clientY - r.top) / r.height) * 2 - 1) * reach;
      s.tz = zoom;
      if (!raf) {
        prev = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    const end = (e: PointerEvent) => e.pointerType !== "mouse" && leave();
    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerdown", move, { passive: true });
    document.addEventListener("pointerup", end);
    document.addEventListener("pointercancel", leave);
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerdown", move);
      document.removeEventListener("pointerup", end);
      document.removeEventListener("pointercancel", leave);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, []);
  return null;
}
