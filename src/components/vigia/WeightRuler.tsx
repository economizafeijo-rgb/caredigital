import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { Minus, Plus } from "lucide-react";
import { canAnimate } from "@/lib/motion";

const parse = (v: string) => Number(v.replace(",", "."));
const fmt = (n: number, d: number) => n.toFixed(d).replace(".", ",");

/**
 * Régua de arrastar com inércia: o valor fica sob o ponteiro central. Também aceita teclado,
 * botões de ajuste fino e digitação. Nunca sai de min..max.
 */
export function WeightRuler({
  label,
  unit,
  value,
  onChange,
  min,
  max,
  step,
  fallback,
  marks = [],
  compact = false,
}: {
  label: string;
  unit: string;
  value: string;
  onChange: (v: string) => void;
  min: number;
  max: number;
  step: number;
  /** Onde a régua fica enquanto não há valor. */
  fallback: number;
  marks?: { at: number; label: string; color: string }[];
  compact?: boolean;
}) {
  const digits = step < 1 ? 1 : 0;
  const gap = step < 1 ? 11 : 12; // pixels por passo
  const parsed = parse(value);
  const n = Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : null;
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(360);
  const [pos, setPos] = useState(n ?? fallback);
  const live = useRef({ pos, raf: 0, x: 0, t: 0, v: 0, down: false });
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setWidth(el.clientWidth || 360);
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const clamp = (x: number) => Math.min(max, Math.max(min, x));
  const snap = (x: number) => Number((Math.round(clamp(x) / step) * step).toFixed(digits));
  const move = (x: number) => {
    live.current.pos = clamp(x);
    setPos(live.current.pos);
  };
  const emit = (x: number) => {
    const text = fmt(snap(x), digits);
    if (text !== value) onChange(text);
  };
  const stop = () => cancelAnimationFrame(live.current.raf);
  const glide = (to: number) => {
    stop();
    if (!canAnimate()) return move(to);
    const from = live.current.pos;
    const start = performance.now();
    const time = Math.min(900, 220 + Math.abs(to - from) * 60);
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / time));
      move(from + (to - from) * (1 - Math.pow(1 - t, 3)));
      if (t < 1) live.current.raf = requestAnimationFrame(tick);
    };
    live.current.raf = requestAnimationFrame(tick);
  };
  useEffect(() => stop, []);

  // Valor mudado por fora (digitado, botão, último registro carregado): a régua desliza até ele.
  const goal = n ?? fallback;
  useEffect(() => {
    if (!live.current.down && Math.abs(live.current.pos - goal) >= step / 2) glide(goal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goal]);

  const set = (x: number) => emit(clamp(x));
  const down = (e: PointerEvent<HTMLDivElement>) => {
    stop();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    Object.assign(live.current, { down: true, x: e.clientX, t: performance.now(), v: 0 });
  };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const s = live.current;
    if (!s.down) return;
    const now = performance.now();
    const delta = -((e.clientX - s.x) / gap) * step;
    const dt = Math.max(1, now - s.t);
    s.v = s.v * 0.6 + (delta / dt) * 0.4;
    s.x = e.clientX;
    s.t = now;
    move(s.pos + delta);
    emit(s.pos);
  };
  const release = () => {
    const s = live.current;
    if (!s.down) return;
    s.down = false;
    const speed = performance.now() - s.t > 80 ? 0 : s.v;
    const to = snap(s.pos + speed * 220);
    glide(to);
    emit(to);
  };

  const major = step < 1 ? 1 : 10;
  const H = compact || !marks.length ? 58 : 78;
  const half = width / 2 / gap;
  const first = Math.max(Math.ceil(pos / step - half) - 1, Math.round(min / step));
  const last = Math.min(Math.floor(pos / step + half) + 1, Math.round(max / step));
  const X = (v: number) => width / 2 + ((v - pos) / step) * gap;
  const perMajor = Math.round(major / step);
  const shown = n ?? snap(pos);

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          aria-label={`Diminuir ${label}`}
          disabled={shown <= min}
          onClick={() => set(shown - step)}
          className="grid size-11 shrink-0 place-items-center !rounded-full border border-border bg-background transition active:scale-90 disabled:opacity-40"
        >
          <Minus size={18} />
        </button>
        <div className="w-44 text-center">
          {typing ? (
            <input
              autoComplete="off"
              autoFocus
              inputMode="decimal"
              value={draft}
              onChange={(e) => setDraft(e.target.value.replace(/[^\d.,]/g, "").slice(0, 6))}
              onBlur={() => {
                const x = parse(draft);
                if (Number.isFinite(x) && x >= min) set(x);
                setTyping(false);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                e.currentTarget.blur();
              }}
              aria-label={label}
              className={`w-full rounded-xl border-2 border-primary bg-background text-center font-display font-bold tabular-nums outline-none ${compact ? "h-11 text-2xl" : "h-14 text-4xl"}`}
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraft(n === null ? "" : fmt(n, digits));
                setTyping(true);
              }}
              aria-label={`${label}: ${fmt(shown, digits)} ${unit}. Toque para digitar`}
              className={`w-full !rounded-xl font-display font-bold tabular-nums transition hover:bg-muted ${compact ? "h-11 text-2xl" : "h-14 text-5xl"} ${n === null ? "opacity-45" : ""}`}
            >
              {fmt(shown, digits)}
              <span className="ml-1 text-base font-semibold text-muted-foreground">{unit}</span>
            </button>
          )}
        </div>
        <button
          type="button"
          aria-label={`Aumentar ${label}`}
          disabled={shown >= max}
          onClick={() => set(shown + step)}
          className="grid size-11 shrink-0 place-items-center !rounded-full border border-border bg-background transition active:scale-90 disabled:opacity-40"
        >
          <Plus size={18} />
        </button>
      </div>
      <div
        ref={box}
        role="slider"
        tabIndex={0}
        aria-label={`Régua: ${label}`}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={shown}
        aria-valuetext={`${fmt(shown, digits)} ${unit}`}
        onPointerDown={down}
        onPointerMove={drag}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={(e) => {
          const k = {
            ArrowRight: step,
            ArrowUp: step,
            ArrowLeft: -step,
            ArrowDown: -step,
            PageUp: major,
            PageDown: -major,
          }[e.key];
          if (!k) return;
          e.preventDefault();
          set(shown + k);
        }}
        className="relative cursor-grab touch-pan-y select-none overflow-hidden rounded-2xl border border-border bg-muted/40 outline-none [mask-image:linear-gradient(90deg,transparent,#000_14%,#000_86%,transparent)] focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
      >
        <svg width={width} height={H} className="block" aria-hidden="true">
          {Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => {
            const idx = first + i;
            const x = X(idx * step);
            const big = idx % perMajor === 0;
            const mid = idx % (perMajor / 2) === 0;
            return (
              <g key={idx} stroke="currentColor" className="text-foreground">
                <line
                  x1={x}
                  x2={x}
                  y1={0}
                  y2={big ? 26 : mid ? 18 : 11}
                  strokeWidth={big ? 2 : 1.2}
                  strokeOpacity={big ? 0.75 : 0.3}
                />
                {big && (
                  <text
                    x={x}
                    y={46}
                    textAnchor="middle"
                    stroke="none"
                    fill="currentColor"
                    fontSize="14"
                    fontWeight="600"
                    fillOpacity="0.75"
                  >
                    {Math.round(idx * step)}
                  </text>
                )}
              </g>
            );
          })}
          {marks.map((m) => {
            // Fora da vista, a marca fica na borda e aponta para o lado certo.
            const real = X(m.at);
            const x = Math.min(width * 0.8, Math.max(width * 0.2, real));
            const text = real < x ? `← ${m.label}` : real > x ? `${m.label} →` : m.label;
            return (
              <g key={m.label}>
                {real === x && <path d={`M${x - 5} ${H}h10l-5 -8Z`} fill={m.color} />}
                <text
                  x={x}
                  y={H - 12}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="600"
                  fill="currentColor"
                  className="text-muted-foreground"
                >
                  {text}
                </text>
              </g>
            );
          })}
          <line
            x1={width / 2}
            x2={width / 2}
            y1={0}
            y2={34}
            stroke="var(--primary)"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
}
