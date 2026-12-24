import { ink as inkFor } from "@/lib/ink";
import { useChartHeight } from "@/hooks/use-chart-height";
import { useEffect, useMemo, useRef, useState } from "react";
import { acreDateKey } from "@/lib/acre-time";
import { HOUR, caffeineAt, caffeineBelowAt, getCaffeineHalfLife } from "@/lib/body-engine";

const tz = "America/Rio_Branco";
const hhmm = (ms: number) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(ms));
const COLOR = "#f59e0b";

export type CaffeineDose = { at: string; mg: number; label: string };

/**
 * Cafeína no corpo ao longo de hoje (0h → 24h), com o mesmo cálculo do "Seu corpo agora":
 * absorção em ~45 min e meia-vida de ~5 h. Passe o dedo ou o mouse para ler qualquer horário;
 * cada dose aparece como um ponto clicável com nome e mg.
 */
export function CaffeineDayChart({
  doses,
  sleepLimit = 50,
}: {
  doses: CaffeineDose[];
  sleepLimit?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const start = Date.parse(acreDateKey() + "T00:00:00-05:00");
  const pts = useMemo(
    () =>
      doses
        .map((d) => ({ t: Date.parse(d.at), mg: d.mg, label: d.label }))
        .filter(
          (d) =>
            Number.isFinite(d.t) &&
            d.mg > 0 &&
            d.t >= start - 48 * HOUR &&
            d.t <= start + 48 * HOUR,
        ),
    [doses, start],
  );
  // Projeção: depois da última dose, quando chega ao pico e quando praticamente sai do corpo (< 5 mg).
  const CLEAR_MG = 5;
  const lastDose = pts.length ? Math.max(...pts.map((p) => p.t)) : null;
  const peakInfo = useMemo(() => {
    if (lastDose === null) return null;
    let best = { t: lastDose, v: caffeineAt(pts, lastDose) };
    for (let t = lastDose; t <= lastDose + 3 * HOUR; t += 5 * 60_000) {
      const v = caffeineAt(pts, t);
      if (v > best.v) best = { t, v };
    }
    return best;
  }, [pts, lastDose]);
  const clearAt = peakInfo ? caffeineBelowAt(pts, CLEAR_MG, peakInfo.t) : null;
  // Eixo: o dia de hoje inteiro e, se a cafeína passar da meia-noite, segue até ela sair do corpo.
  const end = Math.max(
    start + 24 * HOUR,
    clearAt && clearAt > start + 24 * HOUR ? Math.min(clearAt + HOUR, start + 42 * HOUR) : 0,
  );
  const curve = useMemo(() => {
    const out: { t: number; v: number }[] = [];
    for (let t = start; t <= end; t += 10 * 60_000) out.push({ t, v: caffeineAt(pts, t) });
    return out;
  }, [pts, start, end]);
  const today = pts.filter((p) => p.t >= start);
  const nowMg = caffeineAt(pts, now);
  const peak = Math.max(sleepLimit * 1.6, ...curve.map((p) => p.v));
  const top = Math.ceil(peak / 50) * 50;
  const H = useChartHeight(200);
  const pad = { l: 40, r: 10, t: 14, b: 24 };
  const iw = w - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const x = (t: number) => pad.l + ((t - start) / (end - start)) * iw;
  const y = (v: number) => pad.t + ih - (v / top) * ih;
  const path = (list: typeof curve) =>
    list.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
  const past = curve.filter((p) => p.t <= now);
  const future = curve.filter((p) => p.t >= now - 10 * 60_000);
  const readAt = hover ?? now;
  const readMg = caffeineAt(pts, readAt);
  const below = nowMg >= sleepLimit ? caffeineBelowAt(pts, sleepLimit, now) : null;
  const belowAfterPeak =
    peakInfo && peakInfo.v >= sleepLimit ? caffeineBelowAt(pts, sleepLimit, peakInfo.t) : null;
  const dayTag = (ms: number) => (ms >= start + 24 * HOUR ? " (amanhã)" : "");

  const onMove = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const f = Math.min(1, Math.max(0, (clientX - r.left - pad.l) / iw));
    setHover(start + f * (end - start));
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-l-2 border-amber-500 pl-3">
        <div>
          <p className="text-[11px] font-semibold text-muted-foreground">
            {hover === null
              ? `Agora · ${hhmm(now)}`
              : `Às ${hhmm(hover)}${hover > now ? " (projeção)" : ""}`}
          </p>
          <p className="flex items-baseline gap-1.5">
            <span className="font-display text-2xl font-extrabold tabular-nums text-amber-500">
              {Math.round(readMg)}
            </span>
            <span className="text-xs font-semibold text-muted-foreground">mg no corpo</span>
          </p>
        </div>
        <dl className="flex flex-wrap gap-1.5 text-[11px]">
          <div className="border border-border px-2 py-1">
            <dt className="text-muted-foreground">Doses hoje</dt>
            <dd className="font-bold tabular-nums">
              {today.length} · {Math.round(today.reduce((a, p) => a + p.mg, 0))} mg
            </dd>
          </div>
          {peakInfo && peakInfo.v >= 1 && (
            <div className="border border-amber-500/40 bg-amber-500/10 px-2 py-1">
              <dt className="text-muted-foreground">
                {peakInfo.t > now ? "Pico previsto" : "Pico"}
              </dt>
              <dd className="font-bold tabular-nums">
                {hhmm(peakInfo.t)} · {Math.round(peakInfo.v)} mg
              </dd>
            </div>
          )}
          <div className="border border-border px-2 py-1">
            <dt className="text-muted-foreground">Abaixo de {sleepLimit} mg</dt>
            <dd className="font-bold tabular-nums">
              {nowMg < sleepLimit
                ? belowAfterPeak && belowAfterPeak > now
                  ? `às ${hhmm(belowAfterPeak)}${dayTag(belowAfterPeak)}`
                  : "já está"
                : below
                  ? `às ${hhmm(below)}${dayTag(below)}`
                  : "—"}
            </dd>
          </div>
          {clearAt && (
            <div className="border border-emerald-500/40 bg-emerald-500/10 px-2 py-1">
              <dt className="text-muted-foreground">Sai do corpo (&lt; {CLEAR_MG} mg)</dt>
              <dd className="font-bold tabular-nums">
                {clearAt <= now ? "já saiu" : `às ${hhmm(clearAt)}${dayTag(clearAt)}`}
              </dd>
            </div>
          )}
        </dl>
      </div>

      <div
        ref={box}
        className="w-full touch-pan-y select-none"
        onMouseMove={(e) => onMove(e.clientX)}
        onMouseLeave={() => setHover(null)}
        onTouchStart={(e) => onMove(e.touches[0].clientX)}
        onTouchMove={(e) => onMove(e.touches[0].clientX)}
      >
        <svg
          width={w}
          height={H}
          role="img"
          aria-label="Cafeína estimada no corpo ao longo de hoje"
        >
          <defs>
            <linearGradient id="caf-area" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={COLOR} stopOpacity="0.45" />
              <stop offset="100%" stopColor={COLOR} stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {[0, top / 2, top].map((v) => (
            <g key={v}>
              <line
                x1={pad.l}
                x2={w - pad.r}
                y1={y(v)}
                y2={y(v)}
                stroke="currentColor"
                className="text-border"
                strokeDasharray={v ? "2 6" : undefined}
              />
              <text
                x={pad.l - 6}
                y={y(v) + 3}
                textAnchor="end"
                fontSize="10"
                className="fill-muted-foreground"
              >
                {v}
              </text>
            </g>
          ))}
          <line
            x1={pad.l}
            x2={w - pad.r}
            y1={y(sleepLimit)}
            y2={y(sleepLimit)}
            stroke="#818cf8"
            strokeDasharray="6 4"
          />
          <text
            x={w - pad.r}
            y={y(sleepLimit) - 4}
            textAnchor="end"
            fontSize="10"
            fill={inkFor("#818cf8")}
            fontWeight="700"
          >
            limite para dormir bem ({sleepLimit} mg)
          </text>
          {past.length > 1 && (
            <path
              d={`${path(past)}L${x(past[past.length - 1].t)},${y(0)}L${x(past[0].t)},${y(0)}Z`}
              fill="url(#caf-area)"
            />
          )}
          <path
            d={path(past)}
            fill="none"
            stroke={COLOR}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d={path(future)}
            fill="none"
            stroke={COLOR}
            strokeWidth="2"
            strokeDasharray="4 4"
            opacity="0.7"
          />
          {today.map((p, i) => (
            <g key={i}>
              <line
                x1={x(p.t)}
                x2={x(p.t)}
                y1={y(0)}
                y2={y(0) - 8}
                stroke="#b45309"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <circle
                cx={x(p.t)}
                cy={y(caffeineAt(pts, p.t + 45 * 60_000))}
                r="4"
                fill={COLOR}
                stroke="#fff"
                strokeWidth="1.5"
              >
                <title>{`${hhmm(p.t)} · ${p.label} · ${p.mg} mg`}</title>
              </circle>
            </g>
          ))}
          {end > start + 24 * HOUR && (
            <g>
              <line
                x1={x(start + 24 * HOUR)}
                x2={x(start + 24 * HOUR)}
                y1={pad.t}
                y2={y(0)}
                stroke="currentColor"
                className="text-border"
              />
              <text
                x={x(start + 24 * HOUR) + 3}
                y={pad.t + 9}
                fontSize="9.5"
                className="fill-muted-foreground"
              >
                amanhã
              </text>
            </g>
          )}
          {peakInfo && peakInfo.v >= 1 && (
            <g>
              <circle
                cx={x(peakInfo.t)}
                cy={y(peakInfo.v)}
                r="5"
                fill="none"
                stroke={COLOR}
                strokeWidth="2"
              />
              <text
                x={x(peakInfo.t)}
                y={Math.max(pad.t + 9, y(peakInfo.v) - 9)}
                textAnchor={x(peakInfo.t) > w - 70 ? "end" : "middle"}
                fontSize="10"
                fontWeight="800"
                fill={COLOR}
              >
                pico {hhmm(peakInfo.t)}
              </text>
            </g>
          )}
          {clearAt && clearAt <= end && (
            <g>
              <line
                x1={x(clearAt)}
                x2={x(clearAt)}
                y1={y(top * 0.35)}
                y2={y(0)}
                stroke="#10b981"
                strokeDasharray="3 3"
              />
              <text
                x={x(clearAt)}
                y={y(top * 0.35) - 4}
                textAnchor={x(clearAt) > w - 60 ? "end" : "middle"}
                fontSize="10"
                fontWeight="800"
                fill={inkFor("#10b981")}
              >
                sai {hhmm(clearAt)}
              </text>
            </g>
          )}
          <line
            x1={x(now)}
            x2={x(now)}
            y1={pad.t}
            y2={y(0)}
            stroke="currentColor"
            className="text-muted-foreground"
            strokeDasharray="2 3"
          />
          {hover !== null && (
            <g>
              <line
                x1={x(hover)}
                x2={x(hover)}
                y1={pad.t}
                y2={y(0)}
                stroke={COLOR}
                strokeWidth="1"
              />
              <circle
                cx={x(hover)}
                cy={y(readMg)}
                r="5"
                fill={COLOR}
                stroke="#fff"
                strokeWidth="2"
              />
            </g>
          )}
          {(() => {
            const span = Math.round((end - start) / HOUR);
            const step = span > 26 ? 6 : 3;
            const hs: number[] = [];
            for (let h = 0; h <= span; h += step) hs.push(h);
            return hs.map((h, k) => (
              <text
                key={h}
                x={x(start + h * HOUR)}
                y={H - 6}
                textAnchor={
                  k === 0 ? "start" : k === hs.length - 1 && h === span ? "end" : "middle"
                }
                fontSize="10"
                className="fill-muted-foreground"
              >
                {String(h % 24).padStart(2, "0")}h
              </text>
            ));
          })()}
        </svg>
      </div>

      {today.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5 text-[11px]">
          {today.map((p, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => setHover(p.t + 45 * 60_000)}
                className="inline-flex items-center gap-1.5 border border-border px-2 py-1 hover:bg-muted"
              >
                <i className="size-2 rounded-full" style={{ background: COLOR }} />
                <b className="tabular-nums">{hhmm(p.t)}</b> {p.label} · {p.mg} mg
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">
          Nenhuma cafeína registrada hoje. Café, chá, refrigerante de cola, energético, chocolate e
          suplementos com cafeína entram sozinhos ao serem registrados.
        </p>
      )}
      <p className="text-[11px] text-muted-foreground">
        Linha cheia = até agora; tracejada = projeção (absorção em ~45 min, meia-vida de ~
        {getCaffeineHalfLife().toLocaleString("pt-BR")} h pelo seu perfil). O gráfico se estende até
        a cafeína sair do corpo, mesmo depois da meia-noite. Inclui o que você tomou ontem e ainda
        está no corpo.
      </p>
    </div>
  );
}
