import { BEER_CAN_SVG } from "./beer-can-art";

const STOPS = [
  { at: 0.02, color: "#10b981" },
  { at: 0.3, color: "#f59e0b" },
  { at: 0.6, color: "#ef4444" },
];

/**
 * Lata de cerveja ilustrada (desenhada no Figma, sem marca) com gotas de condensação
 * escorrendo e um medidor ao lado que sobe com o álcool no sangue. `level` de 0 a 1.
 * Movimento só com transform/opacity e desligado em "reduzir movimento".
 */
export function AlcoholCan({ level, color }: { level: number; color: string }) {
  const lv = Math.max(0, Math.min(1, level));
  return (
    <svg
      viewBox="40 80 340 500"
      className="alc-can h-auto w-full max-w-[150px]"
      role="img"
      aria-label={`Lata de cerveja com medidor de álcool no sangue em ${Math.round(lv * 100)}% da escala`}
    >
      <style>{`
        .alc-can-art{animation:alc-float 4.5s ease-in-out infinite}
        .alc-drop{animation:alc-drip 4.2s cubic-bezier(.4,0,.6,1) infinite;transform-box:fill-box}
        .alc-gauge{transition:transform .9s cubic-bezier(.23,1,.32,1);transform-origin:0 100%;transform-box:fill-box}
        @keyframes alc-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
        @keyframes alc-drip{0%{transform:translateY(0);opacity:0}12%{opacity:.85}85%{opacity:.7}100%{transform:translateY(90px);opacity:0}}
        @media (prefers-reduced-motion:reduce){.alc-can-art,.alc-drop{animation:none}.alc-drop{opacity:.6}.alc-gauge{transition:none}}
      `}</style>
      <g className="alc-can-art" dangerouslySetInnerHTML={{ __html: BEER_CAN_SVG }} />
      {[
        [140, 205, 5, 0],
        [235, 190, 4, 1.4],
        [180, 330, 6, 2.6],
        [262, 420, 4.5, 0.8],
        [125, 440, 4, 3.1],
      ].map(([cx, cy, r, d]) => (
        <path
          key={`${cx}-${cy}`}
          className="alc-drop"
          d={`M${cx} ${cy - r * 1.8} C${cx + r} ${cy - r * 0.4} ${cx + r} ${cy + r * 0.8} ${cx} ${cy + r} C${cx - r} ${cy + r * 0.8} ${cx - r} ${cy - r * 0.4} ${cx} ${cy - r * 1.8}Z`}
          fill="#fff"
          opacity="0"
          style={{ animationDelay: `${d}s` }}
        />
      ))}
      {/* medidor */}
      <rect x="338" y="120" width="16" height="400" rx="8" className="fill-muted" />
      {STOPS.map((s, i) => (
        <rect
          key={s.at}
          x="338"
          y={120 + 400 * (1 - (STOPS[i + 1]?.at ?? 1))}
          width="16"
          height={400 * ((STOPS[i + 1]?.at ?? 1) - s.at)}
          fill={s.color}
          opacity="0.18"
        />
      ))}
      <rect
        className="alc-gauge"
        x="338"
        y="120"
        width="16"
        height="400"
        rx="8"
        fill={color}
        style={{ transform: `scaleY(${Math.max(0.03, lv)})` }}
      />
    </svg>
  );
}
