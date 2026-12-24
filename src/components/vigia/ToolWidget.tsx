import { useEffect, useState, type CSSProperties } from "react";
import { Check, CloudSun, Pause, Play, RotateCcw } from "lucide-react";
import { ALERT_SERVICES } from "@/lib/alerts";
import { nextCare, openArea, quickTimer, setQuickTimer, type NextCare } from "@/lib/care-now";
import { feel, useHourlyTemps } from "@/lib/weather";
import { PulseRing, PulseWidget } from "./WeightPulse";
import type { ToolKey } from "./widgets";

/** Relógio de um segundo, só enquanto alguém está olhando. */
export function useSecond(on = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return undefined;
    setNow(Date.now());
    const t = window.setInterval(() => !document.hidden && setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [on]);
  return now;
}
export const clockAt = (ms: number) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Rio_Branco",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ms));
/** "agora", "em 12 min", "em 2 h 05". */
export function until(at: number, now: number) {
  const min = Math.ceil((at - now) / 60_000);
  if (min <= 0) return "agora";
  if (min < 60) return `em ${min} min`;
  return `em ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
}
export const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

function Next() {
  const list = nextCare.use();
  const now = useSecond();
  if (!list.length)
    return (
      <p className="nv-tw-empty">
        <Check size={18} aria-hidden="true" /> Nada pendente por agora
      </p>
    );
  return (
    <ul className="nv-tw-next">
      {list.slice(0, 4).map((c: NextCare) => (
        <li key={c.id}>
          <button
            type="button"
            onClick={() => openArea(ALERT_SERVICES[c.service].area ?? "agenda")}
            aria-label={`${ALERT_SERVICES[c.service].label}, ${c.detail}, ${until(c.at, now)}. Abrir área`}
            data-due={c.at <= now || undefined}
          >
            <i style={{ background: ALERT_SERVICES[c.service].color }} aria-hidden="true" />
            <b>{ALERT_SERVICES[c.service].label}</b>
            <span>{until(c.at, now)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Timer() {
  const t = quickTimer.use();
  const now = useSecond(Boolean(t));
  const left = t ? t.endsAt - now : 0;
  if (!t || left <= 0)
    return (
      <div className="nv-tw-pick">
        <p>{t ? "Tempo concluído" : "Avisa em qualquer tela"}</p>
        <div>
          {[1, 5, 10, 15, 30].map((m) => (
            <button key={m} type="button" onClick={() => setQuickTimer(m)}>
              {m} min
            </button>
          ))}
        </div>
      </div>
    );
  return (
    <div className="nv-tw-run" style={{ "--p": left / t.total } as CSSProperties}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="44" />
        <circle cx="50" cy="50" r="44" pathLength={1} />
      </svg>
      <strong role="timer">{mmss(left)}</strong>
      <button type="button" onClick={() => setQuickTimer(null)} aria-label="Cancelar temporizador">
        <RotateCcw size={16} />
      </button>
    </div>
  );
}

/** Respiração 4-4-6: o círculo cresce, segura e esvazia no ritmo certo. */
const PHASES = [
  ["Inspire", 4],
  ["Segure", 4],
  ["Solte", 6],
] as const;
function Breathe() {
  const [from, setFrom] = useState<number | null>(null);
  const now = useSecond(from !== null);
  const t = from === null ? 0 : Math.floor((now - from) / 1000) % 14;
  const phase = t < 4 ? 0 : t < 8 ? 1 : 2;
  const left = phase === 0 ? 4 - t : phase === 1 ? 8 - t : 14 - t;
  return (
    <button
      type="button"
      className="nv-tw-air"
      data-phase={from === null ? "off" : phase}
      onClick={() => setFrom(from === null ? Date.now() : null)}
      aria-label={from === null ? "Começar respiração guiada" : "Parar respiração guiada"}
    >
      <i aria-hidden="true" />
      <span>
        <b>{from === null ? "Começar" : PHASES[phase][0]}</b>
        <small>
          {from === null ? <Play size={13} aria-hidden="true" /> : `${left} s`}
          {from !== null && <Pause size={12} aria-hidden="true" />}
        </small>
      </span>
    </button>
  );
}

function Weather() {
  const wx = useHourlyTemps();
  if (wx.now === null)
    return (
      <p className="nv-tw-empty">
        <CloudSun size={18} aria-hidden="true" /> Sem leitura do clima agora
      </p>
    );
  const f = feel(wx.now);
  const hours = Array.from({ length: 6 }, (_, i) => {
    const at = Date.now() + i * 3_600_000;
    return { h: clockAt(at).slice(0, 2), t: wx.at(at) };
  }).filter((h) => h.t !== null);
  return (
    <button type="button" className="nv-tw-wx" onClick={() => openArea("hidratacao")}>
      <strong style={{ "--wx": f.color } as CSSProperties}>
        {Math.round(wx.now)}°<small>{f.label}</small>
      </strong>
      <span className="nv-tw-tip">
        {wx.now >= 30 ? "Dia quente: beba água mais vezes." : "Bom para manter o ritmo da água."}
      </span>
      <span className="nv-tw-hours" aria-hidden="true">
        {hours.map((h) => (
          <span key={h.h}>
            <b>{Math.round(h.t as number)}°</b>
            {h.h}h
          </span>
        ))}
      </span>
    </button>
  );
}

const TOOLS: Record<ToolKey, () => React.JSX.Element> = {
  proximos: Next,
  pesovivo: PulseWidget,
  timer: Timer,
  respirar: Breathe,
  clima: Weather,
};
export function ToolBody({ id }: { id: ToolKey }) {
  const Tool = TOOLS[id];
  return (
    <div className="nv-tw">
      <Tool />
    </div>
  );
}

type Ring = { text: string; ratio: number | null };
type Draw = (r: Ring) => React.ReactElement;
function WeatherRing({ children }: { children: Draw }) {
  const wx = useHourlyTemps();
  return children({ text: wx.now === null ? "Clima" : `${Math.round(wx.now)}°`, ratio: 0.7 });
}
function NextRing({ children }: { children: Draw }) {
  const next = nextCare.use()[0];
  return children({ text: next ? clockAt(next.at) : "Em dia", ratio: next ? 0.6 : 1 });
}
function TimerRing({ children }: { children: Draw }) {
  const timer = quickTimer.use();
  const now = useSecond(Boolean(timer));
  const left = timer ? timer.endsAt - now : 0;
  return children(
    left > 0 && timer
      ? { text: mmss(left), ratio: left / timer.total }
      : { text: "Timer", ratio: 0 },
  );
}
/** Valor curto da ferramenta, para a bolha e a barra lateral. */
export function ToolRing({ id, children }: { id: ToolKey; children: Draw }) {
  if (id === "clima") return <WeatherRing>{children}</WeatherRing>;
  if (id === "pesovivo") return <PulseRing>{children}</PulseRing>;
  if (id === "proximos") return <NextRing>{children}</NextRing>;
  if (id === "timer") return <TimerRing>{children}</TimerRing>;
  return children({ text: "Respirar", ratio: 0 });
}
