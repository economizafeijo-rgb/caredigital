import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ChevronRight,
  Expand,
  Flame,
  Minus,
  TrendingDown,
  TrendingUp,
  Utensils,
} from "lucide-react";
import { pulseOpen } from "@/lib/care-now";
import { foodPhoto } from "@/lib/food-photo";
import {
  pulseState,
  weightPulse,
  type Moment,
  type Pulse,
  type PulseFood,
  type PulseState,
} from "@/lib/weight-pulse";
import { RealObject, type Weigh } from "./objects/RealObject";
import { kgText, weightNow } from "./useBodyLive";

export const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");
export const n1 = (v: number) =>
  v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const signed = (g: number, text = n0) =>
  `${g > 0 ? "+" : g < 0 ? "−" : ""}${text(Math.abs(g))} g`;
export const clock = (ms: number) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Rio_Branco",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ms));
export const span = (min: number) =>
  min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`;

export const SAY: Record<PulseState, { word: string; icon: typeof Minus; text: string }> = {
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
export function usePulse(every = 1000): Pulse | null | undefined {
  const w = weightNow.use();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!w) return undefined;
    setNow(Date.now());
    const t = window.setInterval(() => !document.hidden && setNow(Date.now()), every);
    return () => window.clearInterval(t);
  }, [w, every]);
  return useMemo(() => (w ? weightPulse(w.live, w.today, w.at, now) : w), [w, now]);
}

/** Últimas refeições que cabem no prato e o quanto a haste pende. */
export function weighOf(
  m: Pick<Moment, "burned" | "grams" | "foods">,
  pick: string | null = null,
): Weigh {
  return {
    turn: 0.3 * Math.tanh(m.grams / 90),
    burn: m.burned,
    items: m.foods.map((f) => ({ key: f.id, src: foodPhoto(f.name), kcal: f.kcal })),
    pick,
  };
}
/** Balança 3D de dois pratos: pesos de aço (gasto) contra as refeições. Pende para quem pesa mais. */
export function PulseScale({
  moment,
  pick = null,
  className = "",
}: {
  moment: Pick<Moment, "burned" | "grams" | "foods"> & { state?: PulseState };
  pick?: string | null;
  className?: string;
}) {
  // A conta corre várias vezes por segundo; a balança só é avisada quando algo se mexe de verdade.
  const key = `${Math.round(moment.grams * 4)}|${Math.round(moment.burned / 2)}|${moment.foods.length}|${moment.foods.at(-1)?.id}|${pick}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const weigh = useMemo(() => weighOf(moment, pick), [key]);
  const word = SAY[pulseState(moment.grams)].word.toLowerCase();
  return (
    <RealObject
      kind="balance"
      level={1}
      color="#14b8a6"
      weigh={weigh}
      label={`Balança: ${word} peso hoje`}
      className={`nv-pw-3d ${className}`}
      fallback={<FlatScale moment={moment} className={className} />}
    />
  );
}

/** Desenho simples da balança, só para aparelhos sem 3D. */
function FlatScale({
  moment: pulse,
  className,
}: {
  moment: Pick<Moment, "grams" | "foods">;
  className: string;
}) {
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
      data-state={pulseState(pulse.grams)}
      role="img"
      aria-label={`Balança: ${SAY[pulseState(pulse.grams)].word.toLowerCase()} peso hoje`}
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
      <circle cx="100" cy="34" r="3.2" className="nv-pw-hub" />
    </svg>
  );
}

export function Badge({ state }: { state: PulseState }) {
  const s = SAY[state];
  const Icon = s.icon;
  return (
    <span className="nv-pw-badge" data-state={state}>
      <Icon size={14} aria-hidden="true" /> {s.word}
    </span>
  );
}

/** "+42 g" que aparece quando um consumo novo entra na conta. */
export function useNewFood(pulse: Pulse | null | undefined) {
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
      aria-label={`Balança ao vivo: ${kgText(pulse.kg)} kg, ${SAY[pulse.state].word.toLowerCase()}, ${signed(pulse.grams)} hoje. Ver detalhes`}
    >
      <PulseScale moment={pulse} />
      <span className="nv-pw-line">
        <strong>{kgText(pulse.kg, 2)} kg</strong>
        <Badge state={pulse.state} />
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

const EMPTY = { grams: 0, burned: 0, foods: [] };
/** Faixa do painel ao vivo, sempre à vista. */
export function PulseStrip({ onOpen = () => pulseOpen.set(true) }: { onOpen?: () => void }) {
  const pulse = usePulse();
  const fresh = useNewFood(pulse);
  if (!pulse)
    return (
      <button type="button" className="lv-pulse" onClick={onOpen}>
        <PulseScale moment={EMPTY} />
        <span className="lv-pulse-start">
          <b>Balança ao vivo</b>
          <small>
            {pulse === null
              ? "Registre o seu peso uma vez e ela passa a acompanhar o dia."
              : "Calculando o seu peso de agora."}
          </small>
        </span>
        <Expand size={16} aria-hidden="true" className="lv-pulse-go" />
      </button>
    );
  return (
    <button
      type="button"
      className="lv-pulse"
      data-state={pulse.state}
      onClick={onOpen}
      aria-label={`Balança ao vivo: ${kgText(pulse.kg)} kg, ${SAY[pulse.state].word.toLowerCase()}, ${signed(pulse.grams)} hoje. Ver detalhes`}
    >
      <PulseScale moment={pulse} />
      <span className="lv-pulse-kg">
        <small>Balança ao vivo</small>
        <strong>{kgText(pulse.kg, 2)} kg</strong>
      </span>
      <Badge state={pulse.state} />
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
