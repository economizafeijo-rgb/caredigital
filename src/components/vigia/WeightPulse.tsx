import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ChevronRight,
  Expand,
  Flame,
  Minus,
  Scale,
  TrendingDown,
  TrendingUp,
  Utensils,
} from "lucide-react";
import { acreStartOfDay } from "@/lib/acre-time";
import { openArea, pulseOpen } from "@/lib/care-now";
import { foodPhoto } from "@/lib/food-photo";
import {
  minutesToBurn,
  pulseCurve,
  pulseState,
  weightPulse,
  type Pulse,
  type PulseFood,
  type PulseState,
} from "@/lib/weight-pulse";
import { FoodPhoto } from "./FoodPhoto";
import { Sheet } from "./Sheet";
import { kgText, weightNow } from "./useBodyLive";

const HOUR = 3_600_000;
const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");
const n1 = (v: number) =>
  v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const signed = (g: number, text = n0) => `${g > 0 ? "+" : g < 0 ? "−" : ""}${text(Math.abs(g))} g`;
const clock = (ms: number) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Rio_Branco",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ms));
const span = (min: number) =>
  min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`;

const SAY: Record<PulseState, { word: string; icon: typeof Minus; text: string }> = {
  ganhando: {
    word: "Ganhando",
    icon: TrendingUp,
    text: "Hoje entrou mais energia do que o corpo gastou até agora.",
  },
  perdendo: {
    word: "Perdendo",
    icon: TrendingDown,
    text: "Hoje o corpo já gastou mais do que você comeu até agora.",
  },
  estavel: {
    word: "Estável",
    icon: Minus,
    text: "O que você comeu e o que o corpo gastou estão empatados.",
  },
};

/** Peso ao vivo, refeito a cada segundo a partir da última conta do vigia. */
export function usePulse(): Pulse | null | undefined {
  const w = weightNow.use();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!w) return undefined;
    setNow(Date.now());
    const t = window.setInterval(() => !document.hidden && setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [w]);
  return useMemo(() => (w ? weightPulse(w.live, w.today, w.at, now) : w), [w, now]);
}

/** Balança de dois pratos: gasto de um lado, comida do outro. Pende para o lado que pesa mais. */
export function PulseScale({ pulse, className = "" }: { pulse: Pulse; className?: string }) {
  const id = useId();
  const turn = 15 * Math.tanh(pulse.grams / 90);
  const rad = (turn * Math.PI) / 180;
  const arm = 62;
  const dx = arm * (1 - Math.cos(rad));
  const dy = arm * Math.sin(rad);
  const last = pulse.foods.at(-1);
  const photo = last ? foodPhoto(last.name) : null;
  const pan = (x: number) => (
    <>
      <path d={`M${x} 34 L${x - 25} 88 M${x} 34 L${x + 25} 88`} className="nv-pw-string" />
      <path
        d={`M${x - 29} 88 H${x + 29} Q${x + 22} 103 ${x} 103 Q${x - 22} 103 ${x - 29} 88Z`}
        fill={`url(#${id}m)`}
      />
    </>
  );
  return (
    <svg
      viewBox="0 0 200 150"
      className={`nv-pw-scale ${className}`}
      data-state={pulse.state}
      role="img"
      aria-label={`Balança: ${SAY[pulse.state].word.toLowerCase()} peso hoje`}
    >
      <defs>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f1f5f9" />
          <stop offset="0.5" stopColor="#94a3b8" />
          <stop offset="1" stopColor="#475569" />
        </linearGradient>
        <linearGradient id={`${id}p`} x1="0" x2="1">
          <stop offset="0" stopColor="#475569" />
          <stop offset="0.4" stopColor="#e2e8f0" />
          <stop offset="1" stopColor="#475569" />
        </linearGradient>
        <clipPath id={`${id}c`}>
          <circle cx="162" cy="70" r="18" />
        </clipPath>
      </defs>
      <ellipse cx="100" cy="143" rx="44" ry="5" className="nv-pw-shadow" />
      <path d="M64 142 Q66 130 92 128 V40 H108 V128 Q134 130 136 142Z" fill={`url(#${id}p)`} />
      <g className="nv-pw-move" style={{ transform: `translate(${dx}px, ${-dy}px)` }}>
        {pan(38)}
        <circle cx="38" cy="70" r="18" className="nv-pw-burn" />
        <Flame x={27} y={58} width={22} height={22} className="nv-pw-flame" />
      </g>
      <g className="nv-pw-move" style={{ transform: `translate(${-dx}px, ${dy}px)` }}>
        {pan(162)}
        <circle cx="162" cy="70" r="18" className="nv-pw-food" />
        {photo ? (
          <image
            key={last?.id}
            href={photo}
            x="144"
            y="52"
            width="36"
            height="36"
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${id}c)`}
            className="nv-pw-drop"
          />
        ) : (
          <Utensils x={152} y={60} width={20} height={20} className="nv-pw-fork" />
        )}
      </g>
      <g className="nv-pw-move nv-pw-beam" style={{ transform: `rotate(${turn}deg)` }}>
        <rect x="34" y="30.5" width="132" height="7" rx="3.5" fill={`url(#${id}m)`} />
      </g>
      <circle cx="100" cy="34" r="8" fill={`url(#${id}m)`} />
      <circle cx="100" cy="34" r="3.2" className="nv-pw-pin" />
    </svg>
  );
}

function Badge({ pulse }: { pulse: Pulse }) {
  const s = SAY[pulse.state];
  const Icon = s.icon;
  return (
    <span className="nv-pw-badge" data-state={pulse.state}>
      <Icon size={14} aria-hidden="true" /> {s.word}
    </span>
  );
}

/** "+42 g" que aparece quando um consumo novo entra na conta. */
function useNewFood(pulse: Pulse | null | undefined) {
  const seen = useRef<number | null>(null);
  const [fresh, setFresh] = useState<PulseFood | null>(null);
  const count = pulse?.foods.length;
  useEffect(() => {
    if (count === undefined) return undefined;
    const was = seen.current;
    seen.current = count;
    const food = pulse?.foods.at(-1);
    if (was === null || count <= was || !food) return undefined;
    setFresh(food);
    const t = window.setTimeout(() => setFresh(null), 6000);
    return () => window.clearTimeout(t);
    // Só a chegada de um registro interessa, não cada segundo da conta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  return fresh;
}

export function PulseWidget() {
  const pulse = usePulse();
  const fresh = useNewFood(pulse);
  const open = () => pulseOpen.set(true);
  if (!pulse)
    return (
      <button type="button" className="nv-tw-empty" onClick={open}>
        {pulse === null ? "Registre seu peso para começar" : "Calculando…"}
      </button>
    );
  return (
    <button
      type="button"
      className="nv-pw-w"
      onClick={open}
      aria-label={`Peso ao vivo: ${kgText(pulse.kg)} kg, ${SAY[pulse.state].word.toLowerCase()}, ${signed(pulse.grams)} hoje. Ver detalhes`}
    >
      <PulseScale pulse={pulse} />
      <span className="nv-pw-line">
        <strong>{kgText(pulse.kg, 2)} kg</strong>
        <Badge pulse={pulse} />
      </span>
      <span className="nv-pw-line">
        <small>{fresh ? `Entrou ${signed(fresh.grams)}` : `${signed(pulse.grams, n1)} hoje`}</small>
        <small>
          Ver mais <ChevronRight size={12} aria-hidden="true" />
        </small>
      </span>
    </button>
  );
}

export function PulseRing({
  children,
}: {
  children: (r: { text: string; ratio: number | null }) => React.ReactElement;
}) {
  const pulse = usePulse();
  return children(
    pulse
      ? { text: signed(pulse.grams), ratio: 0.5 + 0.5 * Math.tanh(pulse.grams / 90) }
      : { text: "Peso", ratio: 0 },
  );
}

/** Faixa do painel ao vivo, sempre à vista. */
export function PulseStrip({ onOpen }: { onOpen: () => void }) {
  const pulse = usePulse();
  const fresh = useNewFood(pulse);
  if (!pulse) return null;
  return (
    <button
      type="button"
      className="lv-pulse"
      data-state={pulse.state}
      onClick={onOpen}
      aria-label={`Peso ao vivo: ${kgText(pulse.kg)} kg, ${SAY[pulse.state].word.toLowerCase()}, ${signed(pulse.grams)} hoje. Ver detalhes`}
    >
      <PulseScale pulse={pulse} />
      <span className="lv-pulse-kg">
        <small>Peso ao vivo</small>
        <strong>{kgText(pulse.kg, 2)} kg</strong>
      </span>
      <Badge pulse={pulse} />
      <span className="lv-pulse-fact">
        <small>Saldo de hoje</small>
        <b>{signed(pulse.grams, n1)}</b>
      </span>
      <span className="lv-pulse-fact" data-wide="">
        <small>Comeu</small>
        <b>{n0(pulse.eaten)} kcal</b>
      </span>
      <span className="lv-pulse-fact" data-wide="">
        <small>Corpo gastou</small>
        <b>{n1(pulse.burned)} kcal</b>
      </span>
      {fresh && (
        <span className="lv-pulse-new" role="status">
          {fresh.name}: {signed(fresh.grams)}
        </span>
      )}
      <Expand size={16} aria-hidden="true" className="lv-pulse-go" />
    </button>
  );
}

/** Tudo sobre o peso de hoje: a balança, a curva do dia e o efeito de cada alimento. */
export function PulseSheet({ onClose, over }: { onClose: () => void; over?: boolean }) {
  const pulse = usePulse();
  const [pick, setPick] = useState<string | null>(null);
  const food = pulse?.foods.find((f) => f.id === pick) ?? null;
  const go = (area: "peso" | "alimentacao") => {
    onClose();
    openArea(area);
  };
  return (
    <Sheet
      title="Peso ao vivo"
      width={820}
      over={over}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={() => go("peso")}
            className="inline-flex items-center rounded-xl bg-muted px-4 text-sm font-semibold"
          >
            Registrar peso
          </button>
          <button
            type="button"
            onClick={() => go("alimentacao")}
            className="inline-flex items-center rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground"
          >
            Registrar refeição
          </button>
        </>
      }
    >
      {pulse ? (
        <div className="nv-pw">
          <div className="nv-pw-top">
            <PulseScale pulse={pulse} />
            <div>
              <Badge pulse={pulse} />
              <p className="nv-pw-kg">
                {kgText(pulse.kg, 2)} <span>kg</span>
              </p>
              <p className="nv-pw-say">{SAY[pulse.state].text}</p>
              <p className="nv-pw-note">
                Estimativa entre {kgText(pulse.lo)} e {kgText(pulse.hi)} kg
              </p>
            </div>
          </div>
          <dl className="nv-pw-facts">
            <div>
              <dt>{pulse.logged ? "Comeu" : "Comeu (pela sua média)"}</dt>
              <dd>{n0(pulse.eaten)} kcal</dd>
            </div>
            <div>
              <dt>Corpo gastou</dt>
              <dd>{n1(pulse.burned)} kcal</dd>
            </div>
            <div>
              <dt>Saldo de hoje</dt>
              <dd>{signed(pulse.grams, n1)}</dd>
            </div>
            <div>
              <dt>Previsão até meia-noite</dt>
              <dd>{signed(pulse.end)}</dd>
            </div>
          </dl>
          <Curve pulse={pulse} pick={food} onPick={setPick} />
          {!pulse.logged && (
            <p className="nv-pw-say">
              Há poucos registros hoje, então uso a sua média para continuar estimando. Registre o
              que comeu e a conta se ajusta na hora.
            </p>
          )}
          {pulse.foods.length > 0 && (
            <ul className="nv-pw-foods" aria-label="Efeito de cada alimento de hoje">
              {[...pulse.foods].reverse().map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    aria-pressed={f.id === pick}
                    onClick={() => setPick(f.id === pick ? null : f.id)}
                  >
                    <FoodPhoto name={f.name} className="size-10" />
                    <span>
                      <b>{f.name}</b>
                      <small>
                        {f.id === pick
                          ? `O corpo leva ${span(minutesToBurn(f.kcal, pulse.burnPerMin))} para gastar`
                          : `${clock(f.at)} · ${n0(f.kcal)} kcal`}
                      </small>
                    </span>
                    <strong>{signed(f.grams)}</strong>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="nv-pw-note">
            Os gramas são a energia que vira ou deixa de ser reserva do corpo, não o peso da comida.
            A balança também oscila com água, sal e idas ao banheiro.
          </p>
        </div>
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

const H = 172;
const PAD = { l: 44, r: 14, t: 14, b: 24 };
/** Curva do dia: sobe a cada refeição, desce enquanto o corpo gasta; pontilhado é a previsão. */
function Curve({
  pulse,
  pick,
  onPick,
}: {
  pulse: Pulse;
  pick: PulseFood | null;
  onPick: (id: string | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(700);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    if (!box.current || typeof ResizeObserver === "undefined") return undefined;
    const o = new ResizeObserver(([e]) => setW(Math.max(260, e.contentRect.width)));
    o.observe(box.current);
    return () => o.disconnect();
  }, []);
  const from = acreStartOfDay(new Date(pulse.at - 5 * HOUR).toISOString().slice(0, 10)).getTime();
  const pts = pulseCurve(pulse, from);
  const all = [...pts.map((p) => p.g), pulse.end, 0];
  const room = Math.max(12, (Math.max(...all) - Math.min(...all)) * 0.12);
  const hi = Math.max(...all) + room;
  const lo = Math.min(...all) - room;
  const x = (t: number) => PAD.l + ((t - from) / (24 * HOUR)) * (w - PAD.l - PAD.r);
  const y = (g: number) => PAD.t + ((hi - g) / (hi - lo)) * (H - PAD.t - PAD.b);
  const step = [20, 50, 100, 200, 500].find((s) => (hi - lo) / s <= 5) ?? 1000;
  const ticks: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t);
  /** Saldo num instante já vivido. */
  const value = (t: number) => {
    let i = pts.length - 1;
    while (i > 0 && pts[i].t > t) i--;
    const a = pts[i];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    return b.t === a.t ? a.g : a.g + ((b.g - a.g) * (t - a.t)) / (b.t - a.t);
  };
  const cursor = pick ? pick.at : at;
  const g = cursor === null ? null : value(cursor);
  const move = (px: number) => {
    const t = from + ((px - PAD.l) / Math.max(1, w - PAD.l - PAD.r)) * 24 * HOUR;
    onPick(null);
    setAt(Math.max(from, Math.min(pulse.at, t)));
  };
  return (
    <div className="nv-pw-curve">
      <p aria-live="polite">
        {cursor !== null && g !== null ? (
          <>
            <b>{clock(cursor)}</b> {signed(g)} ({SAY[pulseState(g)].word.toLowerCase()})
            {pick && ` depois de ${pick.name}`}
          </>
        ) : (
          "Saldo do dia em gramas. Arraste para ver cada hora."
        )}
      </p>
      <div
        ref={box}
        role="slider"
        tabIndex={0}
        aria-label="Saldo do dia por hora. Use as setas para percorrer."
        aria-valuemin={0}
        aria-valuemax={Math.round((pulse.at - from) / 60_000)}
        aria-valuenow={Math.round(((cursor ?? pulse.at) - from) / 60_000)}
        aria-valuetext={`${clock(cursor ?? pulse.at)}: ${signed(g ?? pulse.grams)}`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e.clientX - e.currentTarget.getBoundingClientRect().left);
        }}
        onPointerMove={(e) =>
          (e.buttons || e.pointerType === "mouse") &&
          move(e.clientX - e.currentTarget.getBoundingClientRect().left)
        }
        onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}
        onKeyDown={(e) => {
          const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
          if (!by) return;
          e.preventDefault();
          onPick(null);
          setAt(Math.max(from, Math.min(pulse.at, (cursor ?? pulse.at) + (by * HOUR) / 2)));
        }}
      >
        <svg width={w} height={H} aria-hidden="true">
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={PAD.l}
                x2={w - PAD.r}
                y1={y(t)}
                y2={y(t)}
                data-zero={t === 0 || undefined}
              />
              <text x={PAD.l - 7} y={y(t) + 4} textAnchor="end">
                {t > 0 ? "+" : t < 0 ? "−" : ""}
                {Math.abs(t)}
              </text>
            </g>
          ))}
          {[0, 6, 12, 18, 24].map((h) => (
            <text
              key={h}
              x={x(from + h * HOUR)}
              y={H - 5}
              textAnchor={h === 0 ? "start" : h === 24 ? "end" : "middle"}
            >
              {h}h
            </text>
          ))}
          <line
            className="nv-pw-next"
            x1={x(pulse.at)}
            y1={y(pulse.grams)}
            x2={x(from + 24 * HOUR)}
            y2={y(pulse.end)}
          />
          <polyline
            className="nv-pw-path"
            data-guess={!pulse.logged || undefined}
            points={pts.map((p) => `${x(p.t)},${y(p.g)}`).join(" ")}
          />
          {pulse.logged &&
            pulse.foods.map((f) => (
              <circle
                key={f.id}
                cx={x(f.at)}
                cy={y(value(f.at))}
                r={pick?.id === f.id ? 6 : 4}
                className="nv-pw-meal"
              />
            ))}
          {cursor !== null && g !== null && (
            <g className="nv-pw-cursor">
              <line x1={x(cursor)} x2={x(cursor)} y1={PAD.t} y2={H - PAD.b} />
              <circle cx={x(cursor)} cy={y(g)} r="5" />
            </g>
          )}
          <circle
            cx={x(pulse.at)}
            cy={y(pulse.grams)}
            r="6"
            className="nv-pw-now"
            style={{ "--at": `${x(pulse.at)}px ${y(pulse.grams)}px` } as CSSProperties}
          />
        </svg>
      </div>
    </div>
  );
}
