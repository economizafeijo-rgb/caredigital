import { useId } from "react";

/**
 * Figura animada: silhueta que se enche conforme o álcool no sangue sobe (onda e bolhas
 * em movimento). `level` vai de 0 a 1 (fração da escala do gráfico). Movimento só com
 * transform/opacity e desligado em "reduzir movimento".
 */
export function AlcoholFigure({ level, color }: { level: number; color: string }) {
  const id = useId().replace(/:/g, "");
  const lv = Math.max(0, Math.min(1, level));
  // Silhueta ocupa y de 14 a 148; nível 0 = base, 1 = topo da cabeça.
  const ty = 148 - lv * 134;
  return (
    <svg
      viewBox="0 0 120 156"
      className="alc-fig h-auto w-full max-w-[120px]"
      role="img"
      aria-label={`Silhueta preenchida a ${Math.round(lv * 100)}% da escala de álcool no sangue`}
    >
      <style>{`
        .alc-wave{animation:alc-wave 3.2s linear infinite}
        .alc-wave2{animation:alc-wave 5.4s linear infinite reverse;opacity:.55}
        .alc-b{animation:alc-rise 3.6s ease-out infinite;transform-box:fill-box}
        .alc-level{transition:transform .9s cubic-bezier(.23,1,.32,1)}
        @keyframes alc-wave{from{transform:translateX(0)}to{transform:translateX(-60px)}}
        @keyframes alc-rise{0%{transform:translateY(0);opacity:0}15%{opacity:.8}100%{transform:translateY(-46px);opacity:0}}
        @media (prefers-reduced-motion:reduce){.alc-wave,.alc-wave2,.alc-b{animation:none}.alc-level{transition:none}.alc-b{opacity:0}}
      `}</style>
      <defs>
        <clipPath id={`c${id}`}>
          <circle cx="60" cy="34" r="20" />
          <path d="M16 148 C16 100 34 70 60 70 C86 70 104 100 104 148 Z" />
        </clipPath>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.95" />
          <stop offset="1" stopColor={color} stopOpacity="0.65" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="34" r="20" className="fill-muted" />
      <path d="M16 148 C16 100 34 70 60 70 C86 70 104 100 104 148 Z" className="fill-muted" />
      <g clipPath={`url(#c${id})`}>
        <g className="alc-level" style={{ transform: `translateY(${ty}px)` }}>
          <g className="alc-wave2">
            <path
              d="M-60 4 q15 -8 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 V160 H-60Z"
              fill={color}
            />
          </g>
          <g className="alc-wave">
            <path
              d="M-60 2 q15 -7 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 V160 H-60Z"
              fill={`url(#g${id})`}
            />
          </g>
          {[28, 48, 66, 84].map((x, i) => (
            <circle
              key={x}
              className="alc-b"
              cx={x}
              cy={Math.min(130, 8 + 40 + i * 10)}
              r={2 + (i % 2)}
              fill="#fff"
              style={{ animationDelay: `${i * 0.8}s` }}
            />
          ))}
        </g>
      </g>
      <circle cx="60" cy="34" r="20" fill="none" stroke={color} strokeWidth="2" opacity="0.7" />
      <path
        d="M16 148 C16 100 34 70 60 70 C86 70 104 100 104 148"
        fill="none"
        stroke={color}
        strokeWidth="2"
        opacity="0.7"
      />
    </svg>
  );
}
