import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  Bike,
  ChevronDown,
  Footprints,
  Lock,
  MapPin,
  Pause,
  Play,
  Satellite,
  Square,
  TriangleAlert,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import {
  estimateKcal,
  haversineKm,
  paceLabel,
  routePath,
  type LivePoint,
  type LiveStatus,
} from "./LiveWorkoutVisual";
import { advanceMeters, formatPace } from "@/lib/gps-tracker";
import { TrailView, type Odometer } from "./TrailView";

export const WORKOUT_TYPES = [
  { value: "caminhada", label: "Caminhada", icon: Footprints },
  { value: "corrida", label: "Corrida", icon: Zap },
  { value: "ciclismo", label: "Ciclismo", icon: Bike },
] as const;

const BG = "/images/cenas/corrida.webp";

const CSS = `
@keyframes nvw-in{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes nvw-count{0%{opacity:0;transform:scale(1.8)}25%{opacity:1;transform:scale(1)}85%{opacity:1}100%{opacity:0;transform:scale(.7)}}
@keyframes nvw-ring{0%{transform:scale(1);opacity:.55}100%{transform:scale(1.55);opacity:0}}
@keyframes nvw-glow{0%,100%{opacity:.35}50%{opacity:.7}}
@keyframes nvw-draw{from{stroke-dashoffset:var(--len)}to{stroke-dashoffset:0}}
@keyframes nvw-pan{from{transform:scale(1.08) translateX(0)}to{transform:scale(1.08) translateX(-3%)}}
.nvw-in{animation:nvw-in .5s cubic-bezier(.2,.8,.2,1) both}
.nvw-btn{transition:transform .15s ease,background-color .2s ease,box-shadow .2s ease}
.nvw-btn:active{transform:scale(.94)}

.nvw-trail{position:fixed;inset:0;z-index:0;overflow:hidden;background:#050b14}
.nvw-trail>*{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.nvw-trail::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(4,9,17,.78) 0%,rgba(4,9,17,.5) 24%,rgba(4,9,17,0) 42%,rgba(4,9,17,.8) 78%,#040911 100%)}
.nvw-live{position:relative;z-index:1;display:grid;grid-template-rows:auto minmax(0,1fr) auto;height:100%;width:100%;max-width:34rem;overflow:clip;overflow-clip-margin:14px;margin:0 auto;padding:0 1rem}
.nvw-glass{background:rgba(7,14,25,.62);backdrop-filter:blur(18px) saturate(1.3);border:1px solid rgba(255,255,255,.11)}
.nvw-who{display:flex;align-items:center;gap:.625rem;min-width:0}
.nvw-who>span:first-child{position:relative;display:grid;place-items:center;width:2.75rem;height:2.75rem;flex-shrink:0;border-radius:99px;background:var(--c);color:#04110c;font-weight:800;transition:background .5s ease}
.nvw-who>span:first-child::after{content:"";position:absolute;inset:-4px;border-radius:99px;border:2px solid var(--c);opacity:.6}
.nvw-who[data-live=true]>span:first-child::after{animation:nvw-ring 1.8s ease-out infinite}
.nvw-meters{display:flex;align-items:baseline;justify-content:center;font-weight:800;line-height:1;letter-spacing:-.045em;font-variant-numeric:tabular-nums;font-size:clamp(4.6rem,min(25vw,17vh),8.5rem)}
.nvw-meters small{margin-left:.12em;font-size:.26em;letter-spacing:0;font-weight:700}
.nvw-roll{display:inline-block;height:1em;overflow:hidden;clip-path:inset(-.04em 0 -.04em)}
.nvw-roll>i{display:block;font-style:normal;transition:transform .42s cubic-bezier(.2,.8,.2,1)}
.nvw-roll>i>b{display:block;height:1em;font-weight:inherit}
.nvw-rail{display:grid;grid-template-columns:repeat(10,1fr);gap:3px;margin-top:.75rem}
.nvw-rail>i{position:relative;height:.5rem;overflow:hidden;border-radius:99px;background:rgba(4,9,17,.55)}
.nvw-rail>i>b{position:absolute;inset:0;transform-origin:left;border-radius:99px;background:var(--c);transition:background .5s ease}
.nvw-rail>i[data-full=true]{animation:nvw-pop .5s cubic-bezier(.2,.8,.2,1)}
@keyframes nvw-pop{40%{transform:scaleY(1.9)}}
.nvw-main3{display:grid;grid-template-columns:repeat(3,1fr)}
.nvw-main3 dt{font-size:.75rem;font-weight:600;color:rgba(255,255,255,.68)}
.nvw-main3 dd{margin-top:.125rem;font-size:1.625rem;font-weight:800;line-height:1.1;font-variant-numeric:tabular-nums}
.nvw-main3 dd small{margin-left:.2rem;font-size:.75rem;font-weight:600;color:rgba(255,255,255,.68)}
.nvw-tabs{display:flex;gap:.25rem;border-top:1px solid rgba(255,255,255,.1);padding-top:.5rem}
.nvw-tabs>button{height:2.25rem;flex:1;border-radius:.625rem;font-size:.8125rem;font-weight:700;color:rgba(255,255,255,.72);transition:background .2s ease,color .2s ease}
.nvw-tabs>button[aria-selected=true]{background:rgba(255,255,255,.14);color:#fff}
.nvw-tabs>button:last-child{flex:0 0 2.25rem;display:grid;place-items:center}
.nvw-drawer{display:grid;grid-template-rows:0fr;transition:grid-template-rows .36s cubic-bezier(.2,.8,.2,1)}
.nvw-drawer[data-open=true]{grid-template-rows:1fr}
.nvw-drawer>div{min-height:0;overflow:hidden}
.nvw-panel{height:8.75rem;padding-top:.5rem}
.nvw-kpis{display:grid;height:100%;grid-template-columns:repeat(3,1fr);gap:.375rem}
.nvw-kpis>div{min-height:0;line-height:1.25;white-space:nowrap;display:flex;flex-direction:column;justify-content:center;border-radius:.75rem;background:rgba(255,255,255,.06);padding:.25rem .625rem}
.nvw-kpis dt{font-size:.6875rem;color:rgba(255,255,255,.68)}
.nvw-kpis dd{font-size:1rem;font-weight:800;font-variant-numeric:tabular-nums}
.nvw-splits{display:grid;height:100%;align-content:start;gap:.375rem;overflow-y:auto}
.nvw-splits li{display:grid;grid-template-columns:3rem 1fr 3.25rem;align-items:center;gap:.5rem;font-size:.8125rem;font-weight:700;font-variant-numeric:tabular-nums}
.nvw-splits li>i{height:.625rem;border-radius:99px;background:var(--c);transform-origin:left;animation:nvw-grow .7s cubic-bezier(.2,.8,.2,1) both}
.nvw-splits li>:last-child{text-align:right}
@keyframes nvw-grow{from{transform:scaleX(0)}}
.nvw-still{display:grid;justify-items:center;gap:.25rem;text-align:center}
.nvw-breath{width:3.25rem;height:3.25rem;border-radius:99px;background:radial-gradient(circle,var(--c) 0 28%,transparent 30%);box-shadow:0 0 0 2px var(--c) inset;animation:nvw-breath 4.4s ease-in-out infinite}
@keyframes nvw-breath{0%,100%{transform:scale(.72);opacity:.6}50%{transform:scale(1);opacity:1}}
.nvw-km{position:absolute;inset:auto .5rem .75rem;z-index:5;display:flex;align-items:center;gap:.875rem;border-radius:1.25rem;padding:.875rem 1rem;background:#fbbf24;color:#2a1802;box-shadow:0 20px 60px -12px rgba(251,191,36,.6);animation:nvw-km 6s cubic-bezier(.2,.8,.2,1) both}
@keyframes nvw-km{0%{opacity:0;transform:translateY(40px) scale(.9)}8%,90%{opacity:1;transform:none}100%{opacity:0;transform:translateY(-20px)}}
.nvw-lock{position:fixed;inset:0;z-index:10;display:grid;grid-template-rows:auto 1fr auto;padding:max(env(safe-area-inset-top),1.25rem) 1.25rem max(env(safe-area-inset-bottom),1.5rem);background:#000;color:#fff;touch-action:none;animation:nvw-close .55s cubic-bezier(.6,0,.2,1) both}
.nvw-lock[data-open=true]{animation:nvw-open .5s .32s cubic-bezier(.6,0,.2,1) both}
@keyframes nvw-close{from{clip-path:circle(0 at var(--x,18%) 92%)}to{clip-path:circle(150% at var(--x,18%) 92%)}}
@keyframes nvw-open{from{clip-path:circle(150% at 50% 88%)}to{clip-path:circle(0 at 50% 88%)}}
.nvw-orbit{position:relative;width:min(80vw,52vh,22rem);aspect-ratio:1;display:grid;place-items:center}
.nvw-orbit>svg{position:absolute;inset:0;width:100%;height:100%}
.nvw-orbit .nvw-meters{font-size:clamp(3.4rem,min(17vw,12vh),5.4rem)}
.nvw-spin{transform-origin:100px 100px;animation:nvw-spin var(--lap,8s) linear infinite}
@keyframes nvw-spin{to{transform:rotate(360deg)}}
.nvw-hold{--p:0}
.nvw-hold .shackle{transform:translateY(calc(var(--p)*-1.6px))}
.nvw-hold[data-open=true]{--p:0;background:#34d399!important;color:#04110c}
.nvw-scan{width:100%;height:.375rem;border-radius:99px;overflow:hidden;background:rgba(255,255,255,.16)}
.nvw-scan>i{display:block;height:100%;border-radius:99px;background:var(--c);transition:width .6s ease,background .6s ease}
@media (min-width:900px){
.nvw-live{max-width:none;padding:0 2.5rem;grid-template-columns:minmax(0,1fr) 25rem;grid-template-rows:auto minmax(0,1fr) auto;column-gap:2rem}
.nvw-live>.nvw-top{grid-column:1/-1}
.nvw-live>.nvw-mid{grid-row:2/4}
.nvw-live>.nvw-sheet{grid-column:2;grid-row:2/4;align-self:end}
.nvw-panel{height:12rem}
.nvw-km{inset:auto auto 1rem 1rem}
.nvw-trail::after{background:linear-gradient(180deg,rgba(4,9,17,.72),rgba(4,9,17,.35) 24%,transparent 36%,transparent 60%,rgba(4,9,17,.75)),linear-gradient(90deg,transparent 45%,rgba(4,9,17,.8))}
}
@media (max-height:720px) and (max-width:899px){.nvw-panel{height:7.25rem}.nvw-main3 dd{font-size:1.375rem}}
@media (prefers-reduced-motion: reduce){.nvw-anim,.nvw-in,.nvw-live *,.nvw-lock,.nvw-lock *{animation:none!important}}
`;

const hhmmss = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, "0");
  return `${h ? `${h}:` : ""}${mm}:${String(sec).padStart(2, "0")}`;
};

/** Camada de tela cheia (acima de toda a página, abaixo das caixas de confirmação). */
export function WorkoutShell({
  children,
  label,
  moving = false,
}: {
  children: ReactNode;
  label: string;
  moving?: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // iPhone: ao caminhar o aparelho "balança" e o iOS mostra "Desfazer Digitação" se algum campo
    // da página ainda guarda histórico de digitação. Durante o treino tiramos o foco e
    // desativamos os campos que ficaram por baixo (e devolvemos tudo ao sair).
    (document.activeElement as HTMLElement | null)?.blur?.();
    const fields = Array.from(
      document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        "input:not([disabled]), textarea:not([disabled])",
      ),
    );
    for (const field of fields) field.disabled = true;
    const editable = Array.from(document.querySelectorAll<HTMLElement>("[contenteditable='true']"));
    for (const el of editable) el.setAttribute("contenteditable", "false");
    return () => {
      document.body.style.overflow = prev;
      for (const field of fields) field.disabled = false;
      for (const el of editable) el.setAttribute("contenteditable", "true");
    };
  }, []);
  if (!mounted) return null;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="nv-dark nv-round fixed inset-0 z-[11000] !max-h-none overflow-hidden bg-[#050b14] text-white"
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      <style>{CSS}</style>
      <div aria-hidden="true" className="absolute inset-0">
        <img
          src={BG}
          alt=""
          className="nvw-anim absolute inset-0 size-full object-cover opacity-55"
          style={{ animation: "nvw-pan 40s ease-in-out infinite alternate" }}
        />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(5,11,20,.55)_0%,rgba(5,11,20,.82)_38%,rgba(5,11,20,.96)_70%,#050b14_100%)]" />
        <div
          className="nvw-anim absolute -top-32 left-1/2 size-[34rem] -translate-x-1/2 rounded-full blur-3xl"
          style={{
            background: moving ? "rgba(16,185,129,.28)" : "rgba(56,189,248,.18)",
            animation: "nvw-glow 4s ease-in-out infinite",
            transition: "background 1s ease",
          }}
        />
      </div>
      <div
        className="relative flex h-full flex-col overflow-y-auto overscroll-contain"
        style={{
          paddingTop: "max(env(safe-area-inset-top), 12px)",
          paddingBottom: "max(env(safe-area-inset-bottom), 14px)",
        }}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

function SignalBars({ accuracy, lost }: { accuracy?: number; lost: boolean }) {
  const level =
    lost || !accuracy ? 0 : accuracy <= 8 ? 4 : accuracy <= 15 ? 3 : accuracy <= 30 ? 2 : 1;
  return (
    <span
      className="inline-flex items-end gap-[3px]"
      aria-label={lost ? "Sem sinal de GPS" : `Sinal do GPS ${level} de 4`}
    >
      {[1, 2, 3, 4].map((n) => (
        <i
          key={n}
          className="w-[4px] rounded-full transition-colors duration-500"
          style={{
            height: 4 + n * 3,
            background:
              n <= level
                ? level >= 3
                  ? "#34d399"
                  : level === 2
                    ? "#fbbf24"
                    : "#f87171"
                : "rgba(255,255,255,.2)",
          }}
        />
      ))}
    </span>
  );
}

/** Botão que exige segurar por alguns instantes (evita toques acidentais). */
function HoldButton({
  ms,
  onDone,
  children,
  className,
  ringColor,
  label,
  open = false,
}: {
  ms: number;
  onDone: () => void;
  children: ReactNode;
  className: string;
  ringColor: string;
  label: string;
  open?: boolean;
}) {
  const [p, setP] = useState(0);
  const raf = useRef<number | null>(null);
  const start = useRef(0);
  const stop = () => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
    setP(0);
  };
  const tick = () => {
    const v = Math.min(1, (performance.now() - start.current) / ms);
    setP(v);
    if (v >= 1) {
      stop();
      navigator.vibrate?.(40);
      onDone();
      return;
    }
    raf.current = requestAnimationFrame(tick);
  };
  useEffect(() => stop, []);
  return (
    <button
      type="button"
      aria-label={label}
      className={`nvw-hold relative ${className}`}
      data-open={open}
      style={open ? undefined : ({ "--p": p } as CSSProperties)}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        start.current = performance.now();
        raf.current = requestAnimationFrame(tick);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onDone();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg
        viewBox="0 0 100 100"
        className="pointer-events-none absolute -inset-1.5 size-[calc(100%+12px)] -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="50"
          cy="50"
          r="47"
          fill="none"
          stroke={ringColor}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray="295.3"
          strokeDashoffset={295.3 * (1 - p)}
        />
      </svg>
      {children}
    </button>
  );
}

/** Desenho do percurso feito até agora. */
function RouteLive({
  path,
  live,
  marks,
  gpsLost,
}: {
  path: ReturnType<typeof routePath>;
  live: boolean;
  marks: { x: number; y: number; label: string }[];
  gpsLost: boolean;
}) {
  if (!path.d || !path.start || !path.end)
    return (
      <p className="grid h-full place-items-center px-6 text-center text-[13px] text-white/75">
        {gpsLost ? "Aguardando o sinal voltar…" : "Comece a se mover para desenhar o percurso."}
      </p>
    );
  const [ex, ey] = path.end;
  return (
    <svg viewBox="0 0 340 130" className="size-full" role="img" aria-label="Percurso ao vivo">
      <path
        d={path.d}
        fill="none"
        stroke="#34d399"
        strokeOpacity=".2"
        strokeWidth="13"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={path.d}
        fill="none"
        stroke="#34d399"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={path.start[0]}
        cy={path.start[1]}
        r="5"
        fill="#050b14"
        stroke="#34d399"
        strokeWidth="3"
      />
      {marks.map((m) => (
        <g key={m.label}>
          <circle cx={m.x} cy={m.y} r="9" fill="#0b1220" stroke="#fbbf24" strokeWidth="2" />
          <text
            x={m.x}
            y={m.y + 3.4}
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="800"
            fill="#fde68a"
          >
            {m.label}
          </text>
        </g>
      ))}
      {live && (
        <circle
          cx={ex}
          cy={ey}
          r="10"
          fill="#fff"
          className="nvw-anim"
          style={{
            transformOrigin: `${ex}px ${ey}px`,
            animation: "nvw-ring 1.6s ease-out infinite",
          }}
        />
      )}
      <circle cx={ex} cy={ey} r="6.5" fill="#fff" stroke="#34d399" strokeWidth="3.5" />
    </svg>
  );
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .filter((_, i, all) => i === 0 || i === all.length - 1)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
const br = (n: number, digits: number) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

const VOICE_KEY = "nv-workout-voice";
/** Avisos falados do treino; desligados até a pessoa ativar. */
function useVoice() {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(VOICE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const speak = (text: string) => {
    if (!("speechSynthesis" in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "pt-BR";
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  };
  return {
    on,
    say: (text: string) => on && speak(text),
    toggle: () => {
      const next = !on;
      setOn(next);
      try {
        localStorage.setItem(VOICE_KEY, next ? "1" : "0");
      } catch {
        /* sem armazenamento: vale só para este treino */
      }
      if (next) speak("Avisos por voz ligados.");
      else window.speechSynthesis?.cancel();
    },
  };
}

/** Metros da tela a cada quadro, entre uma leitura do GPS e outra. */
function useOdometer(distanceKm: number, speed: number, live: boolean) {
  const ref = useRef<Odometer>({ meters: distanceKm * 1000, speed });
  const now = useRef({ confirmed: distanceKm * 1000, speed, live });
  now.current = { confirmed: distanceKm * 1000, speed, live };
  const [meters, setMeters] = useState(Math.floor(distanceKm * 1000));
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const tick = (t: number) => {
      const dt = Math.min(0.25, (t - last) / 1000);
      last = t;
      const q = now.current;
      const o = ref.current;
      o.meters = advanceMeters(o.meters, q.confirmed, q.speed, dt, q.live);
      o.speed = q.live ? q.speed : 0;
      setMeters(Math.floor(o.meters + 0.01));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  return { ref, meters };
}

/** Número com algarismos que giram a cada metro. */
function Meters({ value }: { value: number }) {
  const text = value.toLocaleString("pt-BR");
  return (
    <p className="nvw-meters" role="img" aria-label={`${text} metros percorridos`}>
      {text.split("").map((ch, i) => {
        const key = text.length - i;
        return /\d/.test(ch) ? (
          <span key={key} className="nvw-roll" aria-hidden="true">
            <i style={{ transform: `translateY(-${Number(ch)}em)` }}>
              {"0123456789".split("").map((n) => (
                <b key={n}>{n}</b>
              ))}
            </i>
          </span>
        ) : (
          <span key={key} aria-hidden="true">
            {ch}
          </span>
        );
      })}
      <small aria-hidden="true">m</small>
    </p>
  );
}

const signalOf = (accuracy?: number) =>
  !accuracy
    ? { pct: 12, color: "#38bdf8", text: "Procurando os satélites…" }
    : accuracy <= 10
      ? { pct: 100, color: "#34d399", text: `Sinal ótimo, precisão de ${Math.round(accuracy)} m` }
      : accuracy <= 20
        ? { pct: 75, color: "#34d399", text: `Sinal bom, precisão de ${Math.round(accuracy)} m` }
        : accuracy <= 35
          ? {
              pct: 50,
              color: "#fbbf24",
              text: `Sinal fraco, precisão de ${Math.round(accuracy)} m. Vá para um lugar aberto.`,
            }
          : {
              pct: 25,
              color: "#f87171",
              text: `Sinal ruim, precisão de ${Math.round(accuracy)} m. Saia de perto de prédios.`,
            };

export function WorkoutReady({
  name,
  type,
  onType,
  onStart,
  onCancel,
  countdown,
  accuracy,
  denied = false,
  onRetryGps,
}: {
  name: string;
  type: string;
  onType: (t: string) => void;
  onStart: () => void;
  onCancel: () => void;
  countdown: number | null;
  accuracy?: number;
  denied?: boolean;
  onRetryGps: () => void;
}) {
  const t = WORKOUT_TYPES.find((x) => x.value === type) ?? WORKOUT_TYPES[0];
  const still = useRef<Odometer>({ meters: 0, speed: 0 });
  const signal = signalOf(accuracy);
  const trail = (
    <TrailView
      type={type}
      odometer={still}
      live={false}
      drift={countdown === null ? 0.7 : 1.6}
      marks={false}
    />
  );
  if (countdown !== null) {
    return (
      <>
        {trail}
        <div className="relative z-[1] grid flex-1 place-items-center">
          <div className="text-center">
            <p className="text-lg font-bold">Prepare-se{name ? `, ${firstName(name)}` : ""}</p>
            <p
              key={countdown}
              className="nvw-anim mt-2 text-[9rem] font-black leading-none tabular-nums"
              style={{ animation: "nvw-count 1s ease-out both" }}
            >
              {countdown || "Vai!"}
            </p>
            <p className="mt-4 text-sm font-semibold text-white/80">{signal.text}</p>
          </div>
        </div>
      </>
    );
  }
  return (
    <>
      {trail}
      <div className="relative z-[1] mx-auto flex w-full max-w-md flex-1 flex-col px-5">
        <div className="flex items-center justify-between">
          <div className="nvw-who" style={{ "--c": "#34d399" } as CSSProperties}>
            <span aria-hidden="true">{initials(name) || <Footprints size={18} />}</span>
            <span className="min-w-0">
              <strong className="block truncate text-[15px]">{name || "Seu treino"}</strong>
              <span className="block text-[13px] text-white/75">Treino com GPS</span>
            </span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancelar"
            className="nvw-btn nvw-glass grid size-11 place-items-center rounded-full"
          >
            <X size={18} />
          </button>
        </div>
        <div className="nvw-in mt-auto pt-10">
          <h2 className="text-4xl font-extrabold leading-tight">
            Pronto para {t.value === "ciclismo" ? "o" : "a"} {t.label.toLowerCase()}?
          </h2>
          <div
            className="mt-5 grid grid-cols-3 gap-2"
            role="radiogroup"
            aria-label="Tipo de atividade"
          >
            {WORKOUT_TYPES.map((o) => {
              const on = o.value === type;
              const Icon = o.icon;
              return (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => onType(o.value)}
                  className={`nvw-btn flex flex-col items-center gap-1.5 rounded-2xl py-3 text-[13px] font-bold ${
                    on ? "bg-emerald-400 text-emerald-950" : "nvw-glass text-white"
                  }`}
                >
                  <Icon size={21} /> {o.label}
                </button>
              );
            })}
          </div>
          <div
            className="nvw-glass mt-3 rounded-2xl p-3.5"
            style={{ "--c": denied ? "#f87171" : signal.color } as CSSProperties}
          >
            <p className="flex items-center gap-2 text-[13px] font-semibold" role="status">
              <Satellite size={17} className="shrink-0" style={{ color: "var(--c)" }} />
              {denied
                ? "A localização está bloqueada. Libere nas permissões do navegador."
                : signal.text}
            </p>
            {denied ? (
              <button
                type="button"
                onClick={onRetryGps}
                className="nvw-btn mt-2.5 h-10 w-full rounded-xl bg-white/15 text-sm font-bold"
              >
                Tentar de novo
              </button>
            ) : (
              <div className="nvw-scan mt-2.5" aria-hidden="true">
                <i style={{ width: `${signal.pct}%` }} />
              </div>
            )}
          </div>
          <p className="mt-3 text-[13px] text-white/80">
            Parou, o tempo pausa sozinho. Voltou a andar, ele continua. Mantenha o aplicativo aberto
            durante o treino.
          </p>
          <button
            type="button"
            onClick={onStart}
            disabled={denied}
            className="nvw-btn mt-4 inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-400 text-base font-extrabold text-emerald-950 disabled:opacity-50"
          >
            <Play size={20} fill="currentColor" /> Iniciar {t.label.toLowerCase()}
          </button>
        </div>
      </div>
    </>
  );
}

/** Cadeado com a alça que sobe enquanto se segura e abre ao soltar. */
const Padlock = ({ open, size = 28 }: { open: boolean; size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path
      className="shackle"
      d={open ? "M7.5 11V6.5a4.5 4.5 0 0 1 8.8-1.3" : "M7.5 11V7.5a4.5 4.5 0 0 1 9 0V11"}
    />
    <rect x="4.5" y="11" width="15" height="10" rx="2.6" fill="currentColor" stroke="none" />
  </svg>
);

function LockScreen({
  name,
  label,
  color,
  statusText,
  live,
  meters,
  elapsed,
  pace,
  speed,
  onUnlock,
}: {
  name: string;
  label: string;
  color: string;
  statusText: string;
  live: boolean;
  meters: number;
  elapsed: number;
  pace: string;
  speed: number;
  onUnlock: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState(0);
  const inKm = (meters % 1000) / 1000;
  useEffect(() => {
    if (!open) return undefined;
    const t = window.setTimeout(onUnlock, 820);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const block = (e: ReactPointerEvent) => {
    e.stopPropagation();
    if (!(e.target as HTMLElement).closest(".nvw-hold")) setHint((n) => n + 1);
  };
  return (
    <div
      className="nvw-lock"
      data-open={open}
      role="group"
      aria-label="Tela bloqueada"
      style={{ "--c": color } as CSSProperties}
      onPointerDown={block}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-[15px] font-bold">{name || label}</p>
        <p className="shrink-0 text-[13px] font-semibold" style={{ color }}>
          {statusText}
        </p>
      </div>
      <div className="grid place-items-center content-center gap-6">
        <div className="nvw-orbit">
          <svg viewBox="0 0 200 200" aria-hidden="true">
            <circle cx="100" cy="100" r="92" fill="none" stroke="#ffffff1c" strokeWidth="5" />
            <circle
              cx="100"
              cy="100"
              r="92"
              fill="none"
              stroke={color}
              strokeWidth="5"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${Math.max(0.01, inKm * 100)} 101`}
              transform="rotate(-90 100 100)"
            />
            {live && (
              <g
                className="nvw-spin"
                style={{ "--lap": `${Math.max(2.5, 14 / Math.max(1, speed))}s` } as CSSProperties}
              >
                <circle cx="100" cy="18" r="3.5" fill="#fff" />
              </g>
            )}
          </svg>
          <div className="text-center">
            <Meters value={meters} />
            <p className="mt-2 text-sm font-semibold text-white/75">
              faltam {1000 - (meters % 1000)} m para o km {Math.floor(meters / 1000) + 1}
            </p>
          </div>
        </div>
        <dl className="nvw-main3 w-full max-w-xs text-center">
          {[
            ["Tempo", hhmmss(elapsed)],
            ["Ritmo", pace],
            ["km/h", br(speed * 3.6, 1)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="grid justify-items-center gap-3">
        <HoldButton
          ms={1100}
          onDone={() => setOpen(true)}
          open={open}
          label="Segure para desbloquear"
          ringColor="#34d399"
          className="grid size-20 place-items-center rounded-full bg-white/15 transition-colors duration-300"
        >
          <Padlock open={open} />
        </HoldButton>
        <p
          key={hint}
          className={`text-sm font-semibold ${hint ? "nvw-in text-white" : "text-white/75"}`}
          role="status"
        >
          {open ? "Tela desbloqueada" : "Segure o cadeado para desbloquear"}
        </p>
      </div>
    </div>
  );
}

export function WorkoutLive({
  name,
  type,
  status,
  elapsed,
  distanceKm,
  speed,
  steps = 0,
  cadence = 0,
  accuracy,
  route,
  gpsLost,
  locked,
  onLock,
  onTogglePause,
  onStop,
  stillPrompt,
  onStillHere,
  onFinishNow,
  maxMinutes,
  gapPrompt = null,
  onGap,
}: {
  name: string;
  type: string;
  status: LiveStatus;
  elapsed: number;
  distanceKm: number;
  /** Velocidade filtrada, em m/s. */
  speed: number;
  steps?: number;
  cadence?: number;
  accuracy?: number;
  route: LivePoint[];
  gpsLost: boolean;
  locked: boolean;
  onLock: (v: boolean) => void;
  onTogglePause: () => void;
  onStop: () => void;
  stillPrompt: number | null;
  onStillHere: () => void;
  onFinishNow: () => void;
  maxMinutes: number;
  gapPrompt?: number | null;
  onGap?: (kept: boolean) => void;
}) {
  const t = WORKOUT_TYPES.find((x) => x.value === type) ?? WORKOUT_TYPES[0];
  const Icon = t.icon;
  const [askStop, setAskStop] = useState(false);
  const [tab, setTab] = useState<"metricas" | "percurso" | "parciais">("metricas");
  const [open, setOpen] = useState(true);
  const voice = useVoice();
  const live = status === "moving" && !gpsLost;
  const paused = status === "manual";
  const now = live ? speed : 0;
  const { ref: odometer, meters } = useOdometer(distanceKm, now, live);
  const avgPace = formatPace(distanceKm, elapsed);
  const nowPace = paceLabel(now * 3.6);
  const best = useRef(0);
  if (now > best.current) best.current = now;
  const path = useMemo(() => routePath(route, 340, 130, 18), [route]);
  const remaining = maxMinutes * 60 - elapsed;

  // Cada quilômetro fechado vira uma parcial com o tempo real e um aviso na tela.
  // Treino retomado no meio de um km: o tempo desse trecho não é conhecido.
  const base = useRef({ km: Math.floor(distanceKm), at: elapsed, whole: distanceKm < 0.001 });
  const [splits, setSplits] = useState<{ km: number; seconds: number }[]>([]);
  const [party, setParty] = useState<{ km: number; seconds: number | null } | null>(null);
  useEffect(() => {
    const km = Math.floor(distanceKm);
    if (km <= base.current.km) return;
    const seconds = base.current.whole
      ? Math.round((elapsed - base.current.at) / (km - base.current.km))
      : null;
    base.current = { km, at: elapsed, whole: true };
    if (seconds !== null) setSplits((all) => [...all, { km, seconds }]);
    setParty({ km, seconds });
    navigator.vibrate?.([120, 70, 120, 70, 260]);
    voice.say(
      `${km} ${km === 1 ? "quilômetro" : "quilômetros"}.${seconds === null ? "" : ` Ritmo deste quilômetro: ${Math.floor(seconds / 60)} minutos e ${seconds % 60} segundos.`}`,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [distanceKm]);
  useEffect(() => {
    if (!party) return undefined;
    const id = window.setTimeout(() => setParty(null), 6000);
    return () => window.clearTimeout(id);
  }, [party]);

  // Há quanto tempo está parado.
  const [still, setStill] = useState(0);
  const halted = status === "auto" || status === "manual";
  useEffect(() => {
    setStill(0);
    if (!halted) return undefined;
    const id = window.setInterval(() => setStill((v) => v + 1), 1000);
    return () => window.clearInterval(id);
  }, [halted]);
  const before = useRef(status);
  useEffect(() => {
    if (before.current === status) return;
    if (status === "auto") voice.say("Você parou. Tempo pausado.");
    else if (status === "manual") voice.say("Treino pausado.");
    else if (status === "moving" && before.current !== "searching") voice.say("Continuando.");
    before.current = status;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  // Marcadores de quilômetro no mapa (a cada 500 m nos percursos curtos).
  const kmMarks = useMemo(() => {
    const out: { x: number; y: number; label: string }[] = [];
    if (path.pts.length < 2) return out;
    const step = distanceKm < 2 ? 0.5 : 1;
    let acc = 0;
    let next = step;
    for (let i = 1; i < route.length; i++) {
      acc += haversineKm(route[i - 1], route[i]);
      while (acc >= next && out.length < 40) {
        const [x, y] = path.pts[i] ?? path.pts[path.pts.length - 1];
        out.push({ x, y, label: String(next).replace(".", ",") });
        next += step;
      }
    }
    return out;
  }, [route, path, distanceKm]);

  const look = gpsLost
    ? { text: "Sem sinal de GPS", color: "#f87171" }
    : status === "moving"
      ? {
          text:
            type === "ciclismo"
              ? "Pedalando"
              : type === "corrida" && now >= 1.9
                ? "Correndo"
                : type === "corrida"
                  ? "Em movimento"
                  : "Caminhando",
          color: "#34d399",
        }
      : status === "searching"
        ? { text: "Procurando o GPS", color: "#38bdf8" }
        : status === "auto"
          ? { text: "Parado", color: "#fbbf24" }
          : { text: "Pausado", color: "#fbbf24" };

  const km = meters / 1000;
  const inKm = meters % 1000;
  const slowest = Math.max(1, ...splits.map((s) => s.seconds));
  const kpis: [string, string][] = [
    ["Ritmo agora", nowPace],
    ["Vel. média", elapsed > 20 ? `${br(distanceKm / (elapsed / 3600), 1)} km/h` : "—"],
    ["Mais rápido", best.current > 0 ? `${br(best.current * 3.6, 1)} km/h` : "—"],
    ["Gasto estimado", `${estimateKcal(type, elapsed / 60)} kcal`],
    ...(type === "ciclismo"
      ? ([["Precisão", accuracy ? `${Math.round(accuracy)} m` : "—"]] as [string, string][])
      : ([
          ["Passos", steps ? steps.toLocaleString("pt-BR") : "—"],
          ["Passos por min", cadence ? String(cadence) : "—"],
        ] as [string, string][])),
  ];

  return (
    <>
      <TrailView type={type} odometer={odometer} live={live} cadence={cadence} sleeping={locked} />
      <div className="nvw-live" style={{ "--c": look.color } as CSSProperties} inert={locked}>
        <div className="nvw-top flex items-center gap-2">
          <div className="nvw-who mr-auto" data-live={live}>
            <span aria-hidden="true">{initials(name) || <Icon size={18} />}</span>
            <span className="min-w-0 leading-tight">
              <strong className="block truncate text-[15px]">{name || t.label}</strong>
              <span className="flex items-center gap-1.5 text-[13px] font-semibold">
                <Icon size={14} aria-hidden="true" />
                <span role="status">{look.text}</span>
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={voice.toggle}
            aria-label={voice.on ? "Desligar avisos por voz" : "Ligar avisos por voz"}
            title={voice.on ? "Avisos por voz ligados" : "Avisos por voz desligados"}
            className="nvw-btn nvw-glass grid size-11 place-items-center rounded-full"
          >
            {voice.on ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          <span className="nvw-glass inline-flex h-11 items-center gap-2 rounded-full px-3.5 text-[13px] font-bold">
            <SignalBars accuracy={accuracy} lost={gpsLost} />
            {gpsLost ? "GPS" : accuracy ? `${Math.round(accuracy)} m` : "GPS"}
          </span>
        </div>

        <div className="nvw-mid relative flex min-h-0 flex-col justify-between py-3">
          <div className="text-center">
            <Meters value={meters} />
            <p className="mt-1.5 text-[15px] font-semibold [text-shadow:0_1px_8px_#000]">
              {br(Math.floor(km * 100) / 100, 2)} km · faltam {1000 - inKm} m para o km{" "}
              {Math.floor(km) + 1}
            </p>
            <div className="nvw-rail mx-auto max-w-md" aria-hidden="true">
              {Array.from({ length: 10 }, (_, i) => {
                const v = Math.max(0, Math.min(1, (inKm - i * 100) / 100));
                return (
                  <i key={`${Math.floor(km)}-${i}`} data-full={v === 1}>
                    <b style={{ transform: `scaleX(${v})` }} />
                  </i>
                );
              })}
            </div>
          </div>
          <div className="mt-auto min-h-[4.75rem]">
            {gpsLost ? (
              <div className="nvw-in nvw-glass mx-auto flex max-w-sm items-start gap-2.5 rounded-2xl p-3 text-[13px]">
                <TriangleAlert size={18} className="mt-0.5 shrink-0 text-rose-300" />
                <p>
                  <strong className="block">O sinal do GPS caiu</strong>A distância volta a contar
                  quando o sinal retornar. Vá para um lugar aberto.
                </p>
              </div>
            ) : halted ? (
              <div className="nvw-still nvw-in">
                <span className="nvw-breath" aria-hidden="true" />
                <p className="text-sm font-bold">
                  {paused ? "Pausado" : "Parado"} há {hhmmss(still)}
                </p>
              </div>
            ) : null}
          </div>
          {party && (
            <div className="nvw-km" role="status">
              <Trophy size={30} className="shrink-0" aria-hidden="true" />
              <p className="leading-tight">
                <strong className="block text-xl font-extrabold">
                  {party.km} {party.km === 1 ? "quilômetro" : "quilômetros"}!
                </strong>
                <span className="text-sm font-semibold">
                  {party.seconds === null
                    ? `Em ${hhmmss(elapsed)} de treino`
                    : `Este km levou ${hhmmss(party.seconds)}`}
                </span>
              </p>
            </div>
          )}
        </div>

        <div className="nvw-sheet">
          <div className="nvw-glass rounded-3xl p-3">
            <dl className="nvw-main3 pb-2.5 text-center">
              <div>
                <dt>Tempo</dt>
                <dd>{hhmmss(elapsed)}</dd>
              </div>
              <div>
                <dt>Ritmo médio</dt>
                <dd>
                  {avgPace}
                  <small>/km</small>
                </dd>
              </div>
              <div>
                <dt>Velocidade</dt>
                <dd>
                  {br(now * 3.6, 1)}
                  <small>km/h</small>
                </dd>
              </div>
            </dl>
            <div className="nvw-tabs" role="tablist" aria-label="Detalhes do treino">
              {(
                [
                  ["metricas", "Métricas"],
                  ["percurso", "Percurso"],
                  ["parciais", "Parciais"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={open && tab === id}
                  onClick={() => {
                    setOpen(!(open && tab === id));
                    setTab(id);
                  }}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                aria-label={open ? "Recolher detalhes" : "Abrir detalhes"}
                aria-expanded={open}
                onClick={() => setOpen(!open)}
              >
                <ChevronDown
                  size={18}
                  className="transition-transform duration-300"
                  style={{ transform: open ? "none" : "rotate(180deg)" }}
                />
              </button>
            </div>
            <div className="nvw-drawer" data-open={open} inert={!open}>
              <div>
                <div className="nvw-panel">
                  {tab === "metricas" && (
                    <dl className="nvw-kpis">
                      {kpis.map(([k, v]) => (
                        <div key={k}>
                          <dt>{k}</dt>
                          <dd>{v}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {tab === "percurso" && (
                    <RouteLive path={path} live={live} marks={kmMarks} gpsLost={gpsLost} />
                  )}
                  {tab === "parciais" &&
                    (splits.length ? (
                      <ol className="nvw-splits" aria-label="Tempo de cada quilômetro">
                        {[...splits].reverse().map((s) => (
                          <li key={s.km}>
                            <span>km {s.km}</span>
                            <i style={{ width: `${(s.seconds / slowest) * 100}%` }} />
                            <span>{hhmmss(s.seconds)}</span>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="grid h-full place-items-center px-6 text-center text-[13px] text-white/75">
                        O tempo de cada quilômetro aparece aqui. Faltam {1000 - inKm} m para o
                        próximo.
                      </p>
                    ))}
                </div>
              </div>
            </div>
            {remaining <= 15 * 60 && (
              <p className="pt-2 text-center text-xs font-semibold text-amber-200">
                Encerra sozinho em {Math.max(0, Math.ceil(remaining / 60))} min (limite de{" "}
                {Math.round(maxMinutes / 60)} h)
              </p>
            )}
          </div>

          <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <button
              type="button"
              onClick={() => {
                navigator.vibrate?.(40);
                onLock(true);
              }}
              className="nvw-btn mx-auto flex flex-col items-center gap-1 text-xs font-semibold text-white/80"
            >
              <span className="nvw-glass grid size-14 place-items-center rounded-full">
                <Lock size={20} />
              </span>
              Bloquear
            </button>
            <button
              type="button"
              onClick={onTogglePause}
              aria-label={paused ? "Retomar treino" : "Pausar treino"}
              className="nvw-btn relative grid size-[4.75rem] place-items-center rounded-full"
              style={{ background: paused ? "#34d399" : "#fff", color: "#04110c" }}
            >
              {live && (
                <span
                  aria-hidden="true"
                  className="nvw-anim absolute inset-0 rounded-full ring-4 ring-emerald-300/70"
                  style={{ animation: "nvw-ring 1.8s ease-out infinite" }}
                />
              )}
              {paused ? (
                <Play size={30} fill="currentColor" />
              ) : (
                <Pause size={30} fill="currentColor" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setAskStop(true)}
              className="nvw-btn mx-auto flex flex-col items-center gap-1 text-xs font-semibold text-white/80"
            >
              <span className="grid size-14 place-items-center rounded-full bg-rose-600 text-white">
                <Square size={18} fill="currentColor" />
              </span>
              Encerrar
            </button>
          </div>
        </div>
      </div>

      {askStop && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-black/75 p-5 backdrop-blur-sm">
          <div className="nvw-in w-full max-w-sm rounded-3xl bg-[#0d1626] p-5 text-center ring-1 ring-white/15">
            <h3 className="text-xl font-extrabold">Encerrar o treino?</h3>
            <p className="mt-1 text-[15px] text-white/75">
              {br(distanceKm, 2)} km em {hhmmss(elapsed)}. O treino será salvo no prontuário.
            </p>
            <div className="mt-5 grid gap-2">
              <button
                type="button"
                onClick={() => {
                  setAskStop(false);
                  onStop();
                }}
                className="nvw-btn h-12 rounded-2xl bg-rose-600 text-base font-extrabold text-white"
              >
                Encerrar treino
              </button>
              <button
                type="button"
                onClick={() => setAskStop(false)}
                className="nvw-btn h-11 rounded-2xl bg-white/10 text-base font-semibold"
              >
                Continuar treinando
              </button>
            </div>
          </div>
        </div>
      )}

      {locked && (
        <LockScreen
          name={name}
          label={t.label}
          color={look.color}
          statusText={look.text}
          live={live}
          meters={meters}
          elapsed={elapsed}
          pace={avgPace}
          speed={now}
          onUnlock={() => onLock(false)}
        />
      )}

      {/* Voltou depois de sair da tela */}
      {gapPrompt !== null && stillPrompt === null && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-black/70 p-5 backdrop-blur-sm">
          <div className="nvw-in w-full max-w-sm rounded-3xl bg-[#0d1626] p-5 text-center ring-1 ring-white/15">
            <span className="mx-auto grid size-14 place-items-center rounded-full bg-sky-400/15 text-sky-300">
              <Satellite size={26} />
            </span>
            <h3 className="mt-3 text-xl font-extrabold">Você saiu da tela</h3>
            <p className="mt-1 text-sm text-white/70">
              Ficou cerca de <strong className="text-white">{gapPrompt} min</strong> fora do app.
              Com a tela desligada o GPS não registra o percurso. Continuou treinando nesse tempo?
            </p>
            <div className="mt-5 grid gap-2">
              <button
                type="button"
                onClick={() => onGap?.(true)}
                className="nvw-btn h-12 rounded-2xl bg-emerald-400 font-extrabold text-emerald-950"
              >
                Sim, contar esse tempo
              </button>
              <button
                type="button"
                onClick={() => onGap?.(false)}
                className="nvw-btn h-11 rounded-2xl bg-white/10 font-semibold"
              >
                Não, descontar
              </button>
            </div>
            <p className="mt-3 text-[11px] text-white/50">
              Dica: deixe a tela ligada e use o cadeado para não tocar sem querer.
            </p>
          </div>
        </div>
      )}

      {/* Inatividade */}
      {stillPrompt !== null && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-black/70 p-5 backdrop-blur-sm">
          <div className="nvw-in w-full max-w-sm rounded-3xl bg-[#0d1626] p-5 text-center ring-1 ring-white/15">
            <span className="mx-auto grid size-14 place-items-center rounded-full bg-amber-400/15 text-amber-300">
              <TriangleAlert size={26} />
            </span>
            <h3 className="mt-3 text-xl font-extrabold">Ainda está treinando?</h3>
            <p className="mt-1 text-sm text-white/70">
              Você está parado há um tempo. Se não responder, o treino será encerrado em{" "}
              <strong className="tabular-nums text-white">{stillPrompt}s</strong> para não ficar
              ligado à toa.
            </p>
            <div className="mt-5 grid gap-2">
              <button
                type="button"
                onClick={onStillHere}
                className="nvw-btn h-12 rounded-2xl bg-emerald-400 font-extrabold text-emerald-950"
              >
                Continuar treino
              </button>
              <button
                type="button"
                onClick={onFinishNow}
                className="nvw-btn h-11 rounded-2xl bg-white/10 font-semibold"
              >
                Encerrar agora
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
