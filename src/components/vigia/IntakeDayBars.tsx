import { ink } from "@/lib/ink";
import { useEffect, useRef, useState } from "react";
import { useKept } from "@/lib/use-kept";
import { acreDateKey } from "@/lib/acre-time";

const tz = "America/Rio_Branco";
const hhmm = (ms: number) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(ms));
const HOUR = 3_600_000;

export type DayIntake = { at: string; value: number; label: string };

/**
 * Ingestões de hoje no horário exato (0h → 24h): uma barra por registro, com o limite por vez
 * como linha. Barras acima do limite ficam vermelhas. Toque numa barra para ver o que foi.
 */
export function IntakeDayBars({
  items,
  unit,
  color,
  limit,
  limitLabel,
  empty,
}: {
  items: DayIntake[];
  unit: string;
  color: string;
  limit?: number | null;
  limitLabel?: string;
  empty: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const { value: picked, peek: setSel, toggle } = useKept<number>();
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const start = Date.parse(acreDateKey() + "T00:00:00-05:00");
  const list = items
    .map((i) => ({ ...i, t: Date.parse(i.at) }))
    .filter((i) => i.t >= start && i.t < start + 24 * HOUR && i.value > 0)
    .sort((a, b) => a.t - b.t);
  const sel = picked !== null && picked < list.length ? picked : null;
  const total = list.reduce((a, i) => a + i.value, 0);
  const top = Math.max(limit ? limit * 1.3 : 0, ...list.map((i) => i.value), 1);
  const H = 170;
  const pad = { l: 34, r: 10, t: 14, b: 24 };
  const iw = w - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const x = (t: number) => pad.l + ((t - start) / (24 * HOUR)) * iw;
  const y = (v: number) => pad.t + ih - (v / top) * ih;
  const bw = Math.max(8, Math.min(22, iw / 40));
  const focus = sel !== null ? list[sel] : (list[list.length - 1] ?? null);
  const fmt = (v: number) =>
    v < 10 ? String(Math.round(v * 10) / 10).replace(".", ",") : String(Math.round(v));

  if (!list.length)
    return (
      <p className="border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
        {empty}
      </p>
    );

  return (
    <div className="flex flex-col gap-2">
      <div
        className="flex flex-wrap items-end justify-between gap-2 border-l-2 pl-3"
        style={{ borderColor: color }}
      >
        <div>
          <p className="text-[11px] font-semibold text-muted-foreground">
            {focus ? `${hhmm(focus.t)} · ${focus.label}${sel === null ? " · último" : ""}` : ""}
          </p>
          <p className="flex items-baseline gap-1.5">
            <span
              className="font-display text-2xl font-extrabold tabular-nums"
              style={{ color: ink(color) }}
            >
              {focus ? fmt(focus.value) : "—"}
            </span>
            <span className="text-xs font-semibold text-muted-foreground">{unit}</span>
          </p>
        </div>
        <div className="border border-border px-2 py-1 text-[11px]">
          <span className="text-muted-foreground">Hoje: </span>
          <b className="tabular-nums">
            {list.length} {list.length === 1 ? "registro" : "registros"} · {fmt(total)} {unit}
          </b>
        </div>
      </div>
      <div ref={box} className="w-full" onMouseLeave={() => setSel(null)}>
        <svg
          width={w}
          height={H}
          role="img"
          aria-label={`Registros de hoje em ${unit}, no horário de cada um`}
        >
          {[0, top / 2].map((v) => (
            <line
              key={v}
              x1={pad.l}
              x2={w - pad.r}
              y1={y(v)}
              y2={y(v)}
              stroke="currentColor"
              className="text-border"
              strokeDasharray={v ? "2 6" : undefined}
            />
          ))}
          {limit ? (
            <g>
              <line
                x1={pad.l}
                x2={w - pad.r}
                y1={y(limit)}
                y2={y(limit)}
                stroke="var(--nv-red)"
                strokeDasharray="6 4"
              />
              <text
                x={w - pad.r}
                y={y(limit) - 4}
                textAnchor="end"
                fontSize="10"
                fill="var(--nv-red)"
                fontWeight="700"
              >
                {limitLabel ?? `limite ${fmt(limit)} ${unit}`}
              </text>
            </g>
          ) : null}
          {list.map((i, k) => {
            const over = limit ? i.value > limit : false;
            const on = focus === i;
            return (
              <g
                key={k}
                onMouseEnter={() => setSel(k)}
                onClick={() => toggle(k)}
                style={{ cursor: "pointer", opacity: sel !== null && !on ? 0.4 : 1 }}
              >
                <rect x={x(i.t) - 12} y={pad.t} width={24} height={ih} fill="transparent" />
                <rect
                  x={x(i.t) - bw / 2}
                  y={y(i.value)}
                  width={bw}
                  height={Math.max(2, y(0) - y(i.value))}
                  rx={3}
                  fill={over ? "var(--nv-red)" : color}
                  stroke={on ? "#fff" : "none"}
                  strokeWidth={1.5}
                />
                {(on || list.length <= 6) && (
                  <text
                    x={x(i.t)}
                    y={y(i.value) - 4}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    className="fill-foreground"
                  >
                    {fmt(i.value)}
                  </text>
                )}
              </g>
            );
          })}
          <line
            x1={x(Date.now())}
            x2={x(Date.now())}
            y1={pad.t}
            y2={y(0)}
            stroke="currentColor"
            className="text-muted-foreground"
            strokeDasharray="2 3"
          />
          {[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => (
            <text
              key={h}
              x={x(start + h * HOUR)}
              y={H - 6}
              textAnchor={h === 0 ? "start" : h === 24 ? "end" : "middle"}
              fontSize="10"
              className="fill-muted-foreground"
            >
              {String(h).padStart(2, "0")}h
            </text>
          ))}
        </svg>
      </div>
    </div>
  );
}
