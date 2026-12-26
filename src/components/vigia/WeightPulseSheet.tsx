import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Pause, Play, Radio, Scale } from "lucide-react";
import { acreStartOfDay } from "@/lib/acre-time";
import type { DayEffect } from "@/lib/body-live";
import { openArea } from "@/lib/care-now";
import { foodPhoto } from "@/lib/food-photo";
import {
  minutesToBurn,
  pulseAt,
  pulseCurve,
  pulseHours,
  pulsePace,
  pulseState,
  type Pulse,
  type PulseFood,
} from "@/lib/weight-pulse";
import { FoodPhoto } from "./FoodPhoto";
import { Sheet } from "./Sheet";
import { kgText, weightNow } from "./useBodyLive";
import {
  Badge,
  clock,
  n0,
  n1,
  PulseScale,
  SAY,
  signed,
  span,
  useNewFood,
  usePulse,
} from "./WeightPulse";

const HOUR = 3_600_000;
/** Rever o dia inteiro leva este tempo. */
const REPLAY_MS = 9000;
const n3 = (v: number) =>
  v.toLocaleString("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

/** Peso ao vivo: a balança 3D, o relógio do dia e os gráficos andam juntos. */
export function PulseSheet({ onClose, over }: { onClose: () => void; over?: boolean }) {
  const pulse = usePulse(250);
  const go = (area: "peso" | "alimentacao") => {
    onClose();
    openArea(area);
  };
  return (
    <Sheet
      title="Balança ao vivo"
      width={1080}
      over={over}
      onClose={onClose}
      footer={
        <>
          <p className="nv-pw-note nv-pw-foot">
            Estimativa pela energia, não pelo peso da comida. Água, sal e banheiro também mexem na
            balança.
          </p>
          <button
            type="button"
            onClick={() => go("peso")}
            className="inline-flex items-center rounded-xl bg-muted px-4 text-sm font-semibold max-sm:flex-1 max-sm:justify-center"
          >
            Registrar peso
          </button>
          <button
            type="button"
            onClick={() => go("alimentacao")}
            className="inline-flex items-center rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground max-sm:flex-1 max-sm:justify-center"
          >
            Registrar refeição
          </button>
        </>
      }
    >
      {pulse ? (
        <Panel pulse={pulse} />
      ) : (
        <div className="nv-pw nv-pw-none" role="status">
          <Scale size={56} strokeWidth={1.4} aria-hidden="true" />
          <p className="nv-pw-say">
            {pulse === null
              ? "Falta o seu primeiro peso. Registre uma vez e a balança passa a acompanhar o dia sozinha."
              : "Calculando o seu peso de agora. Se demorar, confira a internet."}
          </p>
        </div>
      )}
    </Sheet>
  );
}

function Panel({ pulse }: { pulse: Pulse }) {
  const from = acreStartOfDay(new Date(pulse.at - 5 * HOUR).toISOString().slice(0, 10)).getTime();
  /** Horário escolhido; sem ele, tudo acompanha o agora. */
  const [at, setAt] = useState<number | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const fresh = useNewFood(pulse);
  const end = useRef(pulse.at);
  end.current = pulse.at;

  useEffect(() => {
    if (!playing) return undefined;
    let raf = 0;
    let before = 0;
    let part = 0;
    const step = (now: number) => {
      if (before) part += Math.min(100, now - before) / REPLAY_MS;
      before = now;
      if (part >= 1) {
        setPlaying(false);
        setAt(null);
        return;
      }
      setAt(from + (end.current - from) * part);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, from]);

  const choose = useCallback((t: number | null, food: string | null = null) => {
    setPlaying(false);
    setAt(t);
    setPick(food);
  }, []);
  const pickFood = (f: PulseFood) => (pick === f.id ? choose(null) : choose(f.at, f.id));

  const m = pulseAt(pulse, from, at ?? pulse.at);
  const state = pulseState(m.grams);
  const kg = pulse.kg - (pulse.grams - m.grams) / 1000;
  const pace = pulsePace(pulse);
  // Gráficos não precisam ser redesenhados quatro vezes por segundo.
  const beat = Math.floor(pulse.at / 5000);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const slow = useMemo(() => pulse, [beat, pulse.foods.length, pulse.logged]);
  const [whole, mili] = n3(Math.abs(m.grams)).split(",");

  return (
    <div className="nv-pw">
      <section className="nv-pw-stage" data-state={state} aria-label="Balança do dia">
        <div
          className="nv-pw-pan"
          data-side="left"
          style={{ "--c": "#38bdf8" } as React.CSSProperties}
        >
          <i />
          Corpo gastou
          <b>{n1(m.burned)} kcal</b>
        </div>
        <PulseScale moment={m} pick={pick} />
        <div
          className="nv-pw-pan"
          data-side="right"
          style={{ "--c": "#f59e0b" } as React.CSSProperties}
        >
          <i />
          {pulse.logged ? "Você comeu" : "Comeu (sua média)"}
          <b>{n0(m.eaten)} kcal</b>
        </div>
        {fresh && at === null && (
          <span key={fresh.id} className="nv-pw-pop" role="status">
            {fresh.name.slice(0, 22)} {signed(fresh.grams)}
          </span>
        )}
        <div className="nv-pw-read">
          <div>
            <Badge state={state} />
            <p className="nv-pw-kg">
              {kgText(kg, 2)} <span>kg</span>
            </p>
            <small>
              Entre {kgText(pulse.lo)} e {kgText(pulse.hi)} kg
            </small>
          </div>
          <div className="nv-pw-live">
            <small>{at === null ? "Saldo de hoje, ao vivo" : `Saldo às ${clock(m.t)}`}</small>
            <b>
              {m.grams > 0 ? "+" : "−"}
              {whole}
              <em>,{mili}</em> g
            </b>
            <small>{at === null ? `−${n1(pace.perHour)} g a cada hora` : SAY[state].word}</small>
          </div>
        </div>
        <div className="nv-pw-time">
          <button
            type="button"
            onClick={() => {
              setPick(null);
              setPlaying(!playing);
            }}
          >
            {playing ? <Pause size={15} /> : <Play size={15} />}
            {playing ? "Pausar" : "Rever o dia"}
          </button>
          <input
            type="range"
            aria-label="Horário do dia"
            aria-valuetext={`${clock(m.t)}: ${signed(m.grams)}`}
            min={0}
            max={Math.max(1, Math.floor((pulse.at - from) / 60_000))}
            value={Math.floor((m.t - from) / 60_000)}
            onChange={(e) => {
              const t = from + Number(e.target.value) * 60_000;
              choose(t >= pulse.at - 60_000 ? null : t);
            }}
          />
          {at === null ? (
            <output className="nv-pw-dot">agora</output>
          ) : (
            <button type="button" onClick={() => choose(null)} aria-label="Voltar para agora">
              <Radio size={14} /> {clock(m.t)}
            </button>
          )}
        </div>
      </section>

      <section className="nv-pw-side">
        <dl className="nv-pw-facts">
          <div>
            <dt>{pace.last ? "Desde a refeição" : "Desde a meia-noite"}</dt>
            <dd>{pace.last ? `−${n1(pace.last.grams)} g` : `−${n1(pulse.burned / 7.7)} g`}</dd>
            <small>
              {span(Math.floor(pace.last ? pace.last.minutes : (pulse.at - from) / 60_000))}{" "}
              gastando
            </small>
          </div>
          <div>
            <dt>Para empatar</dt>
            <dd>
              {"at" in pace.even
                ? pace.even.at < from + 24 * HOUR
                  ? `às ${clock(pace.even.at)}`
                  : "só amanhã"
                : `${n0(pace.even.kcal)} kcal`}
            </dd>
            <small>{"at" in pace.even ? "se não comer mais" : "comendo agora"}</small>
          </div>
          <div>
            <dt>Até meia-noite</dt>
            <dd>{signed(pulse.end)}</dd>
            <small>no seu costume</small>
          </div>
        </dl>
        <Charts pulse={slow} from={from} at={at} pick={pick} onAt={choose} onFood={pickFood} />
      </section>

      {pulse.foods.length > 0 ? (
        <ul className="nv-pw-foods" aria-label="Efeito de cada alimento de hoje">
          {[...pulse.foods].reverse().map((f) => (
            <li key={f.id}>
              <button type="button" aria-pressed={f.id === pick} onClick={() => pickFood(f)}>
                <FoodPhoto name={f.name} className="size-9" />
                <span>
                  <b>{f.name}</b>
                  <small>
                    {f.id === pick
                      ? `${span(minutesToBurn(f.kcal, pulse.burnPerMin))} para gastar`
                      : `${clock(f.at)} · ${n0(f.kcal)} kcal`}
                  </small>
                </span>
                <strong>{signed(f.grams)}</strong>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="nv-pw-say col-span-full">
          Nenhuma refeição registrada hoje. Registre o que comeu e ela cai no prato na hora.
        </p>
      )}
    </div>
  );
}

const TABS = [
  ["saldo", "Saldo"],
  ["horas", "Por hora"],
  ["dias", "14 dias"],
] as const;
type Tab = (typeof TABS)[number][0];

type ChartProps = {
  pulse: Pulse;
  from: number;
  at: number | null;
  pick: string | null;
  onAt: (t: number | null, food?: string | null) => void;
  onFood: (f: PulseFood) => void;
};
function Charts(p: ChartProps) {
  const [tab, setTab] = useState<Tab>("saldo");
  const [day, setDay] = useState<string | null>(null);
  const effects = weightNow.use()?.live.effects;
  const days = useMemo(() => (effects ?? []).slice(-14), [effects]);
  const hours = useMemo(() => pulseHours(p.pulse, p.from), [p.pulse, p.from]);
  const hour = p.at === null ? null : Math.min(23, Math.floor((p.at - p.from) / HOUR));

  let say: ReactNode;
  if (tab === "saldo") {
    const food = p.pulse.foods.find((f) => f.id === p.pick);
    const m = p.at === null ? null : pulseAt(p.pulse, p.from, p.at);
    say = m ? (
      <>
        <b>{clock(m.t)}</b> {signed(m.grams)}
        {food
          ? ` depois de ${food.name.slice(0, 26)}`
          : `, ${SAY[pulseState(m.grams)].word.toLowerCase()}`}
      </>
    ) : (
      "Toque num horário ou numa refeição"
    );
  } else if (tab === "horas") {
    const h = hour === null ? null : hours[hour];
    say = h ? (
      <>
        <b>
          {h.h}h às {h.h + 1}h
        </b>{" "}
        entrou {n0(h.in)} g, gastou {n1(h.out)} g
      </>
    ) : (
      "O que entrou e o que o corpo gastou"
    );
  } else {
    const e = days.find((d) => d.day === day);
    say = e ? (
      <>
        <b>{short(e.day)}</b>{" "}
        {e.logged
          ? `comeu ${n0(e.kcal)}, gastou ${n0(e.burn)} kcal: ${signed(net(e))}`
          : "sem registros suficientes"}
      </>
    ) : (
      "Saldo de cada dia. Toque para ver"
    );
  }
  return (
    <div className="nv-pw-chart">
      <header>
        <p aria-live="polite">{say}</p>
        <div className="nv-pw-tabs" role="group" aria-label="Tipo de gráfico">
          {TABS.map(([k, label]) => (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>
              {label}
            </button>
          ))}
        </div>
      </header>
      {tab === "saldo" && <Balance {...p} />}
      {tab === "horas" && (
        <Hours
          hours={hours}
          on={hour}
          onHour={(h) =>
            p.onAt(h === null ? null : Math.min(p.pulse.at, p.from + (h + 1) * HOUR - 1))
          }
        />
      )}
      {tab === "dias" && <Days days={days} on={day} onDay={setDay} />}
    </div>
  );
}

function useSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, set] = useState({ w: 480, h: 200 });
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === "undefined") return undefined;
    const o = new ResizeObserver(([e]) =>
      set({ w: Math.max(240, e.contentRect.width), h: Math.max(120, e.contentRect.height) }),
    );
    o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return [ref, size] as const;
}
const PAD = { l: 38, r: 12, t: 16, b: 20 };
const axis = (g: number) => `${g > 0 ? "+" : g < 0 ? "−" : ""}${Math.abs(g)}`;
function ticksOf(lo: number, hi: number, most = 5) {
  const step = [5, 10, 20, 50, 100, 200, 500].find((s) => (hi - lo) / s <= most) ?? 1000;
  const out: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) out.push(t);
  return out;
}
const Grid = ({ ticks, y, w }: { ticks: number[]; y: (g: number) => number; w: number }) => (
  <g className="grid">
    {ticks.map((t) => (
      <g key={t}>
        <line x1={PAD.l} x2={w - PAD.r} y1={y(t)} y2={y(t)} data-zero={t === 0 || undefined} />
        <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end">
          {axis(t)}
        </text>
      </g>
    ))}
  </g>
);
const press = (fn: () => void) => ({
  role: "button",
  tabIndex: 0,
  onClick: fn,
  onKeyDown: (e: KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    e.stopPropagation();
    fn();
  },
});

/** Curva do dia: laranja acima do zero, azul abaixo; as refeições aparecem com a foto. */
function Balance({ pulse, from, at, pick, onAt, onFood }: ChartProps) {
  const id = useId();
  const [box, { w, h }] = useSize();
  const [hover, setHover] = useState<number | null>(null);
  const pts = pulseCurve(pulse, from);
  const close = from + 24 * HOUR;
  // Quanto mais longe a previsão, maior a dúvida.
  const doubt = 6 + ((close - pulse.at) / HOUR) * 2.2;
  const all = [...pts.map((p) => p.g), pulse.end + doubt, pulse.end - doubt, 0];
  const room = Math.max(10, (Math.max(...all) - Math.min(...all)) * 0.14);
  const hi = Math.max(...all) + room;
  const lo = Math.min(...all) - room * 0.6;
  const x = (t: number) => PAD.l + ((t - from) / (24 * HOUR)) * (w - PAD.l - PAD.r);
  const y = (g: number) => PAD.t + ((hi - g) / (hi - lo)) * (h - PAD.t - PAD.b);
  const zero = y(0);
  const line = pts.map((p) => `${x(p.t).toFixed(1)},${y(p.g).toFixed(1)}`).join(" L");
  const area = `M${x(from)},${zero} L${line} L${x(pulse.at)},${zero}Z`;
  const cursor = at ?? hover;
  const g = cursor === null ? null : pulseAt(pulse, from, cursor).grams;
  const timeAt = (e: { clientX: number; currentTarget: Element }) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    const t = from + ((px - PAD.l) / Math.max(1, w - PAD.l - PAD.r)) * 24 * HOUR;
    return Math.max(from, Math.min(pulse.at, t));
  };
  const nowState = pulseState(pulse.grams);
  return (
    <div
      ref={box}
      className="nv-pw-plot"
      role="slider"
      tabIndex={0}
      aria-label="Saldo do dia por hora. Use as setas para percorrer."
      aria-valuemin={0}
      aria-valuemax={Math.round((pulse.at - from) / 60_000)}
      aria-valuenow={Math.round(((at ?? pulse.at) - from) / 60_000)}
      aria-valuetext={`${clock(at ?? pulse.at)}: ${signed(at === null ? pulse.grams : (g ?? 0))}`}
      onPointerDown={(e) => {
        if ((e.target as Element).closest(".nv-pw-pin")) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        onAt(timeAt(e));
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) onAt(timeAt(e));
        else if (e.pointerType === "mouse") setHover(timeAt(e));
      }}
      onPointerLeave={() => setHover(null)}
      onKeyDown={(e) => {
        if (e.key === "Escape" && at !== null) {
          e.stopPropagation();
          onAt(null);
        }
        const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!by) return;
        e.preventDefault();
        const t = (at ?? pulse.at) + (by * HOUR) / 2;
        onAt(t >= pulse.at ? null : Math.max(from, t));
      }}
    >
      <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
        <defs>
          <linearGradient
            id={`${id}u`}
            x1="0"
            x2="0"
            y1={PAD.t}
            y2={zero}
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor="var(--gain)" stopOpacity="0.6" />
            <stop offset="1" stopColor="var(--gain)" stopOpacity="0.08" />
          </linearGradient>
          <linearGradient
            id={`${id}d`}
            x1="0"
            x2="0"
            y1={zero}
            y2={h - PAD.b}
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor="var(--loss)" stopOpacity="0.08" />
            <stop offset="1" stopColor="var(--loss)" stopOpacity="0.6" />
          </linearGradient>
          <clipPath id={`${id}a`}>
            <rect x="0" y="0" width={w} height={Math.max(0, zero)} />
          </clipPath>
          <clipPath id={`${id}b`}>
            <rect x="0" y={zero} width={w} height={Math.max(0, h - zero)} />
          </clipPath>
        </defs>
        <Grid ticks={ticksOf(lo, hi)} y={y} w={w} />
        {[0, 6, 12, 18, 24].map((k) => (
          <text
            key={k}
            x={x(from + k * HOUR)}
            y={h - 4}
            textAnchor={k === 0 ? "start" : k === 24 ? "end" : "middle"}
          >
            {k}h
          </text>
        ))}
        <path
          className="nv-pw-cone"
          d={`M${x(pulse.at)},${y(pulse.grams)} L${x(close)},${y(pulse.end + doubt)} V${y(pulse.end - doubt)}Z`}
        />
        <path
          className="nv-pw-next"
          d={`M${x(pulse.at)},${y(pulse.grams)} L${x(close)},${y(pulse.end)}`}
        />
        {(
          [
            ["a", "u", "var(--gain)"],
            ["b", "d", "var(--loss)"],
          ] as const
        ).map(([clip, fill, stroke]) => (
          <g key={clip} clipPath={`url(#${id}${clip})`}>
            <path d={area} fill={`url(#${id}${fill})`} />
            <path
              d={`M${line}`}
              className="nv-pw-line-in"
              data-guess={!pulse.logged || undefined}
              style={{ stroke }}
            />
          </g>
        ))}
        {cursor !== null && g !== null && (
          <g className="nv-pw-cursor">
            <line x1={x(cursor)} x2={x(cursor)} y1={PAD.t} y2={h - PAD.b} />
            <circle cx={x(cursor)} cy={y(g)} r="5" />
            {at === null && (
              <text
                className="strong"
                x={x(cursor) + (x(cursor) > w - 110 ? -8 : 8)}
                y={PAD.t + 2}
                textAnchor={x(cursor) > w - 110 ? "end" : "start"}
              >
                {clock(cursor)} · {signed(g)}
              </text>
            )}
          </g>
        )}
        <g data-state={nowState}>
          <circle cx={x(pulse.at)} cy={y(pulse.grams)} r="7" className="nv-pw-halo" />
          <circle cx={x(pulse.at)} cy={y(pulse.grams)} r="5.5" className="nv-pw-now" />
        </g>
        {pulse.logged &&
          groupFoods(pulse.foods, (24 * HOUR * 26) / w).map((list) => {
            const f = list.reduce((a, b) => (b.kcal > a.kcal ? b : a));
            const on = list.some((i) => i.id === pick);
            const cx = Math.max(PAD.l + 12, x(f.at));
            const cy = Math.max(
              PAD.t + 4,
              y(pulseAt(pulse, from, list[list.length - 1].at).grams) - 2,
            );
            const src = foodPhoto(f.name);
            const next = list[(list.findIndex((i) => i.id === pick) + 1) % list.length];
            return (
              <g
                key={f.id}
                className="nv-pw-pin"
                data-on={on || undefined}
                aria-label={`${list.map((i) => i.name).join(", ")} às ${clock(f.at)}`}
                {...press(() => onFood(list.length > 1 ? next : f))}
              >
                <circle cx={cx} cy={cy} r={on ? 15 : 12} />
                {src && (
                  <>
                    <clipPath id={`${id}${f.id}`}>
                      <circle cx={cx} cy={cy} r={on ? 13.5 : 10.5} />
                    </clipPath>
                    <image
                      href={src}
                      x={cx - 15}
                      y={cy - 15}
                      width="30"
                      height="30"
                      preserveAspectRatio="xMidYMid slice"
                      clipPath={`url(#${id}${f.id})`}
                    />
                  </>
                )}
                {list.length > 1 && (
                  <text className="strong" x={cx + 14} y={cy - 6}>
                    {list.length}
                  </text>
                )}
              </g>
            );
          })}
      </svg>
    </div>
  );
}
/** Refeições muito próximas viram um marcador só; tocar de novo passa para a próxima. */
function groupFoods(foods: PulseFood[], gap: number) {
  const out: PulseFood[][] = [];
  for (const f of foods) {
    const last = out.at(-1);
    if (last && f.at - last[0].at < gap) last.push(f);
    else out.push([f]);
  }
  return out;
}

/** Barras espelhadas: o que entrou para cima, o que o corpo gastou para baixo. */
function Hours({
  hours,
  on,
  onHour,
}: {
  hours: ReturnType<typeof pulseHours>;
  on: number | null;
  onHour: (h: number | null) => void;
}) {
  const [box, { w, h }] = useSize();
  const up = Math.max(20, ...hours.map((k) => k.in)) * 1.12;
  const down = Math.max(up * 0.22, ...hours.map((k) => k.out * 1.3));
  const y = (g: number) => PAD.t + ((up - g) / (up + down)) * (h - PAD.t - PAD.b);
  const slot = (w - PAD.l - PAD.r) / 24;
  const bar = Math.max(4, slot - 4);
  return (
    <div ref={box} className="nv-pw-plot">
      <svg viewBox={`0 0 ${w} ${h}`} role="group" aria-label="Entrada e gasto por hora">
        <Grid ticks={ticksOf(-down, up)} y={y} w={w} />
        {hours.map((k) => {
          const x = PAD.l + k.h * slot;
          return (
            <g
              key={k.h}
              className="nv-pw-bar"
              data-on={on === k.h || undefined}
              opacity={on === null || on === k.h ? 1 : 0.55}
              aria-label={`${k.h}h: entrou ${n0(k.in)} g, gastou ${n1(k.out)} g`}
              {...(k.past ? press(() => onHour(on === k.h ? null : k.h)) : {})}
            >
              <rect
                className="hit"
                x={x}
                y={PAD.t}
                width={slot}
                height={h - PAD.t - PAD.b}
                rx="4"
              />
              {k.in > 0 && (
                <>
                  <rect
                    x={x + (slot - bar) / 2}
                    y={y(k.in)}
                    width={bar}
                    height={y(0) - y(k.in)}
                    rx="3"
                    fill="var(--gain)"
                  />
                  <text className="strong" x={x + slot / 2} y={y(k.in) - 4} textAnchor="middle">
                    {n0(k.in)}
                  </text>
                </>
              )}
              {k.out > 0 && (
                <rect
                  x={x + (slot - bar) / 2}
                  y={y(0) + 1}
                  width={bar}
                  height={Math.max(2, y(-k.out) - y(0))}
                  rx="3"
                  fill="var(--loss)"
                />
              )}
              {k.h % 6 === 0 && (
                <text x={x + slot / 2} y={h - 4} textAnchor="middle">
                  {k.h}h
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

const net = (e: DayEffect) => (e.kcal - e.burn) / 7.7;
const short = (day: string) => `${day.slice(8)}/${day.slice(5, 7)}`;
/** Saldo de cada dia: acima do zero ganhou reserva, abaixo gastou. */
function Days({
  days,
  on,
  onDay,
}: {
  days: DayEffect[];
  on: string | null;
  onDay: (d: string | null) => void;
}) {
  const [box, { w, h }] = useSize();
  const all = days.filter((d) => d.logged).map(net);
  const hi = Math.max(20, ...all) * 1.18;
  const lo = Math.min(-20, ...all) * 1.18;
  const y = (g: number) => PAD.t + ((hi - g) / (hi - lo)) * (h - PAD.t - PAD.b);
  const slot = (w - PAD.l - PAD.r) / Math.max(1, days.length);
  const bar = Math.min(30, slot * 0.66);
  return (
    <div ref={box} className="nv-pw-plot">
      <svg viewBox={`0 0 ${w} ${h}`} role="group" aria-label="Saldo dos últimos 14 dias">
        <Grid ticks={ticksOf(lo, hi)} y={y} w={w} />
        {days.map((d, i) => {
          const g = net(d);
          const x = PAD.l + i * slot;
          const last = i === days.length - 1;
          return (
            <g
              key={d.day}
              className="nv-pw-bar"
              data-on={on === d.day || undefined}
              opacity={on === null || on === d.day ? 1 : 0.55}
              aria-label={`${short(d.day)}: ${d.logged ? signed(g) : "sem registros"}`}
              {...press(() => onDay(on === d.day ? null : d.day))}
            >
              <rect
                className="hit"
                x={x}
                y={PAD.t}
                width={slot}
                height={h - PAD.t - PAD.b}
                rx="4"
              />
              {d.logged ? (
                <rect
                  x={x + (slot - bar) / 2}
                  y={Math.min(y(0), y(g))}
                  width={bar}
                  height={Math.max(2, Math.abs(y(g) - y(0)))}
                  rx="4"
                  fill={g > 0 ? "var(--gain)" : "var(--loss)"}
                />
              ) : (
                <circle cx={x + slot / 2} cy={y(0)} r="3" fill="var(--muted-foreground)" />
              )}
              {(w > 420 || i % 2 === (days.length - 1) % 2) && (
                <text
                  className={last ? "strong" : undefined}
                  x={x + slot / 2}
                  y={h - 4}
                  textAnchor="middle"
                >
                  {last ? "hoje" : d.day.slice(8)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
