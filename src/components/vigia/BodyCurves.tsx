import { ink } from "@/lib/ink";
import { useMemo, useRef, useState } from "react";
import { caffeineAt, HOUR, series, type Activity, type Profile } from "@/lib/body-engine";
import type { ReactNode } from "react";
import { getCaffeineHalfLife } from "@/lib/body-engine";
import { isLiquid, sumNutrients, type Nutrients } from "@/lib/food-parser";
import {
  FAT_KINETICS,
  LACTOSE_KINETICS,
  PROTEIN_KINDS,
  PROTEIN_PER_MEAL_G_KG,
  bacBand,
  bacSeries,
  glucoseBand,
  glucoseDelta,
  loadAt,
  proteinKind,
  type Load,
  type MealMacro,
} from "@/lib/metabolic-curves";
import type { AlcoholRecord, CaffeineRecord, LactoseRecord } from "./useIntakeRecords";

const TZ = "America/Rio_Branco";
const hhmm = (t: number) =>
  new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(t);
const nf = (v: number, d = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: d });

type Pt = { t: number; v: number };
type Ref = { v: number; label: string; tone: "ok" | "warn" | "danger" };
type Mark = { t: number; label: string };
type Band = { label: string; tone: "ok" | "warn" | "danger" };
type Tab = {
  id: string;
  label: string;
  color: string;
  title: string;
  points: Pt[];
  fmt: (v: number) => string;
  refs: Ref[];
  marks: Mark[];
  band?: (v: number) => Band;
  /** Abaixo disto o valor conta como "zerado" para o aviso de quando volta ao normal. */
  low: number;
  lowText: string;
  /** Valor mínimo do eixo, para curvas pequenas não parecerem enormes. */
  floor: number;
  note: string;
  empty: string;
  extra?: ReactNode;
};

const TONE = {
  ok: "text-emerald-600 dark:text-emerald-300",
  warn: "text-amber-600 dark:text-amber-300",
  danger: "text-rose-600 dark:text-rose-200",
} as const;
const REF_STROKE = { ok: "#5eead4", warn: "#fcd34d", danger: "#fda4af" } as const;

const W = 640;
const H = 230;
const PAD = { l: 46, r: 12, t: 12, b: 26 };

/** Gráfico interativo do dia (0h a 24h, horário do Acre): toque ou passe o mouse para ler. */
function DayChart({ tab, now, start }: { tab: Tab; now: number; start: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const end = start + 24 * HOUR;
  const dataMax = Math.max(0, ...tab.points.map((p) => p.v));
  const refMax = Math.max(0, ...tab.refs.map((r) => r.v));
  const top = Math.max(tab.floor, dataMax * 1.15, refMax <= dataMax * 3 ? refMax * 1.12 : 0);
  const x = (t: number) => PAD.l + ((t - start) / (end - start)) * (W - PAD.l - PAD.r);
  const y = (v: number) => H - PAD.b - (v / top) * (H - PAD.t - PAD.b);
  const path = (pts: Pt[]) =>
    pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
  const past = tab.points.filter((p) => p.t <= now);
  const future = tab.points.filter((p) => p.t >= now);

  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const px = ((e.clientX - box.left) / box.width) * W;
    const t = start + ((px - PAD.l) / (W - PAD.l - PAD.r)) * (end - start);
    setHover(Math.min(end, Math.max(start, t)));
  };
  const at = (t: number) => {
    const pts = tab.points;
    if (!pts.length) return 0;
    const step = pts.length > 1 ? pts[1].t - pts[0].t : 1;
    const i = Math.min(pts.length - 1, Math.max(0, Math.round((t - pts[0].t) / step)));
    return pts[i].v;
  };
  const near = hover === null ? [] : tab.marks.filter((m) => Math.abs(m.t - hover) < 25 * 60_000);
  const shown = hover ?? now;
  const val = at(shown);
  const band = tab.band?.(val);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => top * f);

  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm" aria-live="polite">
        <span className="font-mono text-xs font-bold tabular-nums text-muted-foreground">
          {hover === null ? "Agora" : hhmm(hover)}{" "}
          {hover !== null && hover > now ? "(projeção)" : ""}
        </span>
        <strong className="font-display text-lg tabular-nums" style={{ color: ink(tab.color) }}>
          {tab.fmt(val)}
        </strong>
        {band && <span className={`text-xs font-semibold ${TONE[band.tone]}`}>{band.label}</span>}
      </div>
      {near.length > 0 && (
        <p className="text-[11px] text-muted-foreground">{near.map((m) => m.label).join(" · ")}</p>
      )}
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="mx-auto mt-1 block h-[200px] w-full max-w-[720px] touch-pan-y select-none sm:h-[220px]"
        role="img"
        aria-label={`${tab.title} ao longo do dia`}
        onPointerMove={move}
        onPointerDown={move}
        onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={y(v)}
              y2={y(v)}
              stroke="currentColor"
              className="text-border"
              strokeWidth="1"
            />
            <text
              x={PAD.l - 6}
              y={y(v) + 3}
              textAnchor="end"
              className="fill-muted-foreground"
              fontSize="10"
            >
              {nf(v, top < 4 ? 1 : 0)}
            </text>
          </g>
        ))}
        {[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => (
          <text
            key={h}
            x={x(start + h * HOUR)}
            y={H - 8}
            textAnchor={h === 0 ? "start" : h === 24 ? "end" : "middle"}
            className="fill-muted-foreground"
            fontSize="10"
          >
            {String(h % 24).padStart(2, "0")}h
          </text>
        ))}
        {tab.refs
          .filter((r) => r.v <= top)
          .map((r) => (
            <g key={r.label}>
              <line
                x1={PAD.l}
                x2={W - PAD.r}
                y1={y(r.v)}
                y2={y(r.v)}
                stroke={REF_STROKE[r.tone]}
                strokeDasharray="4 5"
                strokeWidth="1"
                strokeOpacity=".6"
              />
              <text
                x={W - PAD.r - 2}
                y={y(r.v) - 4}
                textAnchor="end"
                fontSize="10"
                fill={ink(REF_STROKE[r.tone])}
              >
                {r.label}
              </text>
            </g>
          ))}
        {past.length > 1 && (
          <path
            d={`${path(past)}L${x(past[past.length - 1].t)},${y(0)}L${x(past[0].t)},${y(0)}Z`}
            fill={tab.color}
            fillOpacity=".14"
          />
        )}
        <path d={path(past)} fill="none" stroke={tab.color} strokeWidth="2.25" />
        {future.length > 1 && (
          <path
            d={path(future)}
            fill="none"
            stroke={tab.color}
            strokeWidth="1.75"
            strokeDasharray="4 5"
            strokeOpacity=".75"
          />
        )}
        {tab.marks.map((m, i) => (
          <path
            key={i}
            d={`M${x(m.t) - 4},${y(0) + 1}L${x(m.t) + 4},${y(0) + 1}L${x(m.t)},${y(0) - 7}Z`}
            fill={tab.color}
          />
        ))}
        <line
          x1={x(now)}
          x2={x(now)}
          y1={PAD.t}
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
              y1={PAD.t}
              y2={y(0)}
              stroke={tab.color}
              strokeWidth="1"
            />
            <circle
              cx={x(hover)}
              cy={y(val)}
              r="5"
              fill={tab.color}
              stroke="var(--card, #fff)"
              strokeWidth="2"
            />
          </g>
        )}
      </svg>
    </div>
  );
}

type Entry = {
  at: string;
  text: string;
  foods: { id: string; name: string; nutrients: Nutrients }[];
  direct?: Nutrients;
  entryType?: string;
};

/**
 * Curvas do corpo ao longo do dia: cafeína, álcool, glicose, proteína, gordura e lactose,
 * calculadas com o que foi registrado hoje (e ontem à noite, para o que ainda está no corpo).
 */
export function BodyCurves({
  entries,
  caffeine,
  lactose,
  alcohol,
  acts,
  profile,
  now,
  start,
}: {
  entries: Entry[];
  caffeine: CaffeineRecord[];
  lactose: LactoseRecord[];
  alcohol: AlcoholRecord[];
  acts: Activity[];
  profile: Profile;
  now: number;
  start: number;
}) {
  const [tabId, setTabId] = useState("glicose");

  const tabs = useMemo<Tab[]>(() => {
    const end = start + 24 * HOUR;
    const weight = profile.weightKg && profile.weightKg > 20 ? profile.weightKg : null;
    const todays = entries
      .map((e) => {
        const n = e.direct ?? sumNutrients(e.foods.map((f) => f.nutrients));
        return { e, n, t: Date.parse(e.at) };
      })
      .filter((x) => Number.isFinite(x.t));
    const names = (e: Entry) => [e.text, ...e.foods.map((f) => f.name)].join(" ");
    const short = (s: string) => (s.length > 38 ? s.slice(0, 36) + "…" : s);

    const meals: MealMacro[] = todays.map(({ e, n, t }) => ({
      t,
      carbs: n.carbs || 0,
      fiber: n.fiber || 0,
      fat: n.fat || 0,
      protein: n.protein || 0,
      liquid:
        e.entryType === "beverage" || (e.foods.length > 0 && e.foods.every((f) => isLiquid(f.id))),
    }));
    const glu = series(start, end, 10, (t) => glucoseDelta(meals, acts, weight, t)).map((p) => ({
      t: p.t,
      v: p.v,
    }));

    const protLoads: Load[] = todays
      .filter((x) => x.n.protein >= 1)
      .map(({ e, n, t }) => ({ t, g: n.protein, kind: PROTEIN_KINDS[proteinKind(names(e))] }));
    const prot = series(start, end, 10, (t) => loadAt(protLoads, PROTEIN_KINDS.mista, t)).map(
      (p) => ({ t: p.t, v: p.v }),
    );
    const fatLoads: Load[] = todays
      .filter((x) => x.n.fat >= 1)
      .map(({ n, t }) => ({ t, g: n.fat }));
    const fat = series(start, end, 10, (t) => loadAt(fatLoads, FAT_KINETICS, t)).map((p) => ({
      t: p.t,
      v: p.v,
    }));

    const cafDoses = caffeine.map((c) => ({ t: Date.parse(c.at), mg: c.mg }));
    const caf = series(start, end, 10, (t) => caffeineAt(cafDoses, t)).map((p) => ({
      t: p.t,
      v: p.v,
    }));

    const lacLoads: Load[] = lactose.map((l) => ({ t: Date.parse(l.at), g: l.g }));
    const lac = series(start, end, 10, (t) => loadAt(lacLoads, LACTOSE_KINETICS, t)).map((p) => ({
      t: p.t,
      v: p.v,
    }));

    // Bebida com comida: refeição sólida de 2 h antes até 30 min depois do drink.
    const solidMeals = todays.filter(
      ({ e, n }) => e.entryType !== "beverage" && (n.kcal || 0) >= 150,
    );
    const alcDoses = alcohol.map((a) => {
      const t = Date.parse(a.at);
      return {
        t,
        g: a.g,
        withFood: solidMeals.some((m) => m.t >= t - 2 * HOUR && m.t <= t + 30 * 60_000),
      };
    });
    const bac = bacSeries(alcDoses, { weightKg: weight, sex: profile.sex }, start, end, 10);

    const gMin = (weight ?? 70) * PROTEIN_PER_MEAL_G_KG[0];
    const gMax = (weight ?? 70) * PROTEIN_PER_MEAL_G_KG[1];
    const today = (t: number) => t >= start && t < end;

    return [
      {
        id: "glicose",
        label: "Glicose",
        color: "#a855f7",
        title: "Glicose no sangue (variação estimada)",
        points: glu,
        fmt: (v) => `+${nf(v)} mg/dL`,
        refs: [
          { v: 30, label: "suave até +30", tone: "ok" },
          { v: 60, label: "alta acima de +60", tone: "danger" },
        ],
        marks: todays
          .filter((x) => (x.n.carbs || 0) >= 5 && today(x.t))
          .map(({ e, n, t }) => ({
            t,
            label: `${short(e.text)} (${nf(n.carbs)} g de carboidrato)`,
          })),
        band: (v) => glucoseBand(v),
        low: 5,
        lowText: "volta ao nível de jejum às",
        floor: 70,
        note: "Estimativa da subida em relação ao jejum, não é glicemia. Sobe com o carboidrato líquido; gordura, proteína e fibra atrasam e achatam; uma caminhada de 10 a 15 min depois de comer reduz o pico. Metas de referência: abaixo de 140 mg/dL 2 h após comer (OMS, sem diabetes) e abaixo de 180 mg/dL (ADA, com diabetes). Quem tem diabetes deve acompanhar pelo glicosímetro.",
        empty: "Nenhuma refeição com carboidrato registrada hoje.",
      },
      {
        id: "proteina",
        label: "Proteína",
        color: "#fb923c",
        title: "Aminoácidos chegando ao sangue",
        points: prot,
        fmt: (v) => `${nf(v, 1)} g`,
        refs: [{ v: gMin, label: `mín. por refeição (${nf(gMin)} g)`, tone: "ok" }],
        marks: todays
          .filter((x) => x.n.protein >= 1 && today(x.t))
          .map(({ e, n, t }) => ({
            t,
            label: `${short(e.text)} (${nf(n.protein)} g, ${PROTEIN_KINDS[proteinKind(names(e))].label.toLowerCase()})`,
          })),
        low: 1,
        lowText: "volta ao nível basal às",
        floor: 20,
        note: `Quanto da proteína da refeição está chegando ao sangue (cada refeição vale seus gramas no pico). Whey chega em ~1 h; carne, ovo e laticínios em 2 h; caseína em 3 a 4 h. Para estimular o músculo, a meta é de ${nf(gMin)} a ${nf(gMax)} g por refeição (0,25 a 0,40 g/kg${weight ? "" : "; usando 70 kg porque falta o peso no perfil"}).`,
        empty: "Nenhuma proteína registrada hoje.",
      },
      {
        id: "gordura",
        label: "Gordura",
        color: "#f59e0b",
        title: "Gordura da refeição no sangue",
        points: fat,
        fmt: (v) => `${nf(v, 1)} g`,
        refs: [],
        marks: todays
          .filter((x) => x.n.fat >= 1 && today(x.t))
          .map(({ e, n, t }) => ({ t, label: `${short(e.text)} (${nf(n.fat)} g de gordura)` })),
        low: 1,
        lowText: "volta ao nível basal às",
        floor: 15,
        note: "A gordura é digerida devagar: os triglicerídeos do sangue sobem por 3 a 5 horas depois de comer e só voltam ao normal em ~8 horas. Refeições muito gordurosas seguidas mantêm o sangue carregado o dia todo. Limite da OMS: gordura saturada abaixo de 10% das calorias e trans abaixo de 1%.",
        empty: "Nenhuma gordura registrada hoje.",
      },
      {
        id: "alcool",
        label: "Álcool",
        color: "#14b8a6",
        title: "Álcool no sangue (estimativa)",
        points: bac,
        fmt: (v) => `${nf(v, 2)} g/L`,
        refs: [{ v: 0.6, label: "0,6 g/L: crime de trânsito", tone: "danger" }],
        marks: alcohol
          .filter((a) => today(Date.parse(a.at)))
          .map((a) => ({
            t: Date.parse(a.at),
            label: `${a.label} ${a.ml} ml (${nf(a.g, 1)} g de álcool)`,
          })),
        band: (v) => bacBand(v),
        low: 0.02,
        lowText: "sem álcool no sangue às",
        floor: 0.7,
        note: `${alcDoses.some((d) => d.withFood) ? "Drinks com refeição: absorção mais lenta e pico cerca de metade do jejum. " : alcDoses.length ? "Em jejum: absorção rápida e pico maior; comer antes reduz o pico. " : ""}Fórmula de Widmark: dose ÷ (peso × ${profile.sex && /^f/i.test(profile.sex) ? "0,55" : /^m/i.test(profile.sex ?? "") ? "0,68" : "0,60"}) menos 0,15 g/L por hora. Varia muito com comida no estômago, genética e remédios, e NÃO serve para decidir se pode dirigir: pela Lei Seca, qualquer álcool já é infração. Mesmo pouco álcool não hidrata e atrapalha o sono.`,
        empty: "Nenhuma bebida alcoólica registrada hoje.",
      },
      {
        id: "cafeina",
        label: "Cafeína",
        color: "#f59e0b",
        title: "Cafeína no corpo",
        points: caf,
        fmt: (v) => `${nf(v)} mg`,
        refs: [{ v: 50, label: "50 mg: não atrapalha o sono", tone: "ok" }],
        marks: caffeine
          .filter((c) => today(Date.parse(c.at)))
          .map((c) => ({ t: Date.parse(c.at), label: `${c.label} (${nf(c.mg)} mg)` })),
        low: 50,
        lowText: "cai abaixo de 50 mg às",
        floor: 120,
        note: `Absorção em ~45 min e meia-vida de ${getCaffeineHalfLife().toLocaleString("pt-BR")} h pelo seu perfil (fumo, anticoncepcional, gestação e fígado mudam esse tempo). Doses anteriores continuam somando. Limite diário para adultos: 400 mg; gestantes, 200 mg (EFSA/FDA).`,
        empty: "Nenhuma cafeína registrada hoje.",
      },
      {
        id: "lactose",
        label: "Lactose",
        color: "#0ea5e9",
        title: "Lactose no intestino",
        points: lac,
        fmt: (v) => `${nf(v, 1)} g`,
        refs: [{ v: 12, label: "12 g: bem tolerada por quase todos", tone: "warn" }],
        marks: lactose
          .filter((l) => today(Date.parse(l.at)))
          .map((l) => ({ t: Date.parse(l.at), label: `${l.label} (${nf(l.g, 1)} g)` })),
        low: 0.5,
        lowText: "digerida por completo às",
        floor: 14,
        note: "Quanto de lactose está passando pelo intestino. Quem tem intolerância costuma tolerar até ~12 g (um copo de leite) de uma vez; os sintomas aparecem de 30 min a 2 h depois. Iogurte e kefir pesam menos.",
        empty: "Nenhum laticínio registrado hoje.",
      },
    ];
  }, [entries, caffeine, lactose, alcohol, acts, profile, start]);

  const tab = tabs.find((t) => t.id === tabId) ?? tabs[0];
  const stats = useMemo(() => {
    const maxPt = tab.points.reduce((m, p) => (p.v > m.v ? p : m), tab.points[0] ?? { t: 0, v: 0 });
    const nowV = (() => {
      const p = tab.points.filter((q) => q.t <= now);
      return p.length ? p[p.length - 1].v : 0;
    })();
    const calm = tab.points.find((p) => p.t >= now && p.v < tab.low);
    return { peak: maxPt, nowV, calm };
  }, [tab, now]);
  const hasData = tab.points.some((p) => p.v > tab.low * 0.5) || stats.peak.v > 0;

  return (
    <div
      className="mt-3 border border-border p-3"
      style={{ background: "color-mix(in srgb, var(--foreground) 5%, var(--background))" }}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold">Curvas do dia</h3>
        <span className="text-[11px] text-muted-foreground">toque no gráfico para ler</span>
      </div>
      <div className="-mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={t.id === tab.id}
            onClick={() => setTabId(t.id)}
            className={`h-9 shrink-0 border px-3 text-xs font-bold transition ${t.id === tab.id ? "text-white" : "border-border text-muted-foreground hover:bg-muted"}`}
            style={
              t.id === tab.id ? { background: ink(t.color), borderColor: ink(t.color) } : undefined
            }
          >
            {t.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs font-semibold text-foreground">{tab.title}</p>
      {hasData ? (
        <>
          <DayChart tab={tab} now={now} start={start} />
          <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-muted/50 p-2">
              <dt className="text-[10px] text-muted-foreground">Agora</dt>
              <dd className="font-display text-sm font-extrabold tabular-nums">
                {tab.fmt(stats.nowV)}
              </dd>
            </div>
            <div className="rounded-xl bg-muted/50 p-2">
              <dt className="text-[10px] text-muted-foreground">Pico do dia</dt>
              <dd className="font-display text-sm font-extrabold tabular-nums">
                {tab.fmt(stats.peak.v)}
              </dd>
              <dd className="text-[10px] text-muted-foreground">às {hhmm(stats.peak.t)}</dd>
            </div>
            <div className="rounded-xl bg-muted/50 p-2">
              <dt className="text-[10px] text-muted-foreground">
                {stats.nowV < tab.low ? "Situação" : "Previsão"}
              </dt>
              <dd className="text-xs font-bold">
                {stats.nowV < tab.low
                  ? "Já está baixo"
                  : stats.calm
                    ? `${tab.lowText} ${hhmm(stats.calm.t)}`
                    : "Continua alto até o fim do dia"}
              </dd>
            </div>
          </dl>
        </>
      ) : (
        <p className="mt-2 bg-muted/40 p-3 text-xs text-muted-foreground">{tab.empty}</p>
      )}
      {hasData && tab.extra}
      <details className="group mt-2 text-[11px] leading-snug text-muted-foreground">
        <summary className="cursor-pointer list-none font-semibold text-foreground/70 hover:text-foreground">
          <span className="mr-1 inline-block transition-transform group-open:rotate-90">›</span>
          Como ler este gráfico
        </summary>
        <p className="mt-1.5">{tab.note}</p>
      </details>
    </div>
  );
}
