import { Pane } from "./WindowDeck";
import { useEffect, useMemo, useState } from "react";
import { BedDouble, Coffee, Droplets, Milk, Sparkles, Waves } from "lucide-react";
import { acreAddDays, acreDateKey, acreTimeLabel } from "@/lib/acre-time";
import { feel, hourKey, useHourlyTemps } from "@/lib/weather";
import {
  aggregate,
  bucketDays,
  makeBuckets,
  makeDayBuckets,
  makeMonthBuckets,
  monthLabel,
  lastMonths,
  rangeDays,
  rangeLabel,
  type RangeId,
} from "@/lib/health-ranges";
import { FocusDayBar } from "./FocusDayBar";
import { DayCompare, sumDay } from "./DayCompare";
import { DRINK_TYPES, drinkType } from "@/lib/drink-type";
import { HealthChart, type BucketDetail, type ChartSeries } from "./HealthChart";
import { FlowChart } from "./FlowChart";
import { UrinationAnalysis } from "./UrinationAnalysis";
import { UrinationTimeline } from "./UrinationTimeline";
import { BodyNowPanel } from "./BodyNowPanel";
import { Collapsible, LimitsCard, RangeTabs } from "./HealthBits";
import { useHealthLimits } from "./useHealthLimits";
import { useHealthSeries } from "./useHealthSeries";

const nf = (v: number, d = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: d });
const go = (hash: string) => {
  window.location.hash = hash;
};

/** Média de b nos dias em que a se separa da mediana, para mostrar relações entre as métricas. */
function compareDays(
  a: Map<string, number>,
  b: Map<string, number>,
): { hi: number; lo: number; n: number } | null {
  const keys = [...a.keys()].filter((k) => b.has(k));
  if (keys.length < 6) return null;
  const sorted = keys.map((k) => a.get(k)!).sort((x, y) => x - y);
  const med = sorted[Math.floor(sorted.length / 2)];
  const hi = keys.filter((k) => a.get(k)! > med);
  const lo = keys.filter((k) => a.get(k)! <= med);
  if (hi.length < 3 || lo.length < 3) return null;
  const avg = (ks: string[]) => ks.reduce((s, k) => s + b.get(k)!, 0) / ks.length;
  return { hi: avg(hi), lo: avg(lo), n: keys.length };
}
const byDay = <T extends { at: string }>(
  items: T[],
  v: (x: T) => number,
  mode: "sum" | "avg" = "sum",
) => {
  const sum = new Map<string, number>();
  const cnt = new Map<string, number>();
  for (const it of items) {
    const k = acreDateKey(it.at);
    sum.set(k, (sum.get(k) ?? 0) + v(it));
    cnt.set(k, (cnt.get(k) ?? 0) + 1);
  }
  if (mode === "avg") for (const [k, s] of sum) sum.set(k, s / cnt.get(k)!);
  return sum;
};

export type UrineSummary = {
  label: string;
  days: number;
  count: number;
  intervalMin: number | null;
  liquidMl: number;
  urineMl: number;
};

export function ClientHealthHub({
  patientId,
  ownerId,
  only,
  onUrineSummary,
}: {
  patientId: string;
  ownerId: string;
  /** Micção: devolve os números do período ou dia escolhido, para a faixa do topo da página. */
  onUrineSummary?: (s: UrineSummary) => void;
  /** Mostra só o gráfico e os limites de uma área (usado dentro das telas de micção, cafeína e lactose). */
  only?: "miccao" | "cafeina" | "lactose";
}) {
  const [range, setRange] = useState<RangeId>("hoje");
  const { limits } = useHealthLimits(patientId);
  const d = useHealthSeries(patientId, ownerId, range);
  const wx = useHourlyTemps(Math.min(92, rangeDays(range) + 1), { patientId, ownerId });
  // Dia escolhido: o gráfico passa a mostrar as 24 horas dele em vez do período.
  const [focusDay, setFocusDay] = useState<string | null>(null);
  // Visão geral: um gráfico por vez, em abas (sem colunas desiguais e vazios ao abrir registros).
  const [chartTab, setChartTab] = useState<"liq" | "caf" | "lac">("liq");
  // Mês escolhido: números, gráficos e resumo só daquele mês, um ponto por dia.
  const [focusMonth, setFocusMonth] = useState<string | null>(null);
  const hourly = range === "hoje" || focusDay !== null;
  const buckets = useMemo(
    () =>
      focusDay
        ? makeDayBuckets(focusDay)
        : focusMonth
          ? makeMonthBuckets(focusMonth)
          : makeBuckets(range),
    [range, focusDay, focusMonth],
  );
  // Faixa do topo da página: números do período, do dia ou do mês escolhido (e não só de hoje).
  const selStart = buckets[0].startMs;
  const selEnd = buckets[buckets.length - 1].endMs;
  useEffect(() => {
    if (!onUrineSummary || !d.loaded) return;
    const inSel = (at: string) => {
      const t = Date.parse(at);
      return t >= selStart && t < selEnd;
    };
    const u = d.urine.filter((x) => inSel(x.at));
    const ts = u.map((x) => Date.parse(x.at)).sort((a, b) => a - b);
    const days = Math.max(1, Math.round((selEnd - selStart) / 86_400_000));
    const todayK = acreDateKey();
    const label = focusDay
      ? focusDay === todayK
        ? "hoje"
        : focusDay === acreAddDays(todayK, -1)
          ? "ontem"
          : `${focusDay.slice(8, 10)}/${focusDay.slice(5, 7)}`
      : focusMonth
        ? monthLabel(focusMonth)
        : range === "hoje"
          ? "hoje"
          : rangeLabel(range);
    onUrineSummary({
      label,
      days,
      count: u.length,
      intervalMin:
        ts.length > 1 ? Math.round((ts[ts.length - 1] - ts[0]) / (ts.length - 1) / 60_000) : null,
      liquidMl: d.liquids.filter((x) => inSel(x.at)).reduce((a, x) => a + x.v, 0),
      urineMl: u.reduce((a, x) => a + (x.ml ?? 0), 0),
    });
  }, [onUrineSummary, d.loaded, d.urine, d.liquids, selStart, selEnd, focusDay, focusMonth, range]);
  const chooseMonth = (ym: string | null) => {
    setFocusDay(null);
    setCmpDay(null);
    setFocusMonth(ym);
    if (ym) setRange("1a");
  };
  const todayKey = acreDateKey();
  const windowStart = acreAddDays(todayKey, -(rangeDays(range) - 1));
  const [cmpDay, setCmpDay] = useState<string | null>(null);
  const prevKey = (k: string) =>
    new Date(Date.parse(k + "T12:00:00Z") - 86_400_000).toISOString().slice(0, 10);
  const chooseDay = (key: string, cmp?: string) => {
    if (!key || key > todayKey) return;
    const other = cmp ?? cmpDay ?? prevKey(key);
    // Carrega o período que cobre o dia escolhido e o dia de comparação.
    const oldest = other < key ? other : key;
    const diff = Math.round((Date.parse(todayKey) - Date.parse(oldest)) / 86_400_000) + 1;
    if (!focusMonth && (range === "hoje" || diff > rangeDays(range)))
      setRange(
        diff <= 7 ? "7d" : diff <= 14 ? "14d" : diff <= 30 ? "30d" : diff <= 182 ? "6m" : "1a",
      );
    setFocusDay(key);
  };
  const canDrill =
    !hourly && (focusMonth !== null || range === "7d" || range === "14d" || range === "30d");
  const inB = (b: { startMs: number; endMs: number }, at: string) => {
    const t = Date.parse(at);
    return t >= b.startMs && t < b.endMs;
  };
  const ORIGIN: Record<string, string> = {
    bebida: "Bebida",
    refeicao: "Refeição",
    porcao: "Porção da biblioteca",
    manual: "Registro manual",
  };
  const detailCaf = (i: number): BucketDetail => {
    const b = buckets[i];
    const caf = d.caffeine.filter((x) => inB(b, x.at));
    const rows = [
      ...caf.map((x) => ({
        at: Date.parse(x.at),
        label: x.label,
        value: `${nf(x.mg)} mg`,
        note: [ORIGIN[x.origin], x.ml ? `${x.ml} ml` : null].filter(Boolean).join(" · "),
      })),
      ...d.sleep
        .filter((x) => inB(b, x.at))
        .map((x) => ({
          at: Date.parse(x.at),
          label: "Acordou (sono registrado)",
          value: `${nf(Math.round(x.hours * 10) / 10)} h`,
        })),
    ].sort((a, c) => a.at - c.at);
    const total = caf.reduce((a, x) => a + x.mg, 0);
    return {
      rows,
      summary: caf.length
        ? `Total de cafeína: ${nf(total)} mg em ${caf.length} ${caf.length === 1 ? "registro" : "registros"}.`
        : undefined,
    };
  };
  const detailLac = (i: number): BucketDetail => {
    const b = buckets[i];
    const lac = d.lactose.filter((x) => inB(b, x.at));
    const rows = [
      ...lac.map((x) => ({
        at: Date.parse(x.at),
        label: x.label,
        value: `${nf(x.g)} g`,
        note: [ORIGIN[x.origin], x.free ? "sem lactose" : null].filter(Boolean).join(" · "),
      })),
      ...d.symptoms
        .filter((x) => inB(b, x.at))
        .map((x) => ({
          at: Date.parse(x.at),
          label: "Sintoma registrado",
          value: `nível ${x.severity}`,
        })),
    ].sort((a, c) => a.at - c.at);
    return { rows };
  };
  const detailLiq = (i: number): BucketDetail => {
    const b = buckets[i];
    const rows = [
      ...d.liquids
        .filter((x) => inB(b, x.at))
        .map((x) => ({
          at: Date.parse(x.at),
          label: x.source === "water" ? "Água" : x.name || drinkType(x).label,
          value: `${nf(x.v)} ml`,
          note: x.source === "water" ? undefined : drinkType(x).label,
        })),
      ...d.urine
        .filter((x) => inB(b, x.at))
        .map((x) => ({
          at: Date.parse(x.at),
          label: "Ida ao banheiro",
          value: x.ml ? `${nf(x.ml)} ml` : String(x.volume || "–"),
        })),
    ].sort((a, c) => a.at - c.at);
    return { rows };
  };
  const drill = canDrill ? (i: number) => setFocusDay(acreDateKey(buckets[i].startMs)) : undefined;
  const days = focusMonth ? buckets.length : rangeDays(range);

  const m = useMemo(() => {
    const liquids = aggregate(buckets, d.liquids, (x) => x.v);
    // Cada tipo de líquido em sua cor (empilhado na barra de líquidos).
    const liqParts = DRINK_TYPES.map((t) => ({
      key: t.key,
      label: t.label,
      color: t.color,
      values: aggregate(
        buckets,
        d.liquids.filter((x) => drinkType(x).key === t.key),
        (x) => x.v,
      ),
    })).filter((p) => p.values.some((v) => v > 0));
    const urine = aggregate(buckets, d.urine);
    const urineMl = aggregate(buckets, d.urine, (x) => x.ml ?? 0);
    const caf = aggregate(buckets, d.caffeine, (x) => x.mg);
    const lac = aggregate(buckets, d.lactose, (x) => x.g);
    const sym = buckets.map((_, i) => {
      const bs = buckets[i];
      return d.symptoms.reduce((mx, s) => {
        const t = Date.parse(s.at);
        return t >= bs.startMs && t < bs.endMs ? Math.max(mx, s.severity) : mx;
      }, 0);
    });
    const sleepSum = aggregate(buckets, d.sleep, (x) => x.hours);
    const sleepN = aggregate(buckets, d.sleep);
    const sleep = sleepSum.map((v, i) => (sleepN[i] ? Math.round((v / sleepN[i]) * 10) / 10 : 0));
    return { liquids, liqParts, urine, urineMl, caf, lac, sym, sleep };
  }, [buckets, d]);

  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  const activeDays = (keys: string[]) => Math.max(1, new Set(keys).size);
  const dayCount = (items: { at: string }[]) => activeDays(items.map((i) => acreDateKey(i.at)));
  const tLiq = sum(m.liquids);
  const tUri = sum(m.urine);
  const tUriMl = sum(m.urineMl);
  const uriNoMl = d.urine.filter((u) => !u.ml).length;
  const lastUri = d.urine.length
    ? d.urine.reduce((a, b) => (Date.parse(b.at) > Date.parse(a.at) ? b : a))
    : null;
  const uriTemps = d.urine
    .map((u) => u.temp_c ?? wx.temps[hourKey(u.at)])
    .filter((t): t is number => t !== undefined && t !== null);
  const uriTempAvg = uriTemps.length ? uriTemps.reduce((a, b) => a + b, 0) / uriTemps.length : null;
  const uriTempMin = uriTemps.length ? Math.min(...uriTemps) : null;
  const lastUriWhen = lastUri
    ? (acreDateKey(lastUri.at) === acreDateKey(Date.now())
        ? "Hoje"
        : acreDateKey(lastUri.at).split("-").reverse().slice(0, 2).join("/")) +
      " às " +
      acreTimeLabel(lastUri.at)
    : "";
  const tCaf = sum(m.caf);
  const tLac = Math.round(sum(m.lac) * 10) / 10;
  const sleeps = d.sleep.length ? d.sleep.reduce((s, x) => s + x.hours, 0) / d.sleep.length : 0;
  const limitFor = (b: (typeof buckets)[number], per: number) =>
    hourly ? undefined : per * bucketDays(b);

  const insights = useMemo(() => {
    const out: { k: "miccao" | "cafeina"; t: string }[] = [];
    if (range === "hoje") return out;
    const caf = byDay(d.caffeine, (x) => x.mg);
    const uri = byDay(d.urine, () => 1);
    const liq = byDay(d.liquids, (x) => x.v);
    const sl = byDay(d.sleep, (x) => x.hours, "avg");
    const c1 = compareDays(liq, uri);
    if (c1)
      out.push({
        k: "miccao",
        t: `Nos dias em que você bebeu mais líquidos, foi ao banheiro ${nf(c1.hi, 1)} vezes, contra ${nf(c1.lo, 1)} nos dias de menos líquidos.`,
      });
    const c2 = compareDays(caf, uri);
    if (c2)
      out.push({
        k: "cafeina",
        t: `Com mais cafeína, foram ${nf(c2.hi, 1)} idas ao banheiro por dia; com menos, ${nf(c2.lo, 1)}. A cafeína aumenta um pouco a vontade de urinar.`,
      });
    // Temperatura média do dia (Acre) x idas ao banheiro.
    const tDay = new Map<string, number[]>();
    for (const [k, v] of Object.entries(wx.temps)) {
      const day = k.slice(0, 10);
      tDay.set(day, [...(tDay.get(day) ?? []), v]);
    }
    const tAvg = new Map([...tDay].map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / v.length]));
    const c4 = compareDays(tAvg, uri);
    if (c4)
      out.push({
        k: "miccao",
        t: `Nos dias mais frios você foi ao banheiro ${nf(c4.lo, 1)} vezes; nos dias mais quentes, ${nf(c4.hi, 1)}. O frio costuma aumentar a vontade de urinar.`,
      });
    const c5 = compareDays(tAvg, liq);
    if (c5)
      out.push({
        k: "miccao",
        t: `Nos dias mais quentes você bebeu ${nf(c5.hi)} ml; nos mais frios, ${nf(c5.lo)} ml.`,
      });
    const c6 = compareDays(tAvg, caf);
    if (c6)
      out.push({
        k: "cafeina",
        t: `Nos dias mais frios você tomou ${nf(c6.lo)} mg de cafeína; nos mais quentes, ${nf(c6.hi)} mg.`,
      });
    // O sono da noite seguinte: desloca a data do sono um dia para trás.
    const prev = new Map<string, number>();
    for (const [k, v] of sl)
      prev.set(acreDateKey(Date.parse(`${k}T12:00:00-05:00`) - 86_400_000), v);
    const c3 = compareDays(caf, prev);
    if (c3)
      out.push({
        k: "cafeina",
        t: `Nas noites depois de dias com mais cafeína você dormiu ${nf(c3.hi, 1)} h; depois de dias com menos, ${nf(c3.lo, 1)} h.`,
      });
    return out;
  }, [d, range, wx.temps]);

  const liqUri: ChartSeries[] = [
    {
      id: "liq",
      label: "Líquidos",
      color: "#0ea5e9",
      unit: "ml",
      values: m.liquids,
      parts: m.liqParts,
      type: "bar",
      axis: "a",
      agg: "sum",
    },
    {
      id: "uri",
      label: "Idas ao banheiro",
      color: "#f59e0b",
      unit: "vezes",
      values: m.urine,
      type: "line",
      axis: "b",
      agg: "sum",
    },
    {
      // Temperatura média de cada hora/dia em Feijó: relação entre clima e o quanto você bebe.
      id: "temp",
      label: "Temperatura",
      short: "°C",
      color: "#f97316",
      unit: "°C",
      values: buckets.map((b) => {
        const v: number[] = [];
        for (let t = b.startMs; t < b.endMs; t += 3_600_000) {
          const x = wx.temps[hourKey(t)];
          if (x !== undefined) v.push(x);
        }
        return v.length ? Math.round((v.reduce((p, c) => p + c, 0) / v.length) * 10) / 10 : 0;
      }),
      type: "line",
      axis: "b",
      agg: "avg",
      digits: 0,
    },
  ];
  const uriChart: ChartSeries[] = [
    {
      id: "uml",
      label: "Volume urinado",
      color: "#f59e0b",
      unit: "ml",
      values: m.urineMl,
      type: "bar",
      axis: "a",
      agg: "sum",
    },
    {
      id: "uri",
      label: "Idas ao banheiro",
      color: "#0ea5e9",
      unit: "vezes",
      values: m.urine,
      type: "line",
      axis: "b",
      agg: "sum",
    },
  ];
  const cafSleep: ChartSeries[] = [
    {
      id: "caf",
      label: "Cafeína",
      color: "#d97706",
      unit: "mg",
      values: m.caf,
      type: "bar",
      axis: "a",
      agg: "sum",
      limit: hourly
        ? { value: limits.caffeineDayMg, label: `${limits.caffeineDayMg} mg/dia` }
        : undefined,
    },
    {
      id: "sono",
      label: "Sono",
      color: "#8b5cf6",
      unit: "h",
      values: m.sleep,
      type: "line",
      axis: "b",
      agg: "avg",
      digits: 1,
    },
  ];
  const lacSym: ChartSeries[] = [
    {
      id: "lac",
      label: "Lactose",
      color: "#10b981",
      unit: "g",
      values: m.lac,
      type: "bar",
      axis: "a",
      agg: "sum",
      limit:
        limits.lactoseIntolerant && !hourly && limits.lactoseDayG
          ? {
              value: limits.lactoseDayG * bucketDays(buckets[0]),
              label: `${limits.lactoseDayG} g/dia`,
            }
          : undefined,
    },
    {
      id: "sint",
      label: "Sintomas (0 a 3)",
      short: "sint.",
      color: "#ef4444",
      unit: "",
      values: m.sym,
      type: "line",
      axis: "b",
      agg: "avg",
      digits: 1,
    },
  ];
  void limitFor;

  const dayNote = focusDay ? `no dia ${focusDay.slice(8, 10)}/${focusDay.slice(5, 7)}` : null;
  const tiles = [
    {
      icon: Droplets,
      tone: "from-sky-500/20",
      ring: "ring-sky-500/25",
      c: "#0ea5e9",
      label: "Líquidos",
      v: nf(tLiq),
      u: "ml",
      sub: dayNote ?? `${nf(tLiq / dayCount(d.liquids))} ml/dia`,
      to: "hidratacao",
    },
    {
      icon: Waves,
      tone: "from-amber-500/20",
      ring: "ring-amber-500/25",
      c: "#f59e0b",
      label: "Micção",
      v: nf(tUri),
      u: "vezes",
      sub: dayNote ?? `${nf(tUri / dayCount(d.urine), 1)} por dia`,
      to: "miccao",
    },
    {
      icon: Coffee,
      tone: "from-orange-500/20",
      ring: "ring-orange-500/25",
      c: "#d97706",
      label: "Cafeína",
      v: nf(tCaf),
      u: "mg",
      sub: dayNote
        ? `${dayNote} · limite ${limits.caffeineDayMg}`
        : `${nf(tCaf / dayCount(d.caffeine))} mg/dia · limite ${limits.caffeineDayMg}`,
      to: "cafeina",
    },
    {
      icon: Milk,
      tone: "from-emerald-500/20",
      ring: "ring-emerald-500/25",
      c: "#10b981",
      label: "Lactose",
      v: nf(tLac, 1),
      u: "g",
      sub: limits.lactoseIntolerant
        ? `${nf(tLac / dayCount(d.lactose), 1)} g/dia · limite ${limits.lactoseDayG}`
        : "acompanhamento opcional",
      to: "lactose",
    },
    {
      icon: BedDouble,
      tone: "from-violet-500/20",
      ring: "ring-violet-500/25",
      c: "#8b5cf6",
      label: "Sono",
      v: sleeps ? nf(sleeps, 1) : "—",
      u: sleeps ? "h/noite" : "",
      sub: `${d.sleep.length} noites`,
      to: "sono",
    },
  ];

  const shown = insights.filter((x) => !only || x.k === only);

  return (
    <section className="grid min-w-0 gap-3" aria-labelledby="hub-title">
      <h2 id="hub-title" className="sr-only">
        Saúde integrada
      </h2>
      <Pane tab={only === "miccao" ? "Hoje|Gráficos" : only ? "Gráficos" : "Resumo|Gráficos"}>
        <RangeTabs
          value={range}
          day={focusDay}
          maxDay={todayKey}
          onDay={(k) => {
            setCmpDay(null);
            chooseDay(k, prevKey(k));
          }}
          onChange={(r) => {
            setFocusDay(null);
            setCmpDay(null);
            setFocusMonth(null);
            setRange(r);
          }}
        />
        <MonthPicker value={focusMonth} onChange={chooseMonth} />
        {focusDay ? (
          <FocusDayBar
            day={focusDay}
            max={todayKey}
            detail={`Todos os números e gráficos abaixo são deste dia, hora a hora${!d.loaded ? " · carregando…" : ""}`}
            onChange={(k) => {
              setCmpDay(null);
              chooseDay(k, prevKey(k));
            }}
            onClose={() => {
              setFocusDay(null);
              setCmpDay(null);
            }}
          />
        ) : null}
        {focusDay ? (
          <DayCompare
            a={focusDay}
            b={cmpDay ?? prevKey(focusDay)}
            max={todayKey}
            onPickB={(k) => {
              setCmpDay(k);
              chooseDay(focusDay, k);
            }}
            rows={[
              {
                label: "Líquidos",
                unit: "ml",
                color: "#0ea5e9",
                get: (k) => sumDay(d.liquids, k, (x) => x.v),
                more: "good",
              },
              {
                label: "Idas ao banheiro",
                unit: "",
                color: "#f59e0b",
                get: (k) => sumDay(d.urine, k, () => 1),
              },
              {
                label: "Volume urinado",
                unit: "ml",
                color: "#f59e0b",
                get: (k) => sumDay(d.urine, k, (x) => x.ml ?? 0),
              },
              {
                label: "Cafeína",
                unit: "mg",
                color: "#d97706",
                get: (k) => sumDay(d.caffeine, k, (x) => x.mg),
                more: "bad",
              },
              {
                label: "Lactose",
                unit: "g",
                color: "#10b981",
                get: (k) => sumDay(d.lactose, k, (x) => x.g),
                digits: 1,
              },
            ]}
          />
        ) : (
          <div className="-mt-1 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[11px] text-muted-foreground">
              {focusMonth ? monthLabel(focusMonth) : rangeLabel(range)} ·{" "}
              {focusMonth
                ? "por dia"
                : hourly
                  ? "por hora"
                  : range === "6m"
                    ? "por semana"
                    : range === "1a"
                      ? "por mês"
                      : "por dia"}
              {!d.loaded && " · carregando…"}
            </span>
            {range !== "hoje" && (
              <label className="ml-auto flex items-center gap-1.5 border border-border px-2 py-1 font-semibold">
                Ver um dia
                <input
                  autoComplete="off"
                  type="date"
                  value=""
                  max={todayKey}
                  onChange={(e) => e.target.value && chooseDay(e.target.value)}
                  className="bg-transparent text-xs"
                />
              </label>
            )}
            {canDrill && (
              <span className="text-[11px] text-muted-foreground">
                ou toque numa data do gráfico
              </span>
            )}
          </div>
        )}
      </Pane>

      <Pane tab={only ? "Hoje" : "Resumo"}>
        {!only && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {tiles.map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => go(t.to)}
                className={`rounded-3xl bg-gradient-to-br ${t.tone} to-card p-3 text-left ring-1 max-sm:last:odd:col-span-2 ${t.ring} transition active:scale-[.97]`}
              >
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                  <t.icon size={13} style={{ color: t.c }} /> {t.label}
                </p>
                <p className="mt-1 text-2xl font-black leading-none tabular-nums">
                  {t.v}
                  <span className="ml-1 text-[11px] font-semibold text-muted-foreground">
                    {t.u}
                  </span>
                </p>
                <p className="mt-1.5 text-[10px] leading-tight text-muted-foreground">{t.sub}</p>
              </button>
            ))}
          </div>
        )}

        {(only === "cafeina" || only === "lactose" || !only) && (
          <Collapsible
            title="Seus limites"
            summary="Calculados do seu perfil · toque para ver"
            icon={<Sparkles size={16} />}
            defaultOpen={Boolean(only)}
          >
            <LimitsCard
              limits={limits}
              focus={only === "cafeina" ? "caffeine" : only === "lactose" ? "lactose" : undefined}
            />
          </Collapsible>
        )}
      </Pane>

      <Pane tab={"Hoje"}>
        {only === "miccao" && (
          <Collapsible
            title="Resumo do período"
            summary={`${nf(tUri)} idas · ${nf(tUriMl)} ml`}
            icon={<Waves size={16} />}
            defaultOpen
          >
            <div className="grid grid-cols-3 gap-2" aria-label="Resumo da micção no período">
              <div className="border border-border p-2.5">
                <p className="text-[11px] font-semibold text-muted-foreground">Idas</p>
                <p className="mt-0.5 text-xl font-extrabold tabular-nums leading-none">
                  {nf(tUri)}
                </p>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {nf(tUri / dayCount(d.urine), 1)} por dia
                </p>
              </div>
              <div className="border border-border p-2.5">
                <p className="text-[11px] font-semibold text-muted-foreground">Total urinado</p>
                <p className="mt-0.5 text-xl font-extrabold tabular-nums leading-none">
                  {nf(tUriMl)}
                  <span className="ml-0.5 text-[11px] font-semibold text-muted-foreground">ml</span>
                </p>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {uriNoMl ? `${uriNoMl} sem volume informado` : "todos com volume"}
                </p>
              </div>
              <div className="border border-border p-2.5">
                <p className="text-[11px] font-semibold text-muted-foreground">Mais recente</p>
                <p className="mt-0.5 text-xl font-extrabold tabular-nums leading-none">
                  {lastUri?.ml ? nf(lastUri.ml) : "—"}
                  {lastUri?.ml ? (
                    <span className="ml-0.5 text-[11px] font-semibold text-muted-foreground">
                      ml
                    </span>
                  ) : null}
                </p>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {lastUri ? lastUriWhen : "sem registro"}
                </p>
              </div>
            </div>
            {uriTempAvg !== null && (
              <p className="mt-2 border-t border-border pt-2 text-xs leading-snug text-muted-foreground">
                <b className="text-foreground">Clima nas idas ao banheiro:</b> média de{" "}
                {nf(uriTempAvg, 1)} °C ({feel(uriTempAvg).label})
                {uriTempMin !== null ? `, mínima de ${nf(uriTempMin, 1)} °C` : ""}. Cada registro
                mostra a temperatura da hora.
              </p>
            )}
          </Collapsible>
        )}
      </Pane>
      <Pane tab={"Corpo agora"}>
        {!only && <BodyNowPanel patientId={patientId} ownerId={ownerId} />}
      </Pane>
      <Pane tab={"Hoje"}>
        {only === "miccao" && (
          <section
            className="border border-border bg-card p-3.5 shadow-card"
            aria-label="Cada ida ao banheiro"
          >
            <h3 className="text-sm font-bold">Cada ida ao banheiro</h3>
            <p className="mb-2 text-xs text-muted-foreground">
              Hora exata e volume de cada ida. Toque numa ida para ver os detalhes.
            </p>
            <UrinationTimeline urine={d.urine} range={range} month={focusMonth} />
          </section>
        )}
      </Pane>
      <Pane tab={"Gráficos"}>
        {!only && (
          <div
            role="tablist"
            aria-label="Gráfico"
            className="-mb-2 flex gap-px overflow-x-auto bg-border p-px"
          >
            {(
              [
                ["liq", "Líquidos e banheiro"],
                ["caf", "Cafeína e sono"],
                ["lac", "Lactose e sintomas"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={chartTab === k}
                onClick={() => setChartTab(k)}
                className={`h-9 flex-1 shrink-0 px-3 text-[13px] font-semibold transition-colors ${chartTab === k ? "bg-foreground text-background" : "bg-card text-muted-foreground hover:text-foreground"}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="grid gap-3">
          {only === "miccao" && (
            <FlowChart
              key={`flow-${range}-${focusDay ?? ""}-${focusMonth ?? ""}`}
              buckets={buckets}
              liquids={d.liquids}
              urine={d.urine}
            />
          )}
          {!only && chartTab === "liq" && (
            <HealthChart
              key={`${only ?? "all"}-${range}-${focusDay ?? ""}-${focusMonth ?? ""}`}
              title={
                only === "miccao" ? "Total urinado por período" : "Líquidos e idas ao banheiro"
              }
              hint={
                only === "miccao"
                  ? "Soma do volume (ml) e das idas em cada hora ou dia. Para cada ida separada, veja o gráfico acima."
                  : "O que você bebeu e quantas vezes foi ao banheiro."
              }
              buckets={buckets}
              details={detailLiq}
              onDrill={drill}
              series={only === "miccao" ? uriChart : liqUri}
            />
          )}
          {(only === "cafeina" || (!only && chartTab === "caf")) && (
            <HealthChart
              key={`${only ?? "all"}-${range}-${focusDay ?? ""}-${focusMonth ?? ""}`}
              title="Cafeína e sono"
              hint="Cafeína ingerida (bebidas, chás e refeições) junto com as horas dormidas."
              buckets={buckets}
              details={detailCaf}
              onDrill={drill}
              series={cafSleep}
            />
          )}
          {(only === "lactose" || (!only && chartTab === "lac")) && (
            <HealthChart
              key={`${only ?? "all"}-${range}-${focusDay ?? ""}-${focusMonth ?? ""}`}
              title="Lactose e sintomas"
              hint="Lactose dos laticínios e a intensidade dos sintomas que você registrou."
              buckets={buckets}
              details={detailLac}
              onDrill={drill}
              series={lacSym}
            />
          )}
        </div>

        {only === "miccao" && (
          <UrinationAnalysis
            urine={
              focusMonth && buckets.length
                ? d.urine.filter((u) => {
                    const t = Date.parse(u.at);
                    return t >= buckets[0].startMs && t < buckets[buckets.length - 1].endMs;
                  })
                : d.urine
            }
          />
        )}
      </Pane>

      <Pane tab={only ? "Gráficos" : "Resumo"}>
        {only !== "lactose" && (
          <Collapsible
            title="O que seus dados mostram"
            summary={
              shown.length
                ? `${shown.length} ${shown.length === 1 ? "achado" : "achados"}`
                : "Ainda sem dados suficientes"
            }
            icon={<Sparkles size={16} className="text-amber-500" />}
          >
            {shown.length ? (
              <ul className="grid gap-1 text-[13px]">
                {shown.map((x) => (
                  <li
                    key={x.t}
                    className="border-l-2 border-amber-500/70 bg-muted/40 px-2.5 py-1.5 leading-snug"
                  >
                    {x.t}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                Registre por pelo menos 6 dias e escolha 7 dias ou mais para o app cruzar seus
                dados.
              </p>
            )}
            <p className="mt-2 text-[11px] text-muted-foreground">
              Comparações simples dos seus registros, não diagnóstico.
            </p>
          </Collapsible>
        )}
      </Pane>
    </section>
  );
}

/** Escolha de um mês (últimos 12): o hub inteiro passa a mostrar só aquele mês. */
function MonthPicker({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (ym: string | null) => void;
}) {
  const months = lastMonths(12);
  const short = (ym: string) =>
    `${["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][Number(ym.slice(5, 7)) - 1]}/${ym.slice(2, 4)}`;
  return (
    <div
      className="-mt-1 flex items-center gap-1.5 overflow-x-auto pb-1 text-xs"
      role="group"
      aria-label="Ver por mês"
    >
      <span className="shrink-0 font-semibold text-muted-foreground">Por mês:</span>
      {months.map((ym) => {
        const on = value === ym;
        return (
          <button
            key={ym}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? null : ym)}
            className={`h-7 shrink-0 border px-2.5 font-semibold transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted"}`}
          >
            {short(ym)}
          </button>
        );
      })}
      {value && (
        <button
          type="button"
          onClick={() => onChange(null)}
          className="h-7 shrink-0 px-2 font-semibold text-muted-foreground underline-offset-2 hover:underline"
        >
          limpar
        </button>
      )}
    </div>
  );
}
