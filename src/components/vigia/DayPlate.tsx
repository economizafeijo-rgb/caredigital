import { useEffect, useId, useMemo, useRef } from "react";
import { foodPhoto } from "@/lib/food-photo";
import type { PlateSlice } from "@/lib/day-plate";
import { place, settle, step, type Piece } from "@/lib/plate-physics";
import { foodVisual } from "./FoodArt";

/** Raio em que cada porção é desenhada; o tamanho real vem da escala. */
const ART = 50;
const RIM = 125.5;

/** Louça branca vista de cima, centrada em (0,0) com raio 138. */
export function Crockery({ uid }: { uid: string }) {
  return (
    <>
      <defs>
        <radialGradient id={`${uid}rim`} cx="38%" cy="30%" r="80%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".62" stopColor="#eceff1" />
          <stop offset="1" stopColor="#b9c1c7" />
        </radialGradient>
        <radialGradient id={`${uid}well`} cx="50%" cy="46%" r="54%">
          <stop offset="0" stopColor="#fbfcfc" />
          <stop offset=".86" stopColor="#eef1f3" />
          <stop offset="1" stopColor="#ccd3d8" />
        </radialGradient>
        <filter id={`${uid}drop`} x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="9" stdDeviation="9" floodColor="#000" floodOpacity=".45" />
        </filter>
      </defs>
      <circle r="138" fill={`url(#${uid}rim)`} filter={`url(#${uid}drop)`} />
      <circle r="136.5" fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="1.5" />
      <circle r="113" fill={`url(#${uid}well)`} stroke="#c3cbd0" strokeWidth="1" />
    </>
  );
}

/** Trecho do anel da borda, de 0 a 1 a partir do alto. */
function arc(from: number, to: number) {
  const p = (t: number) => {
    const a = t * Math.PI * 2 - Math.PI / 2;
    return `${(Math.cos(a) * RIM).toFixed(2)},${(Math.sin(a) * RIM).toFixed(2)}`;
  };
  const end = Math.min(to, from + 0.9999);
  return `M${p(from)}A${RIM},${RIM} 0 ${end - from > 0.5 ? 1 : 0} 1 ${p(end)}`;
}
/** Cantos livres em volta do prato, onde ficam os copos. */
const SPOTS = [
  [117, -117],
  [-117, -117],
  [117, 117],
  [-117, 117],
];
const CUP = 31;
export type PlateCup = {
  id: string;
  name: string;
  /** "300 ml · 135 kcal" */
  note: string;
  /** Trecho da borda do prato, quando a bebida soma no nutriente escolhido. */
  from: number;
  to: number;
};
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/**
 * Prato do dia visto de cima: cada alimento é uma porção, do tamanho do que ele somou.
 * As porções se arrastam e se empurram; arrastar a louça gira o prato. A borda é a meta:
 * cada trecho colorido é um alimento e a louça à mostra é o que falta.
 */
export function DayPlate({
  slices,
  active,
  onActive,
  describe,
  note,
  label,
  rest = [],
  cups = [],
  cup = null,
  onCup,
}: {
  slices: PlateSlice[];
  active: string | null;
  onActive: (id: string | null) => void;
  describe: (s: PlateSlice) => string;
  /** Valor curto mostrado na etiqueta da porção escolhida. */
  note?: (s: PlateSlice) => string;
  label: string;
  /** Trechos da borda ocupados pelas outras refeições do dia. */
  rest?: { from: number; to: number }[];
  /** Bebidas da refeição, servidas ao lado do prato. */
  cups?: PlateCup[];
  cup?: string | null;
  onCup?: (id: string | null) => void;
}) {
  const uid = useId().replace(/:/g, "");
  const svg = useRef<SVGSVGElement>(null);
  const nodes = useRef(new Map<string, SVGGElement>());
  const pieces = useRef<Piece[]>([]);
  const tag = useRef<SVGGElement>(null);
  const picked = useRef(active);
  picked.current = active;
  const wake = useRef(() => {});
  const hold = useRef<{
    id: string | null;
    x: number;
    y: number;
    moved: number;
    at: number;
    vx: number;
    vy: number;
  } | null>(null);
  const spin = useRef(0);

  const shape = slices.map((s) => `${s.id}:${(s.part ?? s.to - s.from).toFixed(4)}`).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sizes = useMemo(
    () => slices.map((s) => ({ id: s.id, part: s.part ?? s.to - s.from })),
    [shape],
  );

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    pieces.current = place(sizes, pieces.current);
    if (calm) settle(pieces.current);
    const paint = () => {
      for (const p of pieces.current) {
        const on = picked.current === p.id;
        const k = (p.shown / ART) * (on ? 1.08 : 1);
        // Pelo estilo, e não pelo atributo: o efeito global de toque nos botões tiraria a porção do lugar.
        const el = nodes.current.get(p.id);
        if (el)
          el.style.transform = `translate(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px) scale(${k.toFixed(4)})`;
        if (on && tag.current) {
          const y = p.y - p.shown - 24 < -128 ? p.y + p.shown + 20 : p.y - p.shown - 20;
          const x = Math.max(-78, Math.min(78, p.x));
          tag.current.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
        }
      }
    };
    let raf = 0;
    let before = 0;
    const loop = (now: number) => {
      raf = 0;
      const dt = Math.min(0.032, before ? (now - before) / 1000 : 0.016);
      before = now;
      const h = hold.current;
      const busy = step(pieces.current, dt, {
        held: h?.id ? { id: h.id, x: h.x, y: h.y } : null,
        spin: spin.current,
      });
      if (!h || h.id) spin.current *= Math.exp(-2.4 * dt);
      paint();
      if (busy || h || Math.abs(spin.current) > 0.02) raf = requestAnimationFrame(loop);
    };
    wake.current = () => {
      if (calm) {
        settle(pieces.current);
        paint();
        return;
      }
      if (!raf) {
        before = 0;
        raf = requestAnimationFrame(loop);
      }
    };
    wake.current();
    paint();
    return () => cancelAnimationFrame(raf);
  }, [sizes]);
  useEffect(() => wake.current(), [active]);

  const at = (e: { clientX: number; clientY: number }) => {
    const box = svg.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - box.left) / box.width) * 300 - 150,
      y: ((e.clientY - box.top) / box.height) * 300 - 150,
    };
  };
  const down = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button) return;
    const id = (e.target as Element).closest("[data-piece]")?.getAttribute("data-piece") ?? null;
    // Com o dedo, a louça deixa a página rolar; só as porções se arrastam.
    if (!id && e.pointerType !== "mouse") return;
    const p = at(e);
    hold.current = { id, ...p, moved: 0, at: e.timeStamp, vx: 0, vy: 0 };
    spin.current = 0;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    wake.current();
  };
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const h = hold.current;
    if (!h) return;
    const p = at(e);
    const dt = Math.max(0.008, (e.timeStamp - h.at) / 1000);
    if (h.id) {
      h.vx = (p.x - h.x) / dt;
      h.vy = (p.y - h.y) / dt;
    } else {
      let turn = Math.atan2(p.y, p.x) - Math.atan2(h.y, h.x);
      if (turn > Math.PI) turn -= Math.PI * 2;
      if (turn < -Math.PI) turn += Math.PI * 2;
      spin.current = Math.max(-9, Math.min(9, turn / dt));
    }
    h.moved += Math.hypot(p.x - h.x, p.y - h.y);
    Object.assign(h, p, { at: e.timeStamp });
    wake.current();
  };
  const up = (e: React.PointerEvent<SVGSVGElement>) => {
    const h = hold.current;
    if (!h) return;
    hold.current = null;
    if (h.id && h.moved < 6) {
      onActive(active === h.id && e.pointerType !== "mouse" ? null : h.id);
      navigator.vibrate?.(6);
    } else if (h.id) {
      const p = pieces.current.find((x) => x.id === h.id);
      const k = Math.min(1, 420 / Math.max(1, Math.hypot(h.vx, h.vy)));
      if (p && e.timeStamp - h.at < 90) {
        p.vx = h.vx * k;
        p.vy = h.vy * k;
      }
    } else if (h.moved < 6) onActive(null);
    wake.current();
  };
  const chosen = slices.find((s) => s.id === active);
  const nameOf = (s: PlateSlice) =>
    s.items.length > 1 ? `Outros ${s.items.length}` : s.items[0].name;
  const text = chosen && [cut(nameOf(chosen), 24), note?.(chosen)].filter(Boolean).join(" · ");

  return (
    <svg
      ref={svg}
      viewBox="-150 -150 300 300"
      role="group"
      aria-label={label}
      className="nv-plate"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => (hold.current = null)}
    >
      <Crockery uid={uid} />
      <defs>
        <clipPath id={`${uid}round`}>
          <circle r={ART - 2.5} />
        </clipPath>
        <radialGradient id={`${uid}light`} cx="32%" cy="24%" r="88%">
          <stop offset="0" stopColor="#fff" stopOpacity=".34" />
          <stop offset=".42" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".34" />
        </radialGradient>
        <radialGradient id={`${uid}shade`}>
          <stop offset=".72" stopColor="#1c1206" stopOpacity=".42" />
          <stop offset="1" stopColor="#1c1206" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}bowl`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#c4ccd1" />
        </linearGradient>
      </defs>
      <circle r={RIM} fill="none" stroke="#0f172a" strokeOpacity=".09" strokeWidth="7" />
      {rest.map((r, i) => (
        <path
          key={i}
          d={arc(r.from + 0.002, Math.max(r.from + 0.004, r.to - 0.002))}
          fill="none"
          stroke="#64748b"
          strokeOpacity=".55"
          strokeWidth="7"
        />
      ))}
      {slices.map((s) => (
        <path
          key={s.id}
          d={arc(s.from + 0.002, Math.max(s.from + 0.004, s.to - 0.002))}
          pathLength={100}
          className="nv-plate-arc"
          data-dim={active !== null && active !== s.id ? "" : undefined}
          stroke={foodVisual(s.items[0].name).color}
        />
      ))}
      {cups
        .filter((c) => c.to > c.from)
        .map((c) => (
          <path
            key={c.id}
            d={arc(c.from + 0.002, Math.max(c.from + 0.004, c.to - 0.002))}
            pathLength={100}
            className="nv-plate-arc"
            data-dim={cup !== null && cup !== c.id ? "" : undefined}
            stroke={foodVisual(c.name).color}
          />
        ))}
      {cups.slice(0, SPOTS.length).map((c, i) => {
        const on = cup === c.id;
        const src = foodPhoto(c.name);
        const more = i === SPOTS.length - 1 && cups.length > SPOTS.length;
        // Sem comida, a bebida vai para o meio do prato.
        const center = !slices.length && cups.length === 1;
        const [x, y] = center ? [0, 0] : SPOTS[i];
        return (
          <g
            key={c.id}
            transform={`translate(${x} ${y}) scale(${center ? 1.9 : 1})`}
            role="button"
            tabIndex={0}
            aria-pressed={on}
            aria-label={`${c.name}: ${c.note}`}
            className="nv-plate-cup"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onCup?.(on ? null : c.id)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              onCup?.(on ? null : c.id);
            }}
          >
            <circle cy="4" r={CUP + 3} fill={`url(#${uid}shade)`} />
            <circle className="nv-plate-cup-rim" r={CUP} fill={`url(#${uid}bowl)`} />
            <clipPath id={`${uid}cup${i}`}>
              <circle r={CUP - 3} />
            </clipPath>
            <g clipPath={`url(#${uid}cup${i})`}>
              <circle r={CUP} fill={foodVisual(c.name).color} />
              {src && (
                <image
                  href={src}
                  x={-CUP}
                  y={-CUP}
                  width={CUP * 2}
                  height={CUP * 2}
                  preserveAspectRatio="xMidYMid slice"
                />
              )}
              <circle r={CUP} fill={`url(#${uid}light)`} />
            </g>
            {more && (
              <text className="nv-plate-more" style={{ fontSize: 18 }} dy=".36em">
                +{cups.length - SPOTS.length + 1}
              </text>
            )}
          </g>
        );
      })}
      {slices.map((s) => {
        const src = s.items.length === 1 ? foodPhoto(s.items[0].name) : null;
        const on = active === s.id;
        return (
          <g
            key={s.id}
            data-piece={s.id}
            ref={(el) => {
              if (el) nodes.current.set(s.id, el);
              else nodes.current.delete(s.id);
            }}
            role="button"
            tabIndex={0}
            aria-pressed={on}
            aria-label={describe(s)}
            className="nv-plate-piece"
            data-dim={active !== null && !on ? "" : undefined}
            onPointerEnter={(e) => e.pointerType === "mouse" && !hold.current && onActive(s.id)}
            onPointerLeave={(e) => e.pointerType === "mouse" && !hold.current && onActive(null)}
            onFocus={(e) => e.currentTarget.matches(":focus-visible") && onActive(s.id)}
            onBlur={() => onActive(null)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              onActive(on ? null : s.id);
            }}
          >
            <circle cy="7" r={ART + 7} fill={`url(#${uid}shade)`} />
            <circle r={ART} fill={`url(#${uid}bowl)`} />
            <g clipPath={`url(#${uid}round)`}>
              <circle r={ART} fill={foodVisual(s.items[0].name).color} />
              {src && (
                <image
                  href={src}
                  x={-ART}
                  y={-ART}
                  width={ART * 2}
                  height={ART * 2}
                  preserveAspectRatio="xMidYMid slice"
                />
              )}
              <circle r={ART} fill={`url(#${uid}light)`} />
            </g>
            {!src && (
              <text className="nv-plate-more" dy=".36em">
                {s.items.length > 1 ? `+${s.items.length}` : s.items[0].name.slice(0, 1)}
              </text>
            )}
          </g>
        );
      })}
      {!slices.length && !cups.length && (
        <text className="nv-plate-empty" dy=".36em">
          Prato vazio
        </text>
      )}
      {text && (
        <g ref={tag} className="nv-plate-tag" aria-hidden="true">
          <rect
            x={-(text.length * 3 + 11)}
            y="-11"
            width={text.length * 6 + 22}
            height="22"
            rx="11"
          />
          <text dy=".36em">{text}</text>
        </g>
      )}
    </svg>
  );
}
