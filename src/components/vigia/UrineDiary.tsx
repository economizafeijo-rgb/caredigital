import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Droplets,
  Lock,
  Moon,
  Pencil,
  Plus,
  Trash2,
  ZoomIn,
} from "lucide-react";
import { acreAddDays, acreDateKey, acreTimeLabel } from "@/lib/acre-time";
import { VOLUME_LABEL, type UrinationLog } from "@/lib/urination";
import { TONE_LABEL, URINE_SIGNS, colorOf, readUrine, readUrineNote } from "@/lib/urine-guide";
import { feel } from "@/lib/weather";
import {
  H1,
  dayStart,
  daysUntil,
  gapText,
  hourAt,
  hourWindow,
  niceMax,
  spread,
  toTrips,
  type Sip,
  type Trip,
} from "@/lib/urine-diary";
import { UrineJar, jarLevel } from "./UrineCheck";

const nf = (v: number) => Math.round(v).toLocaleString("pt-BR");
const dm = (day: string) => day.split("-").reverse().slice(0, 2).join("/");
const weekday = (day: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Rio_Branco", weekday: "short" })
    .format(dayStart(day) + 12 * H1)
    .replace(".", "");
/** Altura estimada no gráfico para idas sem ml informado (a coluna fica tracejada). */
const GUESS = { pouco: 150, moderado: 300, muito: 450 } as const;
const amount = (t: Trip) => (t.ml !== null ? `${nf(t.ml)} ml` : VOLUME_LABEL[t.log.volume]);
const RANGES = [1, 7, 14, 30] as const;

/** Largura e altura do espaço do gráfico, para ele ocupar o que a tela oferece. */
function useBox() {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 640, h: 200 });
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (width) setBox({ w: Math.round(width), h: Math.max(130, Math.round(height)) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, box] as const;
}

/**
 * Diário da micção numa tela só: gráfico do que saiu e do que entrou, a lista das idas do dia e o
 * detalhe da ida escolhida, com editar e excluir.
 */
export function UrineDiary({
  logs,
  liquids,
  tempAt,
  isLocked,
  onNew,
  onEdit,
  onRemove,
}: {
  logs: UrinationLog[];
  liquids: Sip[];
  tempAt?: (at: string) => number | null;
  isLocked?: (at: string) => boolean;
  onNew: () => void;
  onEdit: (l: UrinationLog) => void;
  onRemove: (l: UrinationLog) => void;
}) {
  const today = acreDateKey();
  const [range, setRange] = useState<(typeof RANGES)[number]>(1);
  const [end, setEnd] = useState(today);
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [hide, setHide] = useState<"in" | "out" | null>(null);
  const [onlyNight, setOnlyNight] = useState(false);
  const [finding, setFinding] = useState(0);

  const all = useMemo(() => toTrips(logs), [logs]);
  const days = useMemo(() => daysUntil(end, range), [end, range]);
  const trips = useMemo(
    () => all.filter((t) => t.day >= days[0] && t.day <= end),
    [all, days, end],
  );
  const sips = useMemo(() => {
    const a = dayStart(days[0]);
    const b = dayStart(end) + 24 * H1;
    return liquids
      .map((l) => ({ t: Date.parse(l.at), ml: Number(l.ml) || 0 }))
      .filter((l) => l.ml > 0 && l.t >= a && l.t < b)
      .sort((x, y) => x.t - y.t);
  }, [liquids, days, end]);

  // A escolha fica até tocar em outra; sem escolha, vale a última ida do período.
  const chosen = trips.find((t) => t.id === picked) ?? null;
  const lastDay = trips[trips.length - 1]?.day ?? end;
  const day =
    range === 1
      ? end
      : (chosen?.day ?? (pickedDay && days.includes(pickedDay) ? pickedDay : lastDay));
  const dayTrips = trips.filter((t) => t.day === day);
  const sel = chosen ?? dayTrips[dayTrips.length - 1] ?? null;
  const at = sel ? dayTrips.findIndex((t) => t.id === sel.id) : -1;

  const choose = (t: Trip) => {
    setPicked(t.id);
    setPickedDay(t.day);
    setFinding(0);
  };
  const chooseDay = (d: string) => {
    setPicked(null);
    setPickedDay(d);
    setFinding(0);
  };
  const go = (r: (typeof RANGES)[number], to: string) => {
    setRange(r);
    setEnd(to > today ? today : to);
    setPicked(null);
    setPickedDay(null);
    setFinding(0);
  };

  const withMl = trips.filter((t) => t.ml !== null);
  const outMl = withMl.reduce((a, t) => a + t.ml!, 0);
  const inMl = sips.reduce((a, l) => a + l.ml, 0);
  const avg = withMl.length ? outMl / withMl.length : null;
  const biggest = withMl.reduce<Trip | null>((a, t) => (!a || t.ml! > a.ml! ? t : a), null);
  // O intervalo só vale quando a ida anterior também está no período.
  const longest = trips
    .slice(1)
    .reduce<Trip | null>((a, t) => (t.gap !== null && (!a || t.gap > a.gap!) ? t : a), null);
  const nights = trips.filter((t) => t.night).length;
  const label =
    range === 1
      ? `${end === today ? "Hoje" : end === acreAddDays(today, -1) ? "Ontem" : weekday(end)}, ${dm(end)}`
      : `${dm(days[0])} a ${dm(end)}`;

  return (
    <section className="nv-diary" aria-label="Diário da micção">
      <div className="nv-diary-main">
        <header>
          <h3>Diário da micção</h3>
          <div className="nv-diary-seg" role="group" aria-label="Período">
            {RANGES.map((r) => (
              <button key={r} type="button" aria-pressed={range === r} onClick={() => go(r, end)}>
                {r === 1 ? "Dia" : `${r} dias`}
              </button>
            ))}
          </div>
          <div className="nv-diary-nav">
            <button
              type="button"
              aria-label="Período anterior"
              disabled={end <= acreAddDays(today, -60)}
              onClick={() => go(range, acreAddDays(end, -range))}
            >
              <ChevronLeft size={16} />
            </button>
            <span aria-live="polite">{label}</span>
            <button
              type="button"
              aria-label="Próximo período"
              disabled={end >= today}
              onClick={() => go(range, acreAddDays(end, range))}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </header>

        <div className="nv-diary-kpis">
          <button
            type="button"
            data-serie="out"
            aria-pressed={hide !== "out"}
            title="Mostrar ou esconder no gráfico"
            onClick={() => setHide(hide === "out" ? null : "out")}
          >
            <span>
              <i /> Urinou
            </span>
            <b>{outMl ? `${nf(outMl)} ml` : "–"}</b>
            <small>
              {trips.length} {trips.length === 1 ? "ida" : "idas"}
              {trips.length > withMl.length ? `, ${trips.length - withMl.length} sem ml` : ""}
            </small>
          </button>
          <button
            type="button"
            data-serie="in"
            aria-pressed={hide !== "in"}
            title="Mostrar ou esconder no gráfico"
            onClick={() => setHide(hide === "in" ? null : "in")}
          >
            <span>
              <i /> Bebeu
            </span>
            <b>{inMl ? `${nf(inMl)} ml` : "–"}</b>
            <small>
              {range === 1
                ? `${sips.length} ${sips.length === 1 ? "bebida" : "bebidas"}`
                : `${nf(inMl / range)} ml por dia`}
            </small>
          </button>
          <button
            type="button"
            disabled={!biggest}
            aria-pressed={!!biggest && sel?.id === biggest.id}
            onClick={() => biggest && choose(biggest)}
          >
            <span>Maior volume</span>
            <b>{biggest ? `${nf(biggest.ml!)} ml` : "–"}</b>
            <small>{biggest ? when(biggest, range > 1) : "sem registro"}</small>
          </button>
          <button
            type="button"
            disabled={!longest}
            aria-pressed={!!longest && sel?.id === longest.id}
            onClick={() => longest && choose(longest)}
          >
            <span>Maior intervalo</span>
            <b>{longest ? gapText(longest.gap!) : "–"}</b>
            <small>{longest ? `até ${when(longest, range > 1)}` : "precisa de 2 idas"}</small>
          </button>
          <button
            type="button"
            disabled={!nights}
            aria-pressed={onlyNight && nights > 0}
            onClick={() => setOnlyNight(!onlyNight)}
          >
            <span>
              <Moon size={11} aria-hidden="true" /> À noite
            </span>
            <b>{nights}</b>
            <small>das 22h às 6h</small>
          </button>
        </div>

        <DiaryChart
          days={days}
          day={day}
          trips={trips}
          sips={sips}
          sel={sel}
          avg={avg}
          hide={hide}
          onlyNight={onlyNight && nights > 0}
          onTrip={choose}
          onDay={chooseDay}
        />

        <div className="nv-diary-strip" role="group" aria-label={`Idas de ${dm(day)}`}>
          {range > 1 && (
            <button type="button" className="nv-diary-open" onClick={() => go(1, day)}>
              <ZoomIn size={14} aria-hidden="true" />
              <span>
                <b>
                  {weekday(day)}, {dm(day)}
                </b>
                <small>abrir o dia</small>
              </span>
            </button>
          )}
          {dayTrips.map((t) => (
            <button
              key={t.id}
              type="button"
              className="nv-diary-chip"
              aria-pressed={sel?.id === t.id}
              onClick={() => choose(t)}
            >
              <Vial trip={t} />
              <span>
                <b>{acreTimeLabel(t.t)}</b>
                <small>{amount(t)}</small>
              </span>
            </button>
          ))}
          {!dayTrips.length && <p>Nenhuma ida neste dia.</p>}
          <button type="button" className="nv-diary-add" onClick={onNew}>
            <Plus size={15} aria-hidden="true" /> Registrar
          </button>
        </div>
      </div>

      <Detail
        trip={sel}
        index={at}
        total={dayTrips.length}
        avg={avg}
        liquids={liquids}
        temp={sel ? (sel.log.temp_c ?? tempAt?.(sel.log.at) ?? null) : null}
        locked={sel ? (isLocked?.(sel.log.at) ?? false) : false}
        finding={finding}
        onFinding={setFinding}
        onStep={(n) => dayTrips[at + n] && choose(dayTrips[at + n])}
        onNew={onNew}
        onEdit={onEdit}
        onRemove={onRemove}
      />
    </section>
  );
}

const when = (t: Trip, withDay: boolean) =>
  `${withDay ? `${dm(t.day)}, ` : ""}${acreTimeLabel(t.t)}`;

/** Frasquinho com a cor marcada e o nível da ida. */
function Vial({ trip }: { trip: Trip }) {
  const c = colorOf(readUrineNote(trip.log.notes).color);
  return (
    <i
      aria-hidden="true"
      className="nv-diary-vial"
      style={
        {
          "--urine": c?.hex ?? "#c3cfd8",
          "--level": `${Math.round(jarLevel(trip.log.volume, trip.ml) * 100)}%`,
        } as React.CSSProperties
      }
    />
  );
}

/** Acima da linha, o que saiu; abaixo, o que entrou. A escala em ml é a mesma dos dois lados. */
function DiaryChart({
  days,
  day,
  trips,
  sips,
  sel,
  avg,
  hide,
  onlyNight,
  onTrip,
  onDay,
}: {
  days: string[];
  day: string;
  trips: Trip[];
  sips: { t: number; ml: number }[];
  sel: Trip | null;
  avg: number | null;
  hide: "in" | "out" | null;
  onlyNight: boolean;
  onTrip: (t: Trip) => void;
  onDay: (d: string) => void;
}) {
  const [ref, { w, h }] = useBox();
  const [tip, setTip] = useState<{ x: number; y: number; title: string; text: string } | null>(
    null,
  );
  const one = days.length === 1;
  const today = acreDateKey();
  const L = 40;
  const R = 6;
  const T = 20;
  const B = 18;
  const iw = Math.max(120, w - L - R);
  const ih = h - T - B;
  const size = (t: Trip) => t.ml ?? GUESS[t.log.volume];
  const sumOf = (l: { ml: number }[]) => l.reduce((a, x) => a + x.ml, 0);
  const byDay = days.map((d) => {
    const s = dayStart(d);
    const drank = sips.filter((x) => x.t >= s && x.t < s + 24 * H1);
    const went = trips.filter((t) => t.day === d);
    return { d, went, drank, inMl: sumOf(drank), out: went.reduce((a, t) => a + size(t), 0) };
  });

  const showOut = hide !== "out";
  const showIn = hide !== "in";
  const up = showOut
    ? niceMax(Math.max(0, ...(one ? trips.map(size) : byDay.map((x) => x.out))))
    : 0;
  const down = showIn
    ? niceMax(Math.max(0, ...(one ? sips.map((s) => s.ml) : byDay.map((x) => x.inMl))))
    : 0;
  const k = ih / (up + down || 1);
  const base = T + up * k;

  // Dia: posição pela hora. Período: uma coluna por dia.
  const now = Date.now();
  const nowH = one && days[0] === today ? hourAt(now) : null;
  const [a, b] = hourWindow(
    [...trips, ...sips].map((x) => (one ? hourAt(x.t) : 12)),
    nowH,
  );
  const xh = (hr: number) => L + ((hr - a) / (b - a)) * iw;
  const slot = iw / days.length;
  const colW = one ? Math.min(30, Math.max(16, iw / 26)) : Math.max(4, Math.min(34, slot * 0.62));
  const half = colW / 2;
  const xs = spread(
    trips.map((t) => (one ? xh(hourAt(t.t)) : 0)),
    colW + 3,
    L + half,
    L + iw - half,
  );
  const sipW = Math.max(7, colW * 0.5);
  const sx = spread(
    sips.map((s) => (one ? xh(hourAt(s.t)) : 0)),
    sipW + 2,
    L + sipW / 2,
    L + iw - sipW / 2,
  );
  const hours = Array.from({ length: b - a + 1 }, (_, i) => a + i).filter(
    (hr) => (b - a) / (w < 460 ? 6 : 12) <= 1 || hr % (w < 460 ? 3 : 2) === 0,
  );
  const every = Math.ceil(days.length / Math.max(1, Math.floor(iw / 34)));
  const show = (x: number, y: number, title: string, text: string) => ({
    onPointerEnter: (e: React.PointerEvent) =>
      e.pointerType === "mouse" && setTip({ x, y, title, text }),
    onPointerLeave: () => setTip(null),
  });
  const key = (fn: () => void) => ({
    role: "button",
    tabIndex: 0,
    onClick: fn,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      fn();
    },
  });

  // A etiqueta da média fica no maior espaço livre entre as idas, sem cobrir nenhum número.
  const stops = [L, ...[...xs].sort((p, q) => p - q), L + iw];
  const free = stops
    .slice(1)
    .reduce((best, x, i) => (x - stops[i] > stops[best + 1] - stops[best] ? i : best), 0);
  const avgX = (stops[free] + stops[free + 1]) / 2;

  return (
    <div ref={ref} className="nv-diary-chart">
      <svg width={w} height={h} role="group" aria-label="Quanto você urinou e quanto bebeu">
        <defs>
          <linearGradient id="nv-diary-out" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fbbf24" />
            <stop offset="1" stopColor="#d97706" />
          </linearGradient>
          <linearGradient id="nv-diary-in" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0284c7" />
            <stop offset="1" stopColor="#38bdf8" />
          </linearGradient>
        </defs>

        {one &&
          [
            [0, 6],
            [22, 24],
          ].map(([n0, n1]) => {
            const x0 = xh(Math.max(a, n0));
            const x1 = xh(Math.min(b, n1));
            return x1 > x0 ? (
              <g key={n0} className="nv-diary-night">
                <rect x={x0} y={T} width={x1 - x0} height={ih} rx={8} />
                {x1 - x0 > 44 && (
                  <text x={x0 + 7} y={T + 13}>
                    noite
                  </text>
                )}
              </g>
            ) : null;
          })}

        {[
          ...(up ? [up, up / 2] : []).map((v) => [base - v * k, v]),
          ...(down ? [down] : []).map((v) => [base + v * k, v]),
        ].map(([y, v]) => (
          <g key={y} className="nv-diary-grid">
            <line x1={L} x2={L + iw} y1={y} y2={y} />
            <text x={L - 6} y={y + 3} textAnchor="end">
              {v >= 1000 ? `${(v / 1000).toLocaleString("pt-BR")} L` : v}
            </text>
          </g>
        ))}

        {nowH !== null && (
          <g className="nv-diary-now">
            <line x1={xh(nowH)} x2={xh(nowH)} y1={T} y2={T + ih} />
            <text x={Math.min(xh(nowH), L + iw - 14)} y={T + ih - 4} textAnchor="middle">
              agora
            </text>
          </g>
        )}

        {/* O que entrou */}
        {showIn &&
          (one
            ? sips.map((s, i) => (
                <g
                  key={`${s.t}-${i}`}
                  className="nv-diary-in"
                  {...show(sx[i], base + s.ml * k, acreTimeLabel(s.t), `bebeu ${nf(s.ml)} ml`)}
                >
                  <rect
                    x={sx[i] - sipW / 2 - 3}
                    y={base}
                    width={sipW + 6}
                    height={down * k}
                    opacity={0}
                  />
                  <path d={bar(sx[i] - sipW / 2, base + 1, sipW, s.ml * k - 1, "down")} />
                </g>
              ))
            : byDay.map((x, i) =>
                x.inMl ? (
                  <path
                    key={x.d}
                    className="nv-diary-in"
                    opacity={x.d === day ? 1 : 0.55}
                    d={bar(L + slot * (i + 0.5) - half, base + 1, colW, x.inMl * k - 1, "down")}
                  />
                ) : null,
              ))}

        {/* Dia inteiro tocável no período */}
        {!one &&
          byDay.map((x, i) => (
            <g
              key={x.d}
              {...key(() => onDay(x.d))}
              aria-label={`${dm(x.d)}: ${x.went.length} idas`}
              className="nv-diary-day"
              data-on={x.d === day}
              {...show(
                L + slot * (i + 0.5),
                base - (showOut ? x.out * k : 0),
                `${weekday(x.d)}, ${dm(x.d)}`,
                `${x.went.length} ${x.went.length === 1 ? "ida" : "idas"}, urinou ${nf(sumOf(x.went.map((t) => ({ ml: t.ml ?? 0 }))))} ml, bebeu ${nf(x.inMl)} ml`,
              )}
            >
              <rect x={L + slot * i + 0.5} y={T - 8} width={slot - 1} height={ih + 8 + B} rx={6} />
              {i % every === (days.length - 1) % every && (
                <text x={L + slot * (i + 0.5)} y={h - 5} textAnchor="middle">
                  {days.length > 7 ? x.d.slice(8) : `${weekday(x.d)} ${x.d.slice(8)}`}
                </text>
              )}
            </g>
          ))}

        {/* O que saiu */}
        {showOut && one && avg !== null && trips.length > 1 && (
          <g className="nv-diary-avg">
            <line x1={L} x2={L + iw} y1={base - avg * k} y2={base - avg * k} />
            <text x={avgX} y={base - avg * k - 4} textAnchor="middle">
              média {nf(avg)} ml
            </text>
          </g>
        )}
        {showOut &&
          (one
            ? trips.map((t, i) => ({ t, x: xs[i], y0: base, top: true }))
            : byDay.flatMap((x, i) => {
                let y0 = base;
                return x.went.map((t, j) => {
                  const m = { t, x: L + slot * (i + 0.5), y0, top: j === x.went.length - 1 };
                  y0 -= size(t) * k;
                  return m;
                });
              })
          ).map(({ t, x, y0, top }) => {
            const hgt = Math.max(3, size(t) * k - (one ? 0 : 1.5));
            const on = sel?.id === t.id;
            const c = colorOf(readUrineNote(t.log.notes).color);
            const roomy = one && (iw / Math.max(1, trips.length) > 44 || on);
            return (
              <g
                key={t.id}
                {...key(() => onTrip(t))}
                aria-label={`${when(t, !one)}, ${amount(t)}`}
                aria-pressed={on}
                className="nv-diary-trip"
                data-on={on}
                data-dim={(onlyNight && !t.night) || (!one && t.day !== day && !onlyNight)}
                {...show(
                  x,
                  y0 - hgt,
                  when(t, !one),
                  `${amount(t)}${t.gap !== null ? `, ${gapText(t.gap)} depois da anterior` : ""}`,
                )}
              >
                {one && (
                  <rect x={x - half - 4} y={T} width={colW + 8} height={up * k} opacity={0} />
                )}
                <path
                  d={bar(x - half, y0, colW, hgt, "up", top)}
                  data-guess={t.ml === null}
                  className="nv-diary-col"
                />
                {one && c && (
                  <circle cx={x} cy={y0 - 9} r={5} fill={c.hex} stroke="#fff" strokeWidth={1.5} />
                )}
                {roomy && (
                  <text x={x} y={y0 - hgt - 5} textAnchor="middle">
                    {t.ml !== null ? nf(t.ml) : VOLUME_LABEL[t.log.volume].toLowerCase()}
                  </text>
                )}
              </g>
            );
          })}

        <line x1={L} x2={L + iw} y1={base} y2={base} className="nv-diary-base" />
        {one &&
          hours.map((hr) => (
            <text key={hr} x={xh(hr)} y={h - 5} textAnchor={hr === b ? "end" : "middle"}>
              {hr}h
            </text>
          ))}
      </svg>
      {tip && (
        <div
          role="status"
          className="nv-diary-tip"
          style={{ left: Math.min(Math.max(tip.x, 80), w - 80), top: Math.max(tip.y - 8, 44) }}
        >
          <b>{tip.title}</b> {tip.text}
        </div>
      )}
      {!trips.length && !sips.length && (
        <p className="nv-diary-empty">Sem registros neste período.</p>
      )}
    </div>
  );
}

/** Coluna com a ponta arredondada só do lado de fora. */
function bar(x: number, y: number, w: number, h: number, dir: "up" | "down", round = true) {
  const r = round ? Math.min(5, w / 2, Math.max(0, h)) : 0;
  const s = dir === "up" ? -1 : 1;
  const e = y + s * Math.max(0, h);
  return `M${x},${y}V${e - s * r}Q${x},${e} ${x + r},${e}H${x + w - r}Q${x + w},${e} ${x + w},${e - s * r}V${y}Z`;
}

/** A ida escolhida: frasco, comparação com a sua média e o que foi marcado. */
function Detail({
  trip,
  index,
  total,
  avg,
  liquids,
  temp,
  locked,
  finding,
  onFinding,
  onStep,
  onNew,
  onEdit,
  onRemove,
}: {
  trip: Trip | null;
  index: number;
  total: number;
  avg: number | null;
  liquids: Sip[];
  temp: number | null;
  locked: boolean;
  finding: number;
  onFinding: (i: number) => void;
  onStep: (n: number) => void;
  onNew: () => void;
  onEdit: (l: UrinationLog) => void;
  onRemove: (l: UrinationLog) => void;
}) {
  if (!trip)
    return (
      <aside className="nv-diary-detail" data-empty="true">
        <UrineJar color={null} reading={null} level={0} empty="Sem ida neste dia" />
        <button type="button" className="nv-diary-primary" onClick={onNew}>
          <Droplets size={15} aria-hidden="true" /> Registrar micção
        </button>
      </aside>
    );
  const note = readUrineNote(trip.log.notes);
  const c = colorOf(note.color);
  const reading = readUrine(note.color, note.signs, false);
  const before = liquids
    .filter((l) => {
      const t = Date.parse(l.at);
      return t <= trip.t && t > trip.t - 2 * H1;
    })
    .reduce((a, l) => a + (Number(l.ml) || 0), 0);
  const diff = avg && trip.ml !== null ? Math.round((trip.ml / avg - 1) * 100) : null;
  const facts: [string, string][] = [
    ["Intervalo", trip.gap !== null ? `${gapText(trip.gap)} desde a anterior` : "primeira ida"],
    [
      "Volume",
      diff === null
        ? trip.ml === null
          ? "sem ml informado"
          : "sem média ainda"
        : diff === 0
          ? "igual à média do período"
          : `${Math.abs(diff)}% ${diff > 0 ? "acima" : "abaixo"} da média`,
    ],
    ["Bebeu 2 h antes", before ? `${nf(before)} ml` : "nada registrado"],
    [
      "Sinais",
      note.signs.length
        ? note.signs.map((s) => URINE_SIGNS.find((x) => x.id === s)?.label ?? s).join(", ")
        : "nenhum marcado",
    ],
    ...(temp !== null
      ? ([["Clima", `${Math.round(temp)} °C, ${feel(temp).label.toLowerCase()}`]] as [
          string,
          string,
        ][])
      : []),
    ...(note.text ? ([["Observação", note.text]] as [string, string][]) : []),
  ];
  return (
    <aside className="nv-diary-detail" aria-label="Ida escolhida">
      <header>
        <button
          type="button"
          aria-label="Ida anterior"
          disabled={index <= 0}
          onClick={() => onStep(-1)}
        >
          <ChevronLeft size={16} />
        </button>
        <div aria-live="polite">
          <b>
            {acreTimeLabel(trip.t)}
            {trip.night && <Moon size={13} aria-label="à noite" />}
          </b>
          <small>
            {weekday(trip.day)}, {dm(trip.day)} · ida {index + 1} de {total}
          </small>
        </div>
        <button
          type="button"
          aria-label="Próxima ida"
          disabled={index >= total - 1}
          onClick={() => onStep(1)}
        >
          <ChevronRight size={16} />
        </button>
      </header>
      <UrineJar
        color={note.color}
        reading={reading}
        active={finding}
        onPick={onFinding}
        amount={amount(trip)}
        level={jarLevel(trip.log.volume, trip.ml)}
      />
      <dl>
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd title={v}>{v}</dd>
          </div>
        ))}
      </dl>
      {reading && (reading.tone === "warn" || reading.tone === "alert") && (
        <p data-tone={reading.tone}>
          <b>{TONE_LABEL[reading.tone]}.</b> {reading.action}
        </p>
      )}
      <footer>
        <button type="button" onClick={() => onEdit(trip.log)}>
          {locked ? <Lock size={14} aria-hidden="true" /> : <Pencil size={14} aria-hidden="true" />}
          {c || locked ? "Editar" : "Editar ou marcar cor"}
        </button>
        <button type="button" aria-label="Excluir registro" onClick={() => onRemove(trip.log)}>
          <Trash2 size={15} />
        </button>
      </footer>
    </aside>
  );
}
