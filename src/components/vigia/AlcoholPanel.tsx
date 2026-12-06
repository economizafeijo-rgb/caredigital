import { useMemo, useRef, useState } from "react";
import { GlassWater, Wine } from "lucide-react";
import { HOUR } from "@/lib/body-engine";
import { ALCOHOL_STAGES, bacSeries, stageAt } from "@/lib/metabolic-curves";
import { AlcoholFigure } from "./AlcoholFigure";
import { AlcoholStages } from "./AlcoholStages";
import type { AlcoholRecord } from "./useIntakeRecords";

const TZ = "America/Rio_Branco";
const hhmm = (t: number) =>
  new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(t);
const nf = (v: number, d = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: d });
const COLOR = { ok: "#10b981", warn: "#f59e0b", danger: "#ef4444" } as const;

type Meal = {
  at: string;
  entryType?: string;
  foods: { nutrients: { kcal?: number } }[];
  direct?: { kcal?: number };
};

const W = 640;
const H = 230;
const PAD = { l: 40, r: 12, t: 12, b: 28 };

/** Painel próprio do álcool: gráfico por faixas de efeito, bebidas, previsão de zerar e estágios. */
export function AlcoholPanel({
  entries,
  alcohol,
  weightKg,
  sex,
  now,
  start,
}: {
  entries: Meal[];
  alcohol: AlcoholRecord[];
  weightKg: number | null;
  sex: string | null;
  now: number;
  start: number;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  const data = useMemo(() => {
    const doses = alcohol
      .map((a) => ({ ...a, t: Date.parse(a.at) }))
      .filter((a) => Number.isFinite(a.t) && a.t >= start - 12 * HOUR)
      .sort((a, b) => a.t - b.t);
    if (!doses.length) return null;
    const meals = entries
      .filter((e) => e.entryType !== "beverage")
      .map((e) => ({
        t: Date.parse(e.at),
        kcal: e.foods.reduce((s, f) => s + (f.nutrients.kcal || 0), 0) + (e.direct?.kcal || 0),
      }))
      .filter((m) => m.kcal >= 150);
    const withFood = (t: number) =>
      meals.some((m) => m.t >= t - 2 * HOUR && m.t <= t + 30 * 60_000);
    const from = doses[0].t - 30 * 60_000;
    const to = Math.max(now + 3 * HOUR, doses[doses.length - 1].t + 14 * HOUR);
    const all = bacSeries(
      doses.map((d) => ({ t: d.t, g: d.g, withFood: withFood(d.t) })),
      { weightKg, sex },
      from,
      to,
      5,
    );
    const lastHigh = [...all].reverse().find((p) => p.v >= 0.02);
    const zeroAt =
      lastHigh && lastHigh.t > now ? (all.find((p) => p.t > lastHigh.t) ?? null) : null;
    const t1 = Math.min(to, (lastHigh?.t ?? now) + HOUR, from + 20 * HOUR);
    const pts = all.filter((p) => p.t <= Math.max(t1, now + HOUR));
    const peak = pts.reduce((m, p) => (p.v > m.v ? p : m), pts[0]);
    const totalG = doses.filter((d) => d.t >= start).reduce((s, d) => s + d.g, 0);
    return { doses, pts, peak, zeroAt, from: pts[0].t, to: pts[pts.length - 1].t, all, totalG };
  }, [alcohol, entries, weightKg, sex, now, start]);

  return (
    <section
      aria-label="Álcool no organismo"
      className="mt-3 min-w-0 border border-border bg-card p-3"
    >
      <header className="flex items-center gap-2">
        <span className="grid size-8 place-items-center bg-violet-500/15 text-violet-500">
          <Wine size={18} aria-hidden />
        </span>
        <div>
          <h3 className="text-sm font-bold leading-tight">Álcool no organismo</h3>
          <p className="text-[11px] text-muted-foreground">
            Do primeiro gole até sair do corpo, com os efeitos de cada faixa.
          </p>
        </div>
      </header>
      {!data ? (
        <p className="mt-3 flex items-center gap-2 bg-muted/40 p-3 text-xs text-muted-foreground">
          <GlassWater size={16} aria-hidden />
          Nenhuma bebida alcoólica registrada. Ao registrar cerveja, vinho, champanhe ou destilado,
          o gráfico e os horários aparecem aqui.
        </p>
      ) : (
        <Body data={data} now={now} hover={hover} setHover={setHover} svgRef={ref} />
      )}
    </section>
  );
}

type Data = NonNullable<ReturnType<typeof useDataType>>;
// só para inferir o tipo do memo acima
declare function useDataType(): {
  doses: (AlcoholRecord & { t: number })[];
  pts: { t: number; v: number }[];
  peak: { t: number; v: number };
  zeroAt: { t: number; v: number } | null;
  from: number;
  to: number;
  all: { t: number; v: number }[];
  totalG: number;
} | null;

function Body({
  data,
  now,
  hover,
  setHover,
  svgRef,
}: {
  data: Data;
  now: number;
  hover: number | null;
  setHover: (t: number | null) => void;
  svgRef: React.RefObject<SVGSVGElement | null>;
}) {
  const { pts, doses, peak, zeroAt, from, to, all, totalG } = data;
  const nowV = [...pts].reverse().find((p) => p.t <= now)?.v ?? 0;
  const cur = stageAt(nowV);
  const top = Math.max(0.7, Math.ceil(peak.v * 1.15 * 10) / 10);
  const x = (t: number) => PAD.l + ((t - from) / (to - from)) * (W - PAD.l - PAD.r);
  const y = (v: number) => H - PAD.b - (Math.min(v, top) / top) * (H - PAD.t - PAD.b);
  const line = (list: typeof pts) =>
    list.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const past = pts.filter((p) => p.t <= now);
  const future = pts.filter((p) => p.t >= now);
  const area = `${line(pts)} L${x(to)},${y(0)} L${x(from)},${y(0)} Z`;
  const hv = hover ?? now;
  const hp = [...pts].reverse().find((p) => p.t <= hv) ?? pts[0];
  const hs = stageAt(hp.v);
  const stepH = Math.max(1, Math.round((to - from) / HOUR / 6));
  const ticks: number[] = [];
  for (let t = Math.ceil(from / (stepH * HOUR)) * stepH * HOUR; t <= to; t += stepH * HOUR)
    ticks.push(t);
  const move = (e: React.PointerEvent) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return;
    const px = ((e.clientX - r.left) / r.width) * W;
    setHover(
      Math.min(to, Math.max(from, from + ((px - PAD.l) / (W - PAD.l - PAD.r)) * (to - from))),
    );
  };
  const drinks = doses.length;

  return (
    <>
      <div className="mt-3 flex items-center gap-3">
        <div className="w-20 shrink-0 sm:w-28">
          <AlcoholFigure level={Math.min(1, nowV / top)} color={cur ? COLOR[cur.tone] : COLOR.ok} />
        </div>
        <div className="min-w-0">
          <p className="font-display text-2xl font-extrabold tabular-nums leading-none">
            {nf(nowV, 2)} <span className="text-xs font-semibold text-muted-foreground">g/L</span>
          </p>
          <p className="mt-1 text-sm font-bold" style={{ color: cur ? COLOR[cur.tone] : COLOR.ok }}>
            {cur ? cur.label : "Sem álcool no sangue"}
          </p>
          <p className="text-[11px] leading-snug text-muted-foreground">
            {cur ? cur.symptoms : "Nenhum efeito estimado agora."}
          </p>
        </div>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
        <Kpi
          label="Agora"
          value={`${nf(nowV, 2)} g/L`}
          sub={cur ? cur.label : "Sem efeito"}
          color={cur ? COLOR[cur.tone] : COLOR.ok}
        />
        <Kpi label="Pico" value={`${nf(peak.v, 2)} g/L`} sub={`às ${hhmm(peak.t)}`} />
        <Kpi
          label="Zera por volta de"
          value={zeroAt ? hhmm(zeroAt.t) : nowV >= 0.02 ? "além do previsto" : "já zerou"}
          sub={zeroAt ? (zeroAt.t - now > 0 ? `em ${nf((zeroAt.t - now) / HOUR, 1)} h` : "") : ""}
        />
        <Kpi
          label="Álcool puro hoje"
          value={`${nf(totalG, 0)} g`}
          sub={`${drinks} ${drinks === 1 ? "dose" : "doses"} · ${nf(totalG / 10, 1)} unid.`}
        />
      </dl>

      <p className="mt-3 flex items-baseline justify-between text-xs" aria-live="polite">
        <span className="font-mono font-bold tabular-nums text-muted-foreground">
          {hover === null ? "Agora" : hhmm(hover)}
          {hv > now ? " (projeção)" : ""}
        </span>
        <span className="font-semibold" style={{ color: hs ? COLOR[hs.tone] : COLOR.ok }}>
          {nf(hp.v, 2)} g/L · {hs ? hs.label : "sem efeito"}
        </span>
      </p>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-pan-y select-none"
        role="img"
        aria-label="Álcool no sangue ao longo do tempo, por faixa de efeito"
        onPointerMove={move}
        onPointerDown={move}
        onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
      >
        {ALCOHOL_STAGES.filter((s) => s.from < top).map((s) => {
          const y1 = y(Math.min(s.to, top));
          const y0 = y(s.from);
          return (
            <g key={s.key}>
              <rect
                x={PAD.l}
                y={y1}
                width={W - PAD.l - PAD.r}
                height={y0 - y1}
                fill={COLOR[s.tone]}
                opacity={s.tone === "warn" ? 0.1 : 0.07 + s.from * 0.04}
              />
              {y0 - y1 > 12 && (
                <text
                  x={W - PAD.r - 4}
                  y={y1 + 11}
                  textAnchor="end"
                  className="fill-muted-foreground"
                  fontSize="9.5"
                >
                  {s.label}
                </text>
              )}
            </g>
          );
        })}
        {[0, top / 2, top].map((v) => (
          <g key={v}>
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={y(v)}
              y2={y(v)}
              stroke="currentColor"
              className="text-border"
            />
            <text
              x={PAD.l - 5}
              y={y(v) + 3}
              textAnchor="end"
              fontSize="9.5"
              className="fill-muted-foreground"
            >
              {nf(v, 1)}
            </text>
          </g>
        ))}
        <line
          x1={PAD.l}
          x2={W - PAD.r}
          y1={y(0.6)}
          y2={y(0.6)}
          stroke="#ef4444"
          strokeDasharray="4 3"
          strokeWidth="1"
        />
        <text x={PAD.l + 4} y={y(0.6) - 3} fontSize="9.5" fill="#ef4444">
          0,6 g/L · crime de trânsito
        </text>
        {ticks.map((t) => (
          <text
            key={t}
            x={x(t)}
            y={H - 10}
            textAnchor="middle"
            fontSize="9.5"
            className="fill-muted-foreground"
          >
            {hhmm(t)}
          </text>
        ))}
        <path d={area} fill="#7c3aed" opacity="0.14" />
        <path
          d={line(past)}
          fill="none"
          stroke="#7c3aed"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d={line(future)}
          fill="none"
          stroke="#7c3aed"
          strokeWidth="2.5"
          strokeDasharray="5 4"
        />
        {doses.map((d) => (
          <g key={d.id}>
            <line
              x1={x(d.t)}
              x2={x(d.t)}
              y1={y(0)}
              y2={y(0) - 14}
              stroke="#7c3aed"
              strokeWidth="1.5"
            />
            <circle cx={x(d.t)} cy={y(0) - 17} r="4.5" fill="#7c3aed" />
            <title>{`${hhmm(d.t)} · ${d.label} ${d.ml} ml (${nf(d.g, 1)} g de álcool)`}</title>
          </g>
        ))}
        {now >= from && now <= to && (
          <line
            x1={x(now)}
            x2={x(now)}
            y1={PAD.t}
            y2={y(0)}
            stroke="currentColor"
            strokeWidth="1"
            className="text-foreground"
            opacity="0.5"
          />
        )}
        {hover !== null && (
          <g>
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={PAD.t}
              y2={y(0)}
              stroke="#7c3aed"
              strokeWidth="1"
            />
            <circle cx={x(hp.t)} cy={y(hp.v)} r="4" fill="#fff" stroke="#7c3aed" strokeWidth="2" />
          </g>
        )}
      </svg>
      <p className="text-[10.5px] text-muted-foreground">
        Círculos = cada bebida · linha cheia = já passou · tracejada = previsão · linha vertical =
        agora.
      </p>

      <h4 className="mt-3 text-xs font-bold">Bebidas registradas</h4>
      <ul className="mt-1 divide-y divide-border border border-border text-xs">
        {doses.map((d) => (
          <li key={d.id} className="flex items-baseline justify-between gap-2 px-2 py-1.5">
            <span className="min-w-0 truncate">
              <b className="font-mono tabular-nums">{hhmm(d.t)}</b> {d.label}
            </span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {d.ml} ml · {nf(d.abv, 1)}% · {nf(d.g, 1)} g
            </span>
          </li>
        ))}
      </ul>

      <AlcoholStages series={all} now={now} />
      <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
        Estimativa pela fórmula de Widmark (peso, sexo, comida no estômago; eliminação ~0,15 g/L por
        hora). Não é bafômetro e não serve para decidir se pode dirigir: pela Lei Seca, qualquer
        álcool já é infração. Para cada dose de álcool, beba um copo de água. Se houver sono
        profundo, vômitos seguidos ou respiração lenta, ligue 192 (SAMU).
      </p>
    </>
  );
}

function Kpi({
  label,
  value,
  sub,
  color,
}: {
  label: string;
  value: string;
  sub?: string;
  color?: string;
}) {
  return (
    <div
      className="bg-muted/50 p-2"
      style={color ? { borderTop: `3px solid ${color}` } : undefined}
    >
      <dt className="text-[10px] text-muted-foreground">{label}</dt>
      <dd className="font-display text-sm font-extrabold tabular-nums">{value}</dd>
      {sub && <dd className="text-[10px] text-muted-foreground">{sub}</dd>}
    </div>
  );
}
