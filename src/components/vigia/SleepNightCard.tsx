import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  AlarmClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  HeartPulse,
  Moon,
  Star,
  Sunrise,
  Trash2,
  X,
} from "lucide-react";
import { nightParts, sameClock, usualClock } from "@/lib/sleep-night";
import { awakeMinutes, stripAwake, type SleepSegment } from "@/lib/sleep-segments";
import { SLEEP_COLORS, type TimelineDay } from "./SleepTimeline";
import { readFeeling, stripFeeling } from "./SleepWakeFeeling";

const H = 3_600_000;
const tz = "America/Rio_Branco";
const timeFormat = new Intl.DateTimeFormat("pt-BR", {
  timeZone: tz,
  hour: "2-digit",
  minute: "2-digit",
});
const clock = (ms: number) => timeFormat.format(new Date(ms));
const hm = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60_000));
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
};
const longDay = (key: string) => {
  const t = new Date(`${key}T12:00:00Z`).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const NAME = { night: "Noite", back: "Voltou a dormir", nap: "Cochilo" } as const;

export type NightLog = {
  bed_at: string;
  wake_at: string;
  quality: number;
  awakenings: number;
  avg_hr: number | null;
  min_hr: number | null;
  notes: string | null;
};
export type NightRow = Omit<TimelineDay, "log"> & { log?: NightLog };

/** Tudo sobre a barra tocada: início e fim em destaque, linha da noite arrastável e o que compõe a nota. */
export function SleepNightCard({
  days,
  day,
  piece,
  goal,
  scoreLabel,
  onDay,
  onPiece,
  onClose,
  onFullDay,
  onRemoveNight,
  onRemoveSegment,
}: {
  days: NightRow[];
  day: string;
  /** "night" ou o id do sono escolhido no gráfico. */
  piece: string | null;
  goal: number;
  scoreLabel: (s: number) => string;
  onDay: (day: string) => void;
  onPiece: (id: string) => void;
  onClose: () => void;
  onFullDay: (day: string) => void;
  onRemoveNight: (day: string) => void;
  onRemoveSegment: (s: SleepSegment) => void;
}) {
  const list = useMemo(() => days.filter((d) => d.total > 0), [days]);
  const at = list.findIndex((d) => d.day === day);
  const usual = useMemo(() => {
    const logs = list.flatMap((d) => (d.log ? [d.log] : []));
    return {
      bed: usualClock(logs.map((l) => l.bed_at)),
      wake: usualClock(logs.map((l) => l.wake_at)),
    };
  }, [list]);
  const row = list[at];
  if (!row) return null;
  const spans = [
    ...(row.log
      ? [{ id: "night", kind: "night" as const, a: row.log.bed_at, b: row.log.wake_at }]
      : []),
    ...row.segs.map((s) => ({ id: s.id, kind: s.kind, a: s.start_at, b: s.end_at })),
  ]
    .map((s) => ({ ...s, a: Date.parse(s.a), b: Date.parse(s.b) }))
    .sort((x, y) => x.a - y.a);
  const now = spans.find((s) => s.id === piece) ?? spans.find((s) => s.id === "night") ?? spans[0];
  if (!now) return null;
  const log = now.kind === "night" ? row.log : undefined;
  const awake = log ? awakeMinutes(log.notes) : 0;
  const slept = now.b - now.a - awake * 60_000;
  const feeling = log ? readFeeling(log.notes) : null;
  const note = log ? stripAwake(stripFeeling(log.notes)) : "";
  const backs = row.segs.filter((s) => s.kind === "back").length;
  const parts = row.log && row.score !== null ? nightParts(row.log, row.night, backs, goal) : null;
  const color = SLEEP_COLORS[now.kind];
  const segment = row.segs.find((s) => s.id === now.id);
  const go = (by: number) => list[at + by] && onDay(list[at + by].day);

  return (
    <section
      className="nv-night"
      style={{ "--sc": color } as CSSProperties}
      aria-label={`Detalhes do sono de ${longDay(row.day)}`}
    >
      <header>
        <button type="button" aria-label="Noite anterior" disabled={at <= 0} onClick={() => go(-1)}>
          <ChevronLeft size={18} />
        </button>
        <h4 aria-live="polite">{longDay(row.day)}</h4>
        <button
          type="button"
          aria-label="Noite seguinte"
          disabled={at >= list.length - 1}
          onClick={() => go(1)}
        >
          <ChevronRight size={18} />
        </button>
        <button type="button" aria-label="Fechar detalhes" onClick={onClose}>
          <X size={17} />
        </button>
      </header>

      {spans.length > 1 && (
        <div className="nv-night-pick" role="group" aria-label="Sonos deste dia">
          {spans.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={s.id === now.id}
              onClick={() => onPiece(s.id)}
            >
              <i style={{ background: SLEEP_COLORS[s.kind] }} aria-hidden="true" />
              {NAME[s.kind]} <b>{hm(s.b - s.a)}</b>
            </button>
          ))}
        </div>
      )}

      <div key={`${row.day}${now.id}`} className="nv-night-body">
        <div className="nv-night-ends">
          <End
            icon={<Moon size={16} />}
            label={now.kind === "night" ? "Dormiu" : "Começou"}
            time={clock(now.a)}
            hint={log ? sameClock(log.bed_at, usual.bed) : null}
          />
          <p>
            <strong>{hm(slept)}</strong>
            <span>{now.kind === "nap" ? "de cochilo" : "de sono"}</span>
          </p>
          <End
            icon={<Sunrise size={16} />}
            label={now.kind === "night" ? "Acordou" : "Terminou"}
            time={clock(now.b)}
            hint={log ? sameClock(log.wake_at, usual.wake) : null}
          />
        </div>
        <Track a={now.a} b={now.b} />
        {log && (
          <dl className="nv-night-facts">
            <Fact label={`Meta de ${goal} h`}>
              {row.night * H >= goal * H - 60_000
                ? "Cumprida"
                : `Faltou ${hm((goal - row.night) * H)}`}
            </Fact>
            <Fact label="Qualidade">
              <span className="nv-night-stars" role="img" aria-label={`${log.quality} de 5`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} size={14} data-on={n <= log.quality} aria-hidden="true" />
                ))}
              </span>
            </Fact>
            <Fact label="Despertares" icon={<AlarmClock size={13} />}>
              {log.awakenings + backs === 0 ? "Nenhum" : log.awakenings + backs}
              {awake > 0 && ` · ${awake} min acordado`}
            </Fact>
            {feeling && (
              <Fact label="Ao acordar">
                <span aria-hidden="true">{feeling.emoji}</span> {feeling.key}
              </Fact>
            )}
            {log.avg_hr && (
              <Fact label="Batimentos" icon={<HeartPulse size={13} />}>
                {log.avg_hr} bpm{log.min_hr ? ` · mínimo ${log.min_hr}` : ""}
              </Fact>
            )}
          </dl>
        )}
        {parts && now.kind === "night" && (
          <div className="nv-night-score">
            <p>
              <strong>{row.score}</strong>
              <span>{scoreLabel(row.score as number)}</span>
            </p>
            <ul aria-label="O que formou a nota">
              {parts.map((p) => (
                <li key={p.label}>
                  <span>{p.label}</span>
                  <i aria-hidden="true">
                    <b style={{ width: `${(p.got / p.max) * 100}%` }} />
                  </i>
                  <em>
                    {p.got} de {p.max}
                  </em>
                </li>
              ))}
            </ul>
          </div>
        )}
        {note && <p className="nv-night-note">{note}</p>}
      </div>

      <footer>
        <button type="button" onClick={() => onFullDay(row.day)}>
          <CalendarDays size={15} aria-hidden="true" /> Dia completo
        </button>
        <button
          type="button"
          data-danger=""
          onClick={() => (segment ? onRemoveSegment(segment) : onRemoveNight(row.day))}
        >
          <Trash2 size={14} aria-hidden="true" /> Excluir {NAME[now.kind].toLowerCase()}
        </button>
      </footer>
    </section>
  );
}

function End(p: { icon: ReactNode; label: string; time: string; hint: string | null }) {
  return (
    <div className="nv-night-end">
      <span>
        {p.icon} {p.label}
      </span>
      <strong>{p.time}</strong>
      {p.hint && <small>{p.hint}</small>}
    </div>
  );
}
function Fact({ label, icon, children }: { label: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <dt>
        {icon} {label}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Linha do sono: arraste (ou use as setas) para ver a hora e há quanto tempo dormia. */
function Track({ a, b }: { a: number; b: number }) {
  const [at, setAt] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const span = b - a;
  const pick = (x: number) => {
    const r = box.current?.getBoundingClientRect();
    if (r) setAt(a + Math.max(0, Math.min(1, (x - r.left) / r.width)) * span);
  };
  const every = span > 6 * H ? 2 : 1;
  const ticks: number[] = [];
  for (let t = Math.ceil(a / H) * H; t < b; t += H)
    if (Math.round((t - 5 * H) / H) % every === 0 && t - a > span * 0.05 && b - t > span * 0.05)
      ticks.push(t);
  const say = at === null ? "" : `${clock(at)}, dormindo há ${hm(at - a)}`;
  return (
    <div
      ref={box}
      className="nv-night-track"
      role="slider"
      tabIndex={0}
      aria-label="Linha do sono. Use as setas para percorrer."
      aria-valuemin={0}
      aria-valuemax={Math.round(span / 60_000)}
      aria-valuenow={Math.round(((at ?? a) - a) / 60_000)}
      aria-valuetext={say || `Das ${clock(a)} às ${clock(b)}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        pick(e.clientX);
      }}
      onPointerMove={(e) => (e.buttons || e.pointerType === "mouse") && pick(e.clientX)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}
      onBlur={() => setAt(null)}
      onKeyDown={(e) => {
        const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!by) return;
        e.preventDefault();
        setAt((v) => Math.max(a, Math.min(b, (v ?? a) + (by * H) / 4)));
      }}
    >
      <i className="nv-night-fill" />
      {at !== null && (
        <span className="nv-night-pin" style={{ left: `${((at - a) / span) * 100}%` }}>
          <b data-side={at - a < span * 0.25 ? "l" : at - a > span * 0.75 ? "r" : undefined}>
            {clock(at)} <small>{hm(at - a)} de sono</small>
          </b>
        </span>
      )}
      <span className="nv-night-hours" aria-hidden="true">
        {ticks.map((t) => (
          <em key={t} style={{ left: `${((t - a) / span) * 100}%` }}>
            {clock(t).slice(0, 2)}h
          </em>
        ))}
      </span>
    </div>
  );
}
