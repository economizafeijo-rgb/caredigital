import { ink } from "@/lib/ink";
import { useEffect, useId, useRef, useState } from "react";
import { canAnimate } from "@/lib/motion";
import { kgText } from "@/lib/weight-format";

/** Valor que chega com a inércia de um ponteiro de balança: passa um pouco e assenta. */
function useNeedle(value: number) {
  const [shown, setShown] = useState(() => (canAnimate() ? value - 9 : value));
  const state = useRef({ x: shown, v: 0 });
  useEffect(() => {
    if (!canAnimate()) {
      state.current = { x: value, v: 0 };
      setShown(value);
      return;
    }
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const s = state.current;
      // Passos curtos mantêm a mola estável mesmo quando a aba perde quadros.
      let dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      while (dt > 0) {
        const h = Math.min(dt, 0.008);
        s.v += ((value - s.x) * 95 - s.v * 10) * h;
        s.x += s.v * h;
        dt -= h;
      }
      if (Math.abs(value - s.x) < 0.01 && Math.abs(s.v) < 0.03) {
        state.current = { x: value, v: 0 };
        setShown(value);
        return;
      }
      setShown(s.x);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return shown;
}

const CX = 160;
const CY = 186;
const R = 146;
const r = 102;
const SPAN = 57;
const DEG_PER_KG = 3.4;
const at = (deg: number, radius: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [CX + radius * Math.cos(a), CY + radius * Math.sin(a)] as const;
};
const ring = (from: number, to: number, outer: number, inner: number) => {
  const [a, b] = [at(from, outer), at(to, outer)];
  const [c, d] = [at(to, inner), at(from, inner)];
  return `M${a}A${outer} ${outer} 0 0 1 ${b}L${c}A${inner} ${inner} 0 0 0 ${d}Z`;
};

/** Balança de banheiro com mostrador que gira sob o ponteiro, faixa adequada e marca da meta. */
export function BodyScale({
  kg,
  target,
  healthy,
  caption,
  className = "",
}: {
  kg: number | null;
  target?: number | null;
  healthy?: { min: number; max: number } | null;
  caption?: string;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const v = Math.max(0, useNeedle(kg ?? 0));
  const angle = (k: number) => (k - v) * DEG_PER_KG;
  const reach = SPAN / DEG_PER_KG + 1;
  const ticks: number[] = [];
  for (let k = Math.max(0, Math.ceil(v - reach)); k <= v + reach; k++) ticks.push(k);
  const bandFrom = healthy ? Math.max(-SPAN, angle(healthy.min)) : 0;
  const bandTo = healthy ? Math.min(SPAN, angle(healthy.max)) : 0;
  const goalAngle = target ? angle(target) : null;
  return (
    <div className={`w-full ${className}`}>
      <svg
        viewBox="0 0 320 300"
        role="img"
        aria-label={kg === null ? "Balança sem registro" : `Balança marcando ${kgText(kg)} kg`}
        className="nv-scale block w-full"
      >
        <defs>
          <linearGradient id={`${uid}p`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--scale-a)" />
            <stop offset="1" stopColor="var(--scale-b)" />
          </linearGradient>
          <linearGradient id={`${uid}s`} x1="0" y1="0" x2="0.55" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="var(--scale-shine)" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <radialGradient id={`${uid}m`}>
            <stop offset="0" stopColor="#f4f7f8" />
            <stop offset="0.6" stopColor="#a9b4ba" />
            <stop offset="1" stopColor="#6c787f" />
          </radialGradient>
          <linearGradient id={`${uid}g`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity="0.28" />
            <stop offset="0.3" stopColor="#000" stopOpacity="0" />
          </linearGradient>
          <clipPath id={`${uid}w`}>
            <path d={ring(-SPAN, SPAN, R, r)} />
          </clipPath>
        </defs>
        <rect x="14" y="20" width="292" height="272" rx="50" fill="#000" opacity="0.16" />
        <rect
          x="10"
          y="10"
          width="300"
          height="274"
          rx="50"
          fill={`url(#${uid}p)`}
          stroke="var(--scale-edge)"
          strokeWidth="1.5"
        />
        <rect x="10" y="10" width="300" height="274" rx="50" fill={`url(#${uid}s)`} />
        {[
          [48, 48],
          [272, 48],
          [48, 246],
          [272, 246],
        ].map(([x, y]) => (
          <g key={`${x}${y}`}>
            <circle cx={x} cy={y} r="13" fill={`url(#${uid}m)`} />
            <circle cx={x} cy={y} r="13" fill="none" stroke="#000" strokeOpacity="0.2" />
          </g>
        ))}
        <path d={ring(-SPAN - 1.2, SPAN + 1.2, R + 4, r - 4)} fill="var(--scale-edge)" />
        <path d={ring(-SPAN, SPAN, R, r)} fill="#f6f4ee" />
        <g clipPath={`url(#${uid}w)`}>
          {healthy && bandTo > bandFrom && (
            <path d={ring(bandFrom, bandTo, R, R - 9)} fill="#10b981" fillOpacity="0.75" />
          )}
          {ticks.map((k) => {
            const deg = angle(k);
            const five = k % 5 === 0;
            const [x1, y1] = at(deg, R - 1);
            const [x2, y2] = at(deg, R - (five ? 17 : 10));
            const [tx, ty] = at(deg, r + 14);
            return (
              <g key={k}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="#1f2933"
                  strokeWidth={five ? 2 : 1}
                  strokeOpacity={five ? 0.9 : 0.5}
                />
                {k % 10 === 0 && Math.abs(deg) < SPAN - 6 && (
                  <text
                    x={tx}
                    y={ty}
                    transform={`rotate(${deg} ${tx} ${ty})`}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="17"
                    fontWeight="700"
                    fill={ink("#1f2933")}
                  >
                    {k}
                  </text>
                )}
              </g>
            );
          })}
          {goalAngle !== null && Math.abs(goalAngle) < SPAN && (
            <g transform={`rotate(${goalAngle} ${CX} ${CY})`}>
              <path
                d={`M${CX - 7} ${CY - R}h14l-7 13Z`}
                fill="#7c3aed"
                stroke="#fff"
                strokeWidth="1.5"
              />
            </g>
          )}
          <path d={ring(-SPAN, SPAN, R, r)} fill={`url(#${uid}g)`} />
        </g>
        <path
          d={`M${CX} ${CY - R + 3}L${CX + 3} ${CY - r + 2}h-6Z`}
          fill="#dc2626"
          stroke="#fff"
          strokeWidth="0.8"
        />
        <rect x="86" y="142" width="148" height="66" rx="14" fill="#0a1214" />
        <rect
          x="86"
          y="142"
          width="148"
          height="66"
          rx="14"
          fill="none"
          stroke="#fff"
          strokeOpacity="0.14"
        />
        <text x="214" y="190" textAnchor="end" fontSize="14" fontWeight="600" fill="#7dd3c0">
          kg
        </text>
        <text
          x="188"
          y="190"
          textAnchor="end"
          fontSize="42"
          fontWeight="700"
          fill="#d5fff5"
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {kg === null ? "--,-" : kgText(v)}
        </text>
        {caption && (
          <text
            x={CX}
            y="240"
            textAnchor="middle"
            fontSize="14.5"
            fontWeight="600"
            fill="var(--scale-ink)"
          >
            {caption}
          </text>
        )}
      </svg>
    </div>
  );
}
