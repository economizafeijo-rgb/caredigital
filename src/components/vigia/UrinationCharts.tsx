import { useMemo, useRef, useState } from "react";
import { acreDateKey } from "@/lib/acre-time";
import { hourlyCounts, hourlyMl, type Liquid, type UrinationLog } from "@/lib/urination";

const TZ = "America/Rio_Branco";
const HOUR = 3_600_000;
const hhmm = (t: number) =>
  new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(t);
const nf = (v: number, d = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: d });
const dur = (min: number) =>
  min < 60
    ? `${Math.round(min)} min`
    : `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, "0")}`;

const BLUE = "#0ea5e9";
const VIOLET = "#8b5cf6";
// Volume aproximado quando só se informou pouco, moderado ou muito.
const ML_GUESS = { pouco: 150, moderado: 250, muito: 400 } as const;

const W = 640;
const H = 220;
const PAD = { l: 44, r: 12, t: 12, b: 26 };
const IW = W - PAD.l - PAD.r;
const IH = H - PAD.t - PAD.b;

type TabId = "hora" | "intervalo" | "acumulado";

/** Gráficos interativos da micção: por hora, intervalo entre idas e acumulado contra líquidos. */
export function UrinationCharts({
  logs,
  liquids,
  goalMl,
  now,
}: {
  logs: UrinationLog[];
  liquids: Liquid[];
  goalMl: number | null;
  now: number;
}) {
  const [tab, setTab] = useState<TabId>("hora");
  const [sel, setSel] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const day = acreDateKey(now);
  const start = Date.parse(`${day}T00:00:00-05:00`);
  const end = start + 24 * HOUR;

  const trips = useMemo(
    () =>
      logs
        .map((l) => ({
          t: Date.parse(l.at),
          ml: l.ml && l.ml > 0 ? l.ml : null,
          guess: ML_GUESS[l.volume] ?? 250,
        }))
        .filter((l) => l.t >= start && l.t < end)
        .sort((a, b) => a.t - b.t),
    [logs, start, end],
  );
  const drinks = useMemo(
    () =>
      liquids
        .map((l) => ({ t: Date.parse(l.at), ml: l.ml }))
        .filter((l) => l.t >= start && l.t < end)
        .sort((a, b) => a.t - b.t),
    [liquids, start, end],
  );
  const counts = hourlyCounts(
    logs.filter((l) => Date.parse(l.at) >= start && Date.parse(l.at) < end),
  );
  const mls = hourlyMl(liquids.filter((l) => Date.parse(l.at) >= start && Date.parse(l.at) < end));

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const px = ((e.clientX - box.left) / box.width) * W;
    setSel(Math.min(1, Math.max(0, (px - PAD.l) / IW)));
  };
  const frac = sel;
  const hover = frac === null ? null : start + frac * 24 * HOUR;
  const x = (t: number) => PAD.l + ((t - start) / (end - start)) * IW;
  const xTicks = [0, 3, 6, 9, 12, 15, 18, 21, 24];
  const axis = (top: number, fmt: (v: number) => string) => (
    <>
      {[0, 0.25, 0.5, 0.75, 1].map((f) => {
        const yy = PAD.t + IH - f * IH;
        return (
          <g key={f}>
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={yy}
              y2={yy}
              stroke="currentColor"
              className="text-border"
            />
            <text
              x={PAD.l - 6}
              y={yy + 3}
              textAnchor="end"
              fontSize="10"
              className="fill-muted-foreground"
            >
              {fmt(top * f)}
            </text>
          </g>
        );
      })}
      {xTicks.map((h) => (
        <text
          key={h}
          x={x(start + h * HOUR)}
          y={H - 8}
          textAnchor={h === 0 ? "start" : h === 24 ? "end" : "middle"}
          fontSize="10"
          className="fill-muted-foreground"
        >
          {String(h % 24).padStart(2, "0")}h
        </text>
      ))}
      <line
        x1={x(now)}
        x2={x(now)}
        y1={PAD.t}
        y2={PAD.t + IH}
        stroke="currentColor"
        className="text-muted-foreground"
        strokeDasharray="2 3"
      />
    </>
  );

  /* ---- por hora ---- */
  const hour = hover === null ? null : Math.min(23, Math.floor((hover - start) / HOUR));
  const maxCount = Math.max(3, ...counts);
  const maxMl = Math.max(300, ...mls);
  const bw = IW / 24;
  const yc = (v: number) => PAD.t + IH - (v / maxCount) * IH;
  const ym = (v: number) => PAD.t + IH - (v / maxMl) * IH;
  const hourChart = (
    <>
      {axis(maxCount, (v) => String(Math.round(v)))}
      {counts.map((c, h) => (
        <rect
          key={h}
          x={PAD.l + h * bw + 2}
          y={yc(c)}
          width={bw - 4}
          height={PAD.t + IH - yc(c)}
          fill={BLUE}
          fillOpacity={hour === h ? 1 : 0.75}
        />
      ))}
      <path
        d={mls.map((v, h) => `${h ? "L" : "M"}${PAD.l + h * bw + bw / 2},${ym(v)}`).join("")}
        fill="none"
        stroke={VIOLET}
        strokeWidth="2"
      />
      {hour !== null && (
        <rect
          x={PAD.l + hour * bw}
          y={PAD.t}
          width={bw}
          height={IH}
          fill="currentColor"
          className="text-foreground"
          fillOpacity=".06"
        />
      )}
    </>
  );

  /* ---- intervalos ---- */
  const gaps = trips.slice(1).map((t, i) => ({ t: t.t, min: (t.t - trips[i].t) / 60_000 }));
  const maxGap = Math.max(300, ...gaps.map((g) => g.min * 1.1));
  const yg = (v: number) => PAD.t + IH - (v / maxGap) * IH;
  const nearGap =
    hover === null
      ? null
      : gaps.reduce<(typeof gaps)[number] | null>(
          (b, g) => (!b || Math.abs(g.t - hover) < Math.abs(b.t - hover) ? g : b),
          null,
        );
  const gapChart = (
    <>
      {axis(maxGap, (v) => dur(v))}
      <rect
        x={PAD.l}
        y={yg(240)}
        width={IW}
        height={yg(120) - yg(240)}
        fill="#10b981"
        fillOpacity=".12"
      />
      <text x={W - PAD.r - 2} y={yg(240) + 11} textAnchor="end" fontSize="10" fill="#10b981">
        faixa habitual: 2 a 4 h
      </text>
      {gaps.length > 1 && (
        <path
          d={gaps.map((g, i) => `${i ? "L" : "M"}${x(g.t)},${yg(g.min)}`).join("")}
          fill="none"
          stroke={BLUE}
          strokeWidth="1.5"
          strokeOpacity=".6"
        />
      )}
      {gaps.map((g, i) => (
        <circle
          key={i}
          cx={x(g.t)}
          cy={yg(g.min)}
          r={nearGap === g ? 7 : 5}
          fill={g.min < 60 ? "#f59e0b" : BLUE}
          stroke="var(--card, #fff)"
          strokeWidth="2"
        />
      ))}
    </>
  );

  /* ---- acumulado ---- */
  const steps = 96;
  const cum = Array.from({ length: steps + 1 }, (_, i) => {
    const t = start + (i / steps) * 24 * HOUR;
    return {
      t,
      drank: drinks.filter((d) => d.t <= t).reduce((s, d) => s + d.ml, 0),
      out: trips.filter((d) => d.t <= t).reduce((s, d) => s + (d.ml ?? d.guess), 0),
    };
  });
  const maxCum = Math.max(
    goalMl ?? 0,
    1000,
    ...cum.map((c) => c.drank * 1.05),
    ...cum.map((c) => c.out * 1.05),
  );
  const yu = (v: number) => PAD.t + IH - (v / maxCum) * IH;
  const upTo = (key: "drank" | "out") =>
    cum
      .filter((c) => c.t <= now)
      .map((c, i) => `${i ? "L" : "M"}${x(c.t)},${yu(c[key])}`)
      .join("");
  const cumNear =
    hover === null
      ? cum.filter((c) => c.t <= now).slice(-1)[0]
      : cum.reduce((b, c) => (Math.abs(c.t - hover) < Math.abs(b.t - hover) ? c : b), cum[0]);
  const cumChart = (
    <>
      {axis(maxCum, (v) => (v >= 1000 ? `${nf(v / 1000, 1)} L` : `${Math.round(v)}`))}
      {goalMl ? (
        <>
          <line
            x1={PAD.l}
            x2={W - PAD.r}
            y1={yu(goalMl)}
            y2={yu(goalMl)}
            stroke="#10b981"
            strokeDasharray="5 4"
          />
          <text x={W - PAD.r - 2} y={yu(goalMl) - 4} textAnchor="end" fontSize="10" fill="#10b981">
            meta de líquidos
          </text>
        </>
      ) : null}
      <path d={upTo("drank")} fill="none" stroke={VIOLET} strokeWidth="2.25" />
      <path d={upTo("out")} fill="none" stroke={BLUE} strokeWidth="2.25" />
    </>
  );

  const readout = (() => {
    if (tab === "hora") {
      if (hour === null)
        return `Hoje: ${trips.length} ${trips.length === 1 ? "ida" : "idas"} e ${nf(mls.reduce((a, b) => a + b, 0))} ml de líquidos.`;
      return `${String(hour).padStart(2, "0")}h: ${counts[hour]} ${counts[hour] === 1 ? "ida" : "idas"} · ${nf(mls[hour])} ml bebidos`;
    }
    if (tab === "intervalo") {
      if (!gaps.length) return "Registre pelo menos duas idas para ver o intervalo entre elas.";
      const g = nearGap ?? gaps[gaps.length - 1];
      return `Ida às ${hhmm(g.t)}: ${dur(g.min)} depois da anterior${g.min < 60 ? " (bem curto; vale olhar o que bebeu antes)" : g.min > 360 ? " (longo; lembre de ir ao banheiro)" : ""}`;
    }
    if (!cumNear) return "";
    return `${hover === null ? "Agora" : hhmm(cumNear.t)}: bebeu ${nf(cumNear.drank)} ml · urina registrada ≈ ${nf(cumNear.out)} ml`;
  })();

  const legend =
    tab === "hora"
      ? [
          ["Idas por hora", BLUE],
          ["Líquidos (ml)", VIOLET],
        ]
      : tab === "acumulado"
        ? [
            ["Líquidos acumulados", VIOLET],
            ["Urina acumulada (ml informado; senão estimado)", BLUE],
          ]
        : [["Tempo desde a ida anterior", BLUE]];
  const empty = tab === "intervalo" ? gaps.length < 1 : trips.length === 0 && drinks.length === 0;

  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold">Gráficos do dia</h3>
        <span className="text-[11px] text-muted-foreground">toque no gráfico para ler</span>
      </div>
      <div className="mt-2 flex gap-1.5" role="tablist">
        {(
          [
            ["hora", "Por hora"],
            ["intervalo", "Intervalos"],
            ["acumulado", "Acumulado"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={tab === id}
            onClick={() => {
              setTab(id);
              setSel(null);
            }}
            className={`h-9 flex-1 rounded-lg border text-xs font-bold transition ${tab === id ? "border-sky-500 bg-sky-500 text-white" : "border-border text-muted-foreground hover:bg-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="mt-2 min-h-[1.25rem] text-sm font-semibold tabular-nums" aria-live="polite">
        {readout}
      </p>
      {empty ? (
        <p className="mt-2 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
          Ainda não há registros hoje para este gráfico.
        </p>
      ) : (
        <svg
          ref={ref}
          viewBox={`0 0 ${W} ${H}`}
          className="mt-1 h-auto w-full touch-pan-y select-none"
          role="img"
          aria-label="Gráfico da micção ao longo do dia"
          onPointerMove={pick}
          onPointerDown={pick}
          onPointerLeave={(e) => e.pointerType === "mouse" && setSel(null)}
        >
          {tab === "hora" ? hourChart : tab === "intervalo" ? gapChart : cumChart}
          {hover !== null && tab !== "hora" && (
            <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + IH} stroke={BLUE} />
          )}
        </svg>
      )}
      <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        {legend.map(([l, c]) => (
          <li key={l} className="flex items-center gap-1.5">
            <i className="size-2 rounded-full" style={{ background: c }} />
            {l}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
        Referência geral: de 6 a 8 idas por dia, a cada 2 a 4 horas, é comum; muda com o que se
        bebe, o calor e a idade. Idas muito frequentes, dor, sangue ou volume muito baixo merecem
        conversa com o médico. Não é diagnóstico.
      </p>
    </div>
  );
}
