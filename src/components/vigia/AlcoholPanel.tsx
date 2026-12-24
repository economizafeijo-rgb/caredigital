import { ink } from "@/lib/ink";
import { useEffect, useMemo, useRef, useState } from "react";
import { GlassWater, Wine } from "lucide-react";
import { HOUR } from "@/lib/body-engine";
import { ALCOHOL_STAGES, bacSeries, stageAt } from "@/lib/metabolic-curves";
import { AlcoholCan } from "./AlcoholCan";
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

const H = 132;
const PAD = { l: 30, r: 8, t: 8, b: 20 };

/** Painel próprio do álcool: gráfico por faixas de efeito, bebidas, previsão de zerar e estágios. */
type DoseLike = { t: number; label: string; ml: number; g: number };

/** Doses da "noite": a sequência contínua que termina na última bebida (intervalos de até 4 h), mesmo passando da meia-noite. */
function nightSession<T extends DoseLike>(doses: T[], now: number): T[] {
  if (!doses.length) return [];
  const last = doses[doses.length - 1];
  if (now - last.t > 12 * HOUR) return [];
  let i = doses.length - 1;
  while (i > 0 && doses[i].t - doses[i - 1].t <= 4 * HOUR) i--;
  return doses.slice(i);
}

/** Recipiente de cada tipo de bebida, para contar latas, taças e doses pelo volume. */
const VESSEL: Array<[RegExp, number, string, string]> = [
  [/cerveja/i, 350, "lata", "latas"],
  [/vinho|espumante/i, 150, "taça", "taças"],
  [/destilado/i, 50, "dose", "doses"],
  [/caipirinha|drink|coquetel/i, 250, "copo", "copos"],
];
const fmtUnits = (v: number) => nf(Math.round(v * 2) / 2, 1);

/** "3 latas de cerveja · 1 taça de vinho": conta pelo volume (2 latas num registro = 2 latas). */
function drinksText(list: DoseLike[]) {
  const by = new Map<string, { n: number; one: string; many: string; type: string }>();
  for (const d of list) {
    const v = VESSEL.find(([re]) => re.test(d.label));
    const ml = Number(d.ml) || 0;
    // Long neck (330 ml) também conta como uma unidade de cerveja.
    const size = v ? (v[1] === 350 && ml > 0 && ml % 330 === 0 && ml % 350 !== 0 ? 330 : v[1]) : 0;
    const n = v && ml > 0 ? ml / size : 1;
    const key = v ? `${v[2]}|${d.label}` : d.label;
    const cur = by.get(key) ?? {
      n: 0,
      one: v?.[2] ?? "bebida",
      many: v?.[3] ?? "bebidas",
      type: d.label.toLowerCase(),
    };
    cur.n += n;
    by.set(key, cur);
  }
  return [...by.values()]
    .map((x) => `${fmtUnits(x.n)} ${Math.round(x.n * 2) / 2 > 1 ? x.many : x.one} de ${x.type}`)
    .join(" · ");
}

/** Bloco "quanto foi ingerido": cerveja em ml e latas, outras bebidas e álcool puro. */
function IntakeTotal({ title, sub, list }: { title: string; sub: string; list: DoseLike[] }) {
  const byType = new Map<string, number>();
  for (const d of list) byType.set(d.label, (byType.get(d.label) ?? 0) + (Number(d.ml) || 0));
  const beerMl = [...byType].filter(([k]) => /cerveja/i.test(k)).reduce((s, [, v]) => s + v, 0);
  const totalMl = [...byType.values()].reduce((s, v) => s + v, 0);
  const g = list.reduce((s, d) => s + d.g, 0);
  return (
    <div className="min-w-0 p-2">
      <p className="text-[10.5px] font-semibold uppercase tracking-wide text-muted-foreground">
        {title} <span className="font-normal normal-case tracking-normal">· {sub}</span>
      </p>
      {list.length === 0 ? (
        <p className="mt-0.5 text-xs text-muted-foreground">Nada registrado.</p>
      ) : (
        <>
          <p className="mt-0.5 font-display text-lg font-extrabold leading-tight tabular-nums">
            {nf(totalMl, 0)} ml
          </p>
          {beerMl > 0 && (
            <p className="text-[11px] font-semibold tabular-nums">
              {drinksText(list.filter((d) => /cerveja/i.test(d.label)))} ({nf(beerMl, 0)} ml)
            </p>
          )}
          {[...byType]
            .filter(([k]) => !/cerveja/i.test(k))
            .map(([k, v]) => (
              <p key={k} className="text-[11px] tabular-nums text-muted-foreground">
                {drinksText(list.filter((d) => d.label === k))} ({nf(v, 0)} ml)
              </p>
            ))}
          <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
            {nf(g, 0)} g de álcool puro · {list.length}{" "}
            {list.length === 1 ? "registro" : "registros"}
          </p>
        </>
      )}
    </div>
  );
}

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
    // O volume das bebidas alcoólicas também entra nos líquidos do dia (Hidratação).
    const totalMl = doses.filter((d) => d.t >= start).reduce((s, d) => s + (Number(d.ml) || 0), 0);
    return {
      doses,
      pts,
      peak,
      zeroAt,
      from: pts[0].t,
      to: pts[pts.length - 1].t,
      all,
      totalG,
      totalMl,
    };
  }, [alcohol, entries, weightKg, sex, now, start]);

  return (
    <section
      aria-label="Álcool no organismo"
      className="mt-3 min-w-0 border border-border bg-card p-2.5"
    >
      <header className="flex items-center gap-2">
        <span className="grid size-6 place-items-center bg-violet-500/15 text-violet-500">
          <Wine size={14} aria-hidden />
        </span>
        <h3 className="text-sm font-bold leading-tight">Álcool no organismo</h3>
        <span className="ml-auto text-[10.5px] text-muted-foreground">estimativa</span>
      </header>
      {!data ? (
        <p className="mt-2 flex items-center gap-2 bg-muted/40 p-2.5 text-xs text-muted-foreground">
          <GlassWater size={16} aria-hidden />
          Nenhuma bebida alcoólica registrada. Ao registrar cerveja, vinho, champanhe ou destilado,
          o gráfico e os horários aparecem aqui.
        </p>
      ) : (
        <Body data={data} now={now} start={start} hover={hover} setHover={setHover} svgRef={ref} />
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
  totalMl: number;
} | null;

/** Largura real do contêiner, para desenhar o gráfico em pixels (sem esticar nem ficar enorme). */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(220, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function Body({
  data,
  now,
  start,
  hover,
  setHover,
  svgRef,
}: {
  data: Data;
  now: number;
  start: number;
  hover: number | null;
  setHover: (t: number | null) => void;
  svgRef: React.RefObject<SVGSVGElement | null>;
}) {
  const [boxRef, W] = useWidth();
  const { pts, doses, peak, zeroAt, from, to, all, totalG, totalMl } = data;
  const nowV = [...pts].reverse().find((p) => p.t <= now)?.v ?? 0;
  const cur = stageAt(nowV);
  const col = cur ? COLOR[cur.tone] : COLOR.ok;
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
  const stepH = Math.max(1, Math.ceil((to - from) / HOUR / Math.max(3, Math.floor(W / 70))));
  const ticks: number[] = [];
  for (let t = Math.ceil(from / (stepH * HOUR)) * stepH * HOUR; t <= to; t += stepH * HOUR)
    ticks.push(t);
  const move = (e: React.PointerEvent) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return;
    const px = e.clientX - r.left;
    setHover(
      Math.min(to, Math.max(from, from + ((px - PAD.l) / (W - PAD.l - PAD.r)) * (to - from))),
    );
  };
  const nDoses = doses.length;
  const peakStage = stageAt(peak.v);

  return (
    <>
      <div className="mt-2 flex items-center gap-3">
        <div className="w-11 shrink-0">
          <AlcoholCan level={Math.min(1, nowV / top)} color={col} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-display text-xl font-extrabold tabular-nums leading-none">
              {nf(nowV, 2)}
            </span>
            <span className="text-[11px] text-muted-foreground">g/L agora</span>
            <span
              className="px-1.5 py-0.5 text-[11px] font-bold leading-none text-white"
              style={{ background: col }}
            >
              {cur ? cur.label : "Sem efeito"}
            </span>
            {/* O álcool leva 30–60 min para chegar ao sangue: mostra para onde está indo. */}
            {peakStage && peak.t > now && peakStage.key !== cur?.key && (
              <span
                className="text-[11px] font-semibold"
                style={{ color: ink(COLOR[peakStage.tone]) }}
              >
                → {peakStage.label} por volta das {hhmm(peak.t)}
              </span>
            )}
          </p>
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
            {zeroAt
              ? `Zera por volta das ${hhmm(zeroAt.t)} (em ${nf((zeroAt.t - now) / HOUR, 1)} h)`
              : nowV >= 0.02
                ? "Zera além do período previsto"
                : "Já zerou"}
            {" · pico "}
            {nf(peak.v, 2)} às {hhmm(peak.t)}
            {" · hoje: "}
            {drinksText(doses.filter((d) => d.t >= start)) || "nada"} ({nf(totalG, 0)} g de álcool)
            {totalMl > 0 && ` · ${nf(totalMl, 0)} ml somados aos líquidos do dia`}
          </p>
        </div>
      </div>

      {(() => {
        const today = doses.filter((d) => d.t >= start);
        const night = nightSession(doses, now);
        const sameSet = night.length === today.length && night.every((d) => d.t >= start);
        return (
          <div
            aria-label="Total ingerido"
            className={`mt-2 grid divide-border border border-border ${sameSet || !night.length ? "" : "grid-cols-2 divide-x"}`}
          >
            <IntakeTotal
              title={sameSet ? "Total ingerido hoje" : "Hoje"}
              sub="desde 00:00"
              list={today}
            />
            {!sameSet && night.length > 0 && (
              <IntakeTotal title="Esta noite" sub={`desde ${hhmm(night[0].t)}`} list={night} />
            )}
          </div>
        );
      })()}

      <div ref={boxRef} className="mt-2 min-w-0">
        <p className="flex items-baseline justify-between text-[11px]" aria-live="polite">
          <span className="font-mono font-semibold tabular-nums text-muted-foreground">
            {hover === null ? "Agora" : hhmm(hover)}
            {hv > now ? " (previsão)" : ""}
          </span>
          <span
            className="font-semibold tabular-nums"
            style={{ color: ink(hs ? COLOR[hs.tone] : COLOR.ok) }}
          >
            {nf(hp.v, 2)} g/L · {hs ? hs.label : "sem efeito"}
          </span>
        </p>
        <svg
          ref={svgRef}
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          className="block touch-pan-y select-none"
          role="img"
          aria-label="Álcool no sangue ao longo do tempo, por faixa de efeito"
          onPointerMove={move}
          onPointerDown={move}
          onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
        >
          {ALCOHOL_STAGES.filter((st) => st.from < top).map((st) => {
            const y1 = y(Math.min(st.to, top));
            const y0 = y(st.from);
            return (
              <rect
                key={st.key}
                x={PAD.l}
                y={y1}
                width={W - PAD.l - PAD.r}
                height={y0 - y1}
                fill={COLOR[st.tone]}
                opacity={st.tone === "warn" ? 0.09 : 0.05 + st.from * 0.04}
              />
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
                strokeWidth="0.75"
              />
              <text
                x={PAD.l - 4}
                y={y(v) + 3}
                textAnchor="end"
                fontSize="9"
                className="fill-muted-foreground"
              >
                {nf(v, 1)}
              </text>
            </g>
          ))}
          {top > 0.6 && (
            <>
              <line
                x1={PAD.l}
                x2={W - PAD.r}
                y1={y(0.6)}
                y2={y(0.6)}
                stroke="var(--nv-red)"
                strokeDasharray="3 3"
                strokeWidth="0.75"
              />
              <text
                x={W - PAD.r - 2}
                y={y(0.6) - 2}
                textAnchor="end"
                fontSize="8.5"
                fill="var(--nv-red)"
              >
                0,6 g/L limite do crime de trânsito
              </text>
            </>
          )}
          {ticks.map((t) => (
            <text
              key={t}
              x={x(t)}
              y={H - 6}
              textAnchor="middle"
              fontSize="9"
              className="fill-muted-foreground"
            >
              {hhmm(t)}
            </text>
          ))}
          <path d={area} fill="#7c3aed" opacity="0.12" />
          <path
            d={line(past)}
            fill="none"
            stroke="#7c3aed"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d={line(future)}
            fill="none"
            stroke="#7c3aed"
            strokeWidth="2"
            strokeDasharray="4 3"
          />
          {doses.map((d) => (
            <g key={d.id}>
              <line
                x1={x(d.t)}
                x2={x(d.t)}
                y1={y(0)}
                y2={y(0) - 8}
                stroke="#7c3aed"
                strokeWidth="1.25"
              />
              <circle cx={x(d.t)} cy={y(0) - 10} r="3" fill="#7c3aed" />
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
              opacity="0.45"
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
              <circle
                cx={x(hp.t)}
                cy={y(hp.v)}
                r="3.5"
                fill="#fff"
                stroke="#7c3aed"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>
        <p className="text-[10.5px] text-muted-foreground">
          Círculo = bebida · linha cheia = passado · tracejada = previsão · barra = agora
        </p>
      </div>

      <AlcoholStages series={all} now={now} />

      <details className="mt-2 text-[11px] text-muted-foreground">
        <summary className="cursor-pointer select-none font-medium">
          Bebidas registradas ({nDoses})
        </summary>
        <ul className="mt-1 divide-y divide-border border border-border">
          {doses.map((d) => (
            <li key={d.id} className="flex items-baseline justify-between gap-2 px-2 py-1">
              <span className="min-w-0 truncate">
                <b className="font-mono tabular-nums text-foreground">{hhmm(d.t)}</b> {d.label}
              </span>
              <span className="shrink-0 tabular-nums">
                {d.ml} ml · {nf(d.abv, 1)}% · {nf(d.g, 1)} g
              </span>
            </li>
          ))}
        </ul>
      </details>
      <p className="mt-2 text-[10.5px] leading-snug text-muted-foreground">
        Fórmula de Widmark (peso, sexo, comida no estômago; eliminação ~0,15 g/L por hora). Não
        substitui bafômetro nem serve para decidir se pode dirigir: pela Lei Seca, qualquer álcool é
        infração. Sono profundo, vômitos seguidos ou respiração lenta: ligue 192 (SAMU).
      </p>
    </>
  );
}
