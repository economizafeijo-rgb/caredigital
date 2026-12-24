import { useRef } from "react";

const PX = 34;
/** Fita métrica de arrastar: o ponteiro fica parado e a fita corre, como na medição real. */
export function TapeRuler({
  value,
  min,
  max,
  set,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  /** Falso enquanto o número ainda é só o ponto de partida. */
  set: boolean;
  onChange: (v: number) => void;
  label: string;
}) {
  const drag = useRef<{ x: number; v: number } | null>(null);
  const put = (v: number) => onChange(Math.round(Math.max(min, Math.min(max, v)) * 10) / 10);
  const from = Math.max(0, Math.floor(value) - 14);
  const text = `${value.toLocaleString("pt-BR", { minimumFractionDigits: 1 })} cm`;
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={text}
      className="nv-tape"
      data-set={set || undefined}
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, v: value };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d && Math.abs(e.clientX - d.x) > 2) put(d.v - (e.clientX - d.x) / PX);
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onKeyDown={(e) => {
        const by = {
          ArrowRight: 0.1,
          ArrowUp: 0.1,
          ArrowLeft: -0.1,
          ArrowDown: -0.1,
          PageUp: 1,
          PageDown: -1,
        }[e.key];
        if (!by) return;
        e.preventDefault();
        put(value + by);
      }}
    >
      <div aria-hidden="true" style={{ transform: `translateX(${(from - value) * PX}px)` }}>
        {Array.from({ length: 29 }, (_, i) => from + i).map((n) => (
          <span key={n} data-ten={n % 10 === 0 || undefined} style={{ width: PX }}>
            {n}
          </span>
        ))}
      </div>
      <i aria-hidden="true" />
    </div>
  );
}
