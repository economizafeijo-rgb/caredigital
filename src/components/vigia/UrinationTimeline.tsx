import { useEffect, useMemo, useRef, useState } from "react";
import { useKept } from "@/lib/use-kept";
import { acreDateKey } from "@/lib/acre-time";
import { makeMonthBuckets, rangeDays, type RangeId } from "@/lib/health-ranges";
import type { UrineRow } from "./useHealthSeries";

const tz = "America/Rio_Branco";
const hhmm = (ms: number) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(ms));
const dayLabel = (ms: number) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: tz,
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  })
    .format(new Date(ms))
    .replace(".", "");
const VOLUME_LABEL: Record<string, string> = {
  pouco: "pouco",
  moderado: "moderado",
  muito: "muito",
};
const COLOR = "#38bdf8";
const NIGHT = "rgba(129,140,248,.10)";

type Trip = { t: number; ml: number | null; volume: string; i: number };

/**
 * Cada ida ao banheiro no seu horário exato: a altura da haste é o volume informado.
 * Faixas escuras marcam a noite (22h às 6h). Toque numa ida para ver hora e quantidade.
 */
export function UrinationTimeline({
  urine,
  range,
  month = null,
}: {
  urine: UrineRow[];
  range: RangeId;
  /** Mês escolhido (AAAA-MM): mostra só os dias dele. */
  month?: string | null;
}) {
  const monthDays = month ? makeMonthBuckets(month).length : 0;
  const days = month ? monthDays : rangeDays(range);
  const tooLong = days > 31;
  const wrap = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const { value: picked, peek: setSel, toggle } = useKept<number>();
  // Filtro da lista por dia (toque no nome do dia).
  const [daySel, setDaySel] = useState<number | null>(null);
  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [tooLong]);

  // Janela do período: do começo do primeiro dia até o fim de hoje, no horário do Acre.
  const { start, end } = useMemo(() => {
    if (month) {
      const b = makeMonthBuckets(month);
      return { start: b[0].startMs, end: b[b.length - 1].endMs - 1 };
    }
    const today = acreDateKey();
    const endMs = Date.parse(`${today}T23:59:59-05:00`);
    const startMs = Date.parse(`${today}T00:00:00-05:00`) - (days - 1) * 86_400_000;
    return { start: startMs, end: endMs };
  }, [days, month]);

  const trips = useMemo<Trip[]>(
    () =>
      urine
        .map((u) => ({
          t: Date.parse(u.at),
          ml: u.ml && Number(u.ml) > 0 ? Number(u.ml) : null,
          volume: String(u.volume ?? ""),
        }))
        .filter((u) => Number.isFinite(u.t) && u.t >= start && u.t <= end)
        .sort((a, b) => a.t - b.t)
        .map((u, i) => ({ ...u, i })),
    [urine, start, end],
  );

  // Quando o gráfico é mais largo que a tela, abre já nas idas mais recentes (à direita).
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [trips.length, range, w]);

  if (tooLong)
    return (
      <p className="border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
        Para ver cada ida ao banheiro com hora e volume, escolha um período de até 30 dias.
      </p>
    );

  // Uma faixa por dia (mais recente em cima); cada ida é uma bolha, do tamanho do volume, com os ml
  // dentro. As bolhas nunca se sobrepõem: se duas idas são próximas, elas se afastam na horizontal
  // (uma haste liga cada bolha ao seu horário exato) e, se faltar largura, o gráfico rola de lado.
  const dayStarts = Array.from({ length: days }, (_, i) => start + (days - 1 - i) * 86_400_000);
  const narrow = w < 420;
  const labelW = days === 1 ? 0 : narrow ? 54 : 74;
  // Coluna da direita: total do dia (ml e número de idas).
  const totalW = narrow ? 52 : 64;
  const laneH = days === 1 ? 108 : 46;
  const axisH = 20;
  const H = dayStarts.length * laneH + axisH;
  const iwBase = Math.max(120, w - labelW - totalW);
  // Um dia só: o eixo "aproxima" das horas com idas (1 h de folga).
  const H1 = 3_600_000;
  const zoom = (() => {
    if (days !== 1 || !trips.length) return { a: 0, b: 24 };
    const d0 = dayStarts[0];
    const hs = trips.map((t) => (t.t - d0) / H1);
    let a = Math.max(0, Math.floor(Math.min(...hs)) - 1);
    let b = Math.min(24, Math.ceil(Math.max(...hs, (Date.now() - d0) / H1)) + 1);
    if (b - a < 6) {
      const mid = (a + b) / 2;
      a = Math.max(0, Math.floor(mid - 3));
      b = Math.min(24, a + 6);
    }
    return { a, b };
  })();
  const span = zoom.b - zoom.a;
  const maxMl = Math.max(300, ...trips.map((t) => t.ml ?? 0));
  const radius = (ml: number | null) =>
    ml === null ? 6 : Math.round(7 + Math.sqrt(ml / maxMl) * (days === 1 ? 14 : narrow ? 6 : 9));
  // Meia-largura reservada por ida (no dia único cabe também o rótulo da hora).
  const half = (ml: number | null) => (days === 1 ? Math.max(radius(ml), 19) : radius(ml));
  const lanes = dayStarts.map((d0) => trips.filter((tp) => tp.t >= d0 && tp.t < d0 + 86_400_000));
  // Largura mínima para a faixa mais cheia caber sem sobreposição.
  const needW = Math.max(
    0,
    ...lanes.map((l) => l.reduce((acc, tp) => acc + 2 * half(tp.ml) + 3, 10)),
  );
  const iw = Math.max(iwBase, needW);
  const scrollable = iw > iwBase + 1;
  const xh = (t: number, d0: number) => (((t - d0) / H1 - zoom.a) / span) * iw;
  const xHour = (h: number) => ((h - zoom.a) / span) * iw;
  const night = (t: number) => {
    const h = Number(
      new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hour12: false }).format(
        new Date(t),
      ),
    );
    return h >= 22 || h < 6;
  };
  const listed =
    daySel === null ? trips : trips.filter((tp) => tp.t >= daySel && tp.t < daySel + 86_400_000);
  const sel = picked !== null && trips[picked] ? picked : null;
  const focus = sel !== null ? trips[sel] : (trips[trips.length - 1] ?? null);
  const withMl = trips.filter((t) => t.ml !== null);
  const totalMl = withMl.reduce((a, t) => a + (t.ml ?? 0), 0);
  const gaps = trips.slice(1).map((t, i) => t.t - trips[i].t);
  const gapOf = (i: number) => (i > 0 ? trips[i].t - trips[i - 1].t : null);
  const fmtGap = (ms: number) => {
    const m = Math.round(ms / 60_000);
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-l-2 border-sky-400 pl-3">
        <div>
          <p className="text-[11px] font-semibold text-muted-foreground">
            {focus
              ? `${dayLabel(focus.t)} · ${hhmm(focus.t)}${sel === null ? " · última ida" : ""}`
              : "Nenhuma ida registrada no período"}
          </p>
          {focus && (
            <p className="flex items-baseline gap-2">
              <span className="font-display text-2xl font-extrabold tabular-nums text-sky-500">
                {focus.ml !== null ? `${focus.ml} ml` : VOLUME_LABEL[focus.volume] || "sem volume"}
              </span>
              {gapOf(focus.i) !== null && (
                <span className="text-xs text-muted-foreground">
                  {fmtGap(gapOf(focus.i)!)} depois da ida anterior
                </span>
              )}
            </p>
          )}
        </div>
        <dl className="flex flex-wrap gap-1.5 text-[11px]">
          <div className="border border-sky-500/40 bg-sky-500/10 px-2 py-1">
            <dt className="text-muted-foreground">Total do período</dt>
            <dd className="font-bold tabular-nums">
              {totalMl ? `${totalMl.toLocaleString("pt-BR")} ml` : "—"} · {trips.length} idas
            </dd>
          </div>
          <div className="border border-border px-2 py-1">
            <dt className="text-muted-foreground">Volume médio</dt>
            <dd className="font-bold tabular-nums">
              {withMl.length
                ? `${Math.round(withMl.reduce((a, t) => a + (t.ml ?? 0), 0) / withMl.length)} ml`
                : "—"}
            </dd>
          </div>
          <div className="border border-border px-2 py-1">
            <dt className="text-muted-foreground">Intervalo médio</dt>
            <dd className="font-bold tabular-nums">
              {gaps.length ? fmtGap(gaps.reduce((a, b) => a + b, 0) / gaps.length) : "—"}
            </dd>
          </div>
        </dl>
      </div>

      <div ref={wrap} className="flex w-full">
        {labelW > 0 && (
          <div className="shrink-0" style={{ width: labelW }}>
            {dayStarts.map((d0, row) => (
              <button
                key={d0}
                type="button"
                disabled={!lanes[row].length}
                onClick={() => setDaySel(daySel === d0 ? null : d0)}
                aria-pressed={daySel === d0}
                title="Ver só as idas deste dia"
                style={{ height: laneH }}
                className={`flex w-full items-center pr-1 text-left text-[11px] font-semibold leading-tight ${daySel === d0 ? "text-sky-500" : "text-muted-foreground"} disabled:cursor-default`}
              >
                {dayLabel(d0 + 12 * 3_600_000)}
              </button>
            ))}
          </div>
        )}
        <div ref={box} className="min-w-0 flex-1 overflow-x-auto overscroll-x-contain">
          <svg
            width={iw}
            height={H}
            role="img"
            aria-label={`${trips.length} idas ao banheiro no período, cada uma no seu horário`}
            onMouseLeave={() => setSel(null)}
            className="block"
          >
            {dayStarts.map((d0, row) => {
              const y0 = row * laneH;
              const baseY = y0 + laneH - 9; // linha do horário exato
              const by = days === 1 ? y0 + 42 : y0 + (laneH - 9) / 2;
              const lane = lanes[row];
              // Posição das bolhas: o mais perto possível do horário, sem encostar na vizinha.
              const placed = lane.map((tp) => {
                const hw = half(tp.ml);
                return { tp, hw, r: radius(tp.ml), tx: xh(tp.t, d0), x: 0 };
              });
              let edge = 0;
              for (const p of placed) {
                p.x = Math.max(p.tx, edge + p.hw + 3);
                edge = p.x + p.hw;
              }
              let limit = iw - 2;
              for (let k = placed.length - 1; k >= 0; k--) {
                const p = placed[k];
                p.x = Math.min(p.x, limit - p.hw);
                limit = p.x - p.hw - 3;
              }
              return (
                <g key={d0}>
                  <rect
                    x={0}
                    y={y0 + 3}
                    width={iw}
                    height={laneH - 6}
                    rx={8}
                    fill="currentColor"
                    className="text-muted-foreground"
                    opacity={0.08}
                  />
                  {Array.from({ length: 25 }, (_, h) => h)
                    .filter(
                      (h) =>
                        h > zoom.a &&
                        h < zoom.b &&
                        (span <= 8 ? true : span <= 14 ? h % 2 === 0 : h % 3 === 0),
                    )
                    .map((h) => (
                      <line
                        key={h}
                        x1={xHour(h)}
                        x2={xHour(h)}
                        y1={y0 + 6}
                        y2={y0 + laneH - 6}
                        stroke="currentColor"
                        className="text-border"
                        strokeDasharray="2 5"
                        opacity={0.45}
                      />
                    ))}
                  {/* noite: 0h-6h e 22h-24h */}
                  <rect
                    x={xHour(Math.max(0, zoom.a))}
                    y={y0 + 3}
                    width={Math.max(0, xHour(Math.min(6, zoom.b)) - xHour(Math.max(0, zoom.a)))}
                    height={laneH - 6}
                    fill={NIGHT}
                  />
                  <rect
                    x={xHour(Math.max(22, zoom.a))}
                    y={y0 + 3}
                    width={Math.max(0, xHour(Math.min(24, zoom.b)) - xHour(Math.max(22, zoom.a)))}
                    height={laneH - 6}
                    fill={NIGHT}
                  />
                  {lane.length > 0 && (
                    <line
                      x1={4}
                      x2={iw - 4}
                      y1={baseY}
                      y2={baseY}
                      stroke="currentColor"
                      className="text-border"
                      opacity={0.7}
                    />
                  )}
                  {lane.length === 0 && (
                    <text
                      x={iw / 2}
                      y={y0 + laneH / 2 + 4}
                      textAnchor="middle"
                      fontSize="10"
                      className="fill-muted-foreground"
                      opacity={0.6}
                    >
                      sem registro
                    </text>
                  )}
                  {placed.map(({ tp, r, tx, x: cx }) => {
                    const on = focus?.i === tp.i;
                    const dim = sel !== null && !on;
                    const fill = night(tp.t) ? "#818cf8" : COLOR;
                    return (
                      <g
                        key={tp.i}
                        onMouseEnter={() => setSel(tp.i)}
                        onClick={() => toggle(tp.i)}
                        style={{
                          cursor: "pointer",
                          opacity: dim ? 0.4 : 1,
                          transition: "opacity 150ms",
                        }}
                      >
                        {/* haste do horário exato (na linha de baixo) até a bolha */}
                        <line
                          x1={tx}
                          x2={cx}
                          y1={baseY}
                          y2={by + r}
                          stroke={fill}
                          strokeWidth="1.5"
                          opacity=".55"
                        />
                        <circle cx={tx} cy={baseY} r="2.5" fill={fill} />
                        <circle cx={cx} cy={by} r={r + 8} fill="transparent" />
                        <circle
                          cx={cx}
                          cy={by}
                          r={r + (on ? 3 : 0)}
                          fill={tp.ml !== null ? fill : "transparent"}
                          fillOpacity={tp.ml !== null ? 0.9 : 1}
                          stroke={on ? "#fff" : fill}
                          strokeWidth={on ? 2.5 : 2}
                          strokeDasharray={tp.ml === null ? "3 2" : undefined}
                        />
                        {tp.ml !== null && r >= 11 && (
                          <text
                            x={cx}
                            y={by + 3.5}
                            textAnchor="middle"
                            fontSize={r >= 15 ? 11 : 9.5}
                            fontWeight="800"
                            fill="#16202a"
                            pointerEvents="none"
                          >
                            {tp.ml}
                          </text>
                        )}
                        {days === 1 && (
                          <text
                            x={cx}
                            y={by - r - (on ? 7 : 5)}
                            textAnchor="middle"
                            fontSize="10"
                            fontWeight={on ? 800 : 600}
                            className={on ? "fill-foreground" : "fill-muted-foreground"}
                            pointerEvents="none"
                          >
                            {hhmm(tp.t)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}
            {Array.from({ length: 25 }, (_, h) => h)
              .filter(
                (h) =>
                  h >= zoom.a &&
                  h <= zoom.b &&
                  (span <= 8 ? true : span <= 14 ? h % 2 === 0 : h % 3 === 0),
              )
              .map((h) =>
                days === 1 || h % 6 === 0 ? (
                  <text
                    key={h}
                    x={xHour(h)}
                    y={H - 6}
                    textAnchor={h === zoom.a ? "start" : h === zoom.b ? "end" : "middle"}
                    fontSize="10"
                    className="fill-muted-foreground"
                  >
                    {String(h).padStart(2, "0")}h
                  </text>
                ) : null,
              )}
          </svg>
        </div>
        <div className="shrink-0 text-right" style={{ width: totalW }}>
          {lanes.map((lane, row) => {
            const ml = lane.reduce((a, t) => a + (t.ml ?? 0), 0);
            return (
              <div
                key={dayStarts[row]}
                style={{ height: laneH }}
                className="flex flex-col items-end justify-center leading-tight"
              >
                {lane.length > 0 && (
                  <>
                    <span className="text-[11px] font-extrabold tabular-nums sm:text-xs">
                      {ml ? `${ml.toLocaleString("pt-BR")} ml` : "—"}
                    </span>
                    <span className="text-[9.5px] text-muted-foreground">
                      {lane.length} {lane.length === 1 ? "ida" : "idas"}
                    </span>
                  </>
                )}
              </div>
            );
          })}
          <div
            style={{ height: axisH }}
            className="flex items-end justify-end text-[10px] font-bold text-muted-foreground"
          >
            total do dia
          </div>
        </div>
      </div>
      {scrollable && (
        <p className="text-center text-[10.5px] text-muted-foreground">
          ← deslize de lado para ver todas as idas →
        </p>
      )}

      <p className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2.5 rounded-full" style={{ background: COLOR }} /> ida de dia (ml
          dentro da bolha; maior = mais volume)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2.5 rounded-full" style={{ background: "#818cf8" }} /> ida à noite (22h
          às 6h)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i
            className="size-2.5 rounded-full border-2 border-dashed"
            style={{ borderColor: COLOR }}
          />{" "}
          sem volume informado
        </span>
      </p>

      {trips.length > 0 && (
        <details open={days === 1} className="border-t border-border pt-2">
          <summary className="cursor-pointer text-xs font-semibold">
            Ver cada ida ({listed.length}
            {daySel !== null ? ` de ${trips.length}` : ""})
          </summary>
          {daySel !== null && (
            <button
              type="button"
              onClick={() => setDaySel(null)}
              className="mt-2 rounded-full bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-600 dark:text-sky-300"
            >
              Só {dayLabel(daySel + 12 * 3_600_000)} · mostrar todos os dias
            </button>
          )}
          <ul className="mt-2 max-h-56 divide-y divide-border overflow-y-auto text-xs">
            {[...listed].reverse().map((tp) => (
              <li key={tp.i}>
                <button
                  type="button"
                  onClick={() => toggle(tp.i)}
                  className={`grid w-full grid-cols-[1fr_auto_auto] items-center gap-3 !rounded-lg px-2 py-2 text-left hover:bg-muted ${focus?.i === tp.i ? "bg-muted" : ""}`}
                >
                  <span>
                    {dayLabel(tp.t)} · <b className="tabular-nums">{hhmm(tp.t)}</b>
                  </span>
                  <span className="font-bold tabular-nums text-sky-500">
                    {tp.ml !== null ? `${tp.ml} ml` : VOLUME_LABEL[tp.volume] || "—"}
                  </span>
                  <span className="w-20 text-right text-muted-foreground tabular-nums">
                    {gapOf(tp.i) !== null ? `+${fmtGap(gapOf(tp.i)!)}` : "primeira"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
