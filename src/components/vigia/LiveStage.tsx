import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Check } from "lucide-react";

/** Cenas com foto real; os dados do usuário são desenhados sobre a imagem e respondem ao toque. */
export type StageKind = "run" | "bike" | "climb" | "fire";
export type StageDay = { day: string; label: string; v: number };

const PHOTO: Record<StageKind, string> = {
  run: "/images/cenas/corrida.webp",
  bike: "/images/cenas/pedal.webp",
  climb: "/images/cenas/pico.webp",
  fire: "/images/cenas/fogo.webp",
};
const nf = (n: number, d = 0) => n.toLocaleString("pt-BR", { maximumFractionDigits: d });

const still = () =>
  typeof window === "undefined" ||
  !window.matchMedia ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Fogo: a foto é redesenhada em faixas finas que ondulam mais no topo, como a chama de verdade. */
function Fire({ power }: { power: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const level = useRef(power);
  level.current = power;
  useEffect(() => {
    const el = ref.current;
    const ctx = typeof ResizeObserver === "undefined" ? null : el?.getContext("2d");
    if (!el || !ctx) return undefined;
    const img = new Image();
    let raf = 0;
    let seen = true;
    const sparks = Array.from({ length: 26 }, (_, i) => ({ o: i / 26, x: (i * 0.618) % 1 }));
    const draw = (t: number) => {
      const w = el.width;
      const h = el.height;
      if (!w || !h) return;
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      // A chama ocupa a direita da cena, longe do título.
      const zoom = Math.max(w / img.width, h / img.height) * (0.92 + 0.16 * level.current);
      const iw = img.width * zoom;
      const ih = img.height * zoom;
      const left = w * 0.62 - iw * 0.52;
      const top = h - ih;
      const step = Math.max(2, Math.round(h / 170));
      for (let y = 0; y < ih; y += step) {
        const up = 1 - y / ih;
        const amp = up * up * w * 0.03;
        const dx =
          Math.sin(t * 4.1 + up * 9) * amp * 0.55 +
          Math.sin(t * 7.3 + up * 17) * amp * 0.3 +
          Math.sin(t * 1.7 + up * 4) * amp * 0.5;
        const lift = Math.sin(t * 5.2 + up * 6) * up * h * 0.012;
        ctx.drawImage(
          img,
          0,
          y / zoom,
          img.width,
          step / zoom,
          left + dx,
          top + y + lift,
          iw,
          step + 1,
        );
      }
      ctx.globalCompositeOperation = "lighter";
      for (const s of sparks) {
        const life = (t * 0.22 + s.o) % 1;
        const x = w * (0.52 + s.x * 0.22) + Math.sin(t * 1.6 + s.o * 40) * w * 0.02 * (1 + life);
        ctx.fillStyle = `rgba(255,${150 + Math.round(70 * (1 - life))},80,${(1 - life) * 0.8})`;
        ctx.beginPath();
        ctx.arc(x, h * (0.8 - life * 0.75), (1 - life) * w * 0.0026 + 0.4, 0, 7);
        ctx.fill();
      }
    };
    const loop = (ms: number) => {
      draw(ms / 1000);
      raf = requestAnimationFrame(loop);
    };
    const play = () => {
      cancelAnimationFrame(raf);
      if (!img.complete || !img.width) return;
      if (still()) draw(1);
      else if (seen && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const size = new ResizeObserver(() => {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      el.width = Math.round(el.clientWidth * dpr);
      el.height = Math.round(el.clientHeight * dpr);
      play();
    });
    size.observe(el);
    const eye = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      play();
    });
    eye.observe(el);
    document.addEventListener("visibilitychange", play);
    img.onload = play;
    img.src = PHOTO.fire;
    return () => {
      cancelAnimationFrame(raf);
      size.disconnect();
      eye.disconnect();
      document.removeEventListener("visibilitychange", play);
    };
  }, []);
  return <canvas ref={ref} aria-hidden="true" className="nv-st-fire" />;
}

/** Só a imagem em movimento, sem dados (janelas de confirmação). */
export function StagePhoto({ kind }: { kind: StageKind }) {
  return kind === "fire" ? (
    <Fire power={1} />
  ) : (
    <img src={PHOTO[kind]} alt="" className={`nv-st-img nv-st-${kind}`} decoding="async" />
  );
}

/* Caminho sobre a crista da foto do pico (coordenadas da imagem, 1600 × 1067). */
const TRAIL: [number, number][] = [
  [330, 905],
  [470, 850],
  [560, 745],
  [690, 690],
  [790, 600],
  [890, 545],
  [975, 455],
  [1070, 400],
  [1168, 318],
];
const LEN = TRAIL.slice(1).map((p, i) => Math.hypot(p[0] - TRAIL[i][0], p[1] - TRAIL[i][1]));
const TOTAL = LEN.reduce((a, b) => a + b, 0);
/** Ponto do caminho correspondente ao progresso (0 na base, 1 no topo). */
export function onTrail(pct: number): [number, number] {
  let left = Math.max(0, Math.min(1, pct)) * TOTAL;
  for (let i = 0; i < LEN.length; i += 1) {
    if (left <= LEN[i]) {
      const k = left / LEN[i];
      return [
        TRAIL[i][0] + (TRAIL[i + 1][0] - TRAIL[i][0]) * k,
        TRAIL[i][1] + (TRAIL[i + 1][1] - TRAIL[i][1]) * k,
      ];
    }
    left -= LEN[i];
  }
  return TRAIL[TRAIL.length - 1];
}
const LINE = `M${TRAIL.map((p) => p.join(" ")).join("L")}`;

function Climb({
  pct,
  start,
  now,
  goal,
}: {
  pct: number | null;
  start: number | null;
  now: number | null;
  goal: number | null;
}) {
  const done = Math.max(0, Math.min(1, pct ?? 0));
  const [x, y] = onTrail(done);
  const [ex, ey] = TRAIL[TRAIL.length - 1];
  const won = done >= 1;
  return (
    <svg
      viewBox="0 0 1600 1067"
      preserveAspectRatio="xMidYMid slice"
      className="nv-st-climb"
      aria-hidden="true"
    >
      <image href={PHOTO.climb} width="1600" height="1067" />
      <g className="nv-st-fog">
        <ellipse cx="380" cy="930" rx="620" ry="120" />
        <ellipse cx="1240" cy="1000" rx="680" ry="140" />
      </g>
      {goal !== null && (
        <>
          <path d={LINE} className="nv-st-way" pathLength={1} />
          <path
            d={LINE}
            className="nv-st-done"
            pathLength={1}
            style={{ strokeDashoffset: 1 - done }}
          />
          {start !== null && !won && (
            <g transform={`translate(${TRAIL[0].join(" ")})`}>
              <circle r="11" fill="#fff" />
              <text x="26" y="12">
                {`Início ${nf(start, 1)} kg`}
              </text>
            </g>
          )}
          <g transform={`translate(${ex} ${ey})`} data-won={won} className="nv-st-goal">
            <circle r="17" />
            <text y="-42" textAnchor="middle">
              {won ? `Meta de ${nf(goal, 1)} kg alcançada` : `Meta ${nf(goal, 1)} kg`}
            </text>
          </g>
          {now !== null && !won && (
            <g transform={`translate(${x} ${y})`}>
              <circle r="20" className="nv-st-ping" />
              <circle r="15" className="nv-st-me" />
              <text x="36" y="46">{`Hoje ${nf(now, 1)} kg`}</text>
            </g>
          )}
        </>
      )}
    </svg>
  );
}

export type LiveStageProps = {
  kind: StageKind;
  label: string;
  color: string;
  /** Parte da meta cumprida (0 a 1); null sem meta. */
  pct: number | null;
  /** Minutos feitos e meta (exercício). */
  done?: number;
  goal?: number | null;
  km?: number;
  /** Peso inicial e atual (meta de peso). */
  start?: number | null;
  now?: number | null;
  /** Dias mostrados na semana ou na sequência. */
  days?: StageDay[];
  active?: string | null;
  onDay?: (day: string) => void;
};

export function LiveStage({
  kind,
  label,
  color,
  pct,
  done = 0,
  goal = null,
  km = 0,
  start = null,
  now = null,
  days = [],
  active,
  onDay,
}: LiveStageProps) {
  const root = useRef<HTMLDivElement>(null);
  // Entra do zero, para a barra e a trilha se desenharem ao abrir.
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setOn(true), 80);
    return () => window.clearTimeout(t);
  }, [kind]);
  const lean = (e: PointerEvent) => {
    const el = root.current;
    if (!el || e.pointerType === "touch" || still()) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--px", String((e.clientX - r.left) / r.width - 0.5));
    el.style.setProperty("--py", String((e.clientY - r.top) / r.height - 0.5));
  };
  const share = on ? Math.max(0, Math.min(1, pct ?? 0)) : 0;
  const left = goal ? Math.max(0, goal - done) : 0;
  const peak = Math.max(30, ...days.map((d) => d.v));
  return (
    <div
      ref={root}
      className="nv-stage"
      role="group"
      aria-label={label}
      data-kind={kind}
      onPointerMove={lean}
      onPointerLeave={() => {
        root.current?.style.setProperty("--px", "0");
        root.current?.style.setProperty("--py", "0");
      }}
      style={{ "--c": color } as CSSProperties}
    >
      <div className="nv-st-pic">
        {kind === "climb" ? (
          <Climb pct={on ? pct : 0} start={start} now={now} goal={goal} />
        ) : (
          <StagePhoto kind={kind} />
        )}
      </div>
      {kind === "run" && goal ? (
        <div className="nv-st-panel">
          <p>
            <strong>{left ? `Faltam ${nf(left)} min` : "Meta do dia cumprida"}</strong>
            <span>
              {km > 0 ? `${nf(km, 1)} km no dia` : `${nf(Math.round((pct ?? 0) * 100))}% da meta`}
            </span>
          </p>
          <div className="nv-st-lane">
            <i style={{ width: `${share * 100}%` }} />
            <b style={{ left: `${share * 100}%` }} />
          </div>
          <div className="nv-st-marks" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <span key={i}>{nf((goal * i) / 3)}</span>
            ))}
          </div>
        </div>
      ) : null}
      {kind === "bike" && (
        <div className="nv-st-panel">
          <p>
            <strong>{left ? `Faltam ${nf(left)} min na semana` : "Meta da semana cumprida"}</strong>
            <span>{km > 0 ? `${nf(km, 1)} km` : "últimos 7 dias"}</span>
          </p>
          <div className="nv-st-week">
            {days.map((d) => (
              <button
                key={d.day}
                type="button"
                aria-label={`${d.label}: ${nf(d.v)} minutos`}
                aria-current={d.day === active ? "date" : undefined}
                onClick={() => onDay?.(d.day)}
              >
                <span className="nv-st-bar">
                  <i style={{ height: on ? `${(d.v / peak) * 100}%` : 0 }} />
                </span>
                <strong>{nf(d.v)}</strong>
                <small>{d.label}</small>
              </button>
            ))}
          </div>
        </div>
      )}
      {kind === "fire" && (
        <div className="nv-st-panel">
          <div className="nv-st-chain">
            {days.map((d, i) => (
              <button
                key={d.day}
                type="button"
                data-on={d.v > 0}
                aria-label={`${d.label}: ${d.v > 0 ? "com registro" : "sem registro"}`}
                aria-current={d.day === active ? "date" : undefined}
                onClick={() => onDay?.(d.day)}
                style={{ "--i": i } as CSSProperties}
              >
                <span>{d.v > 0 && <Check size={12} strokeWidth={3.4} aria-hidden="true" />}</span>
                <small>{d.label}</small>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
