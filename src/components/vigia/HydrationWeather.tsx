import { useIntakeBump } from "./useIntakeBump";
import { ink } from "@/lib/ink";
import { useEffect, useMemo, useState } from "react";
import { Thermometer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { acreDateKey } from "@/lib/acre-time";
import { feel, useHourlyTemps } from "@/lib/weather";
import type { Bucket } from "@/lib/health-ranges";
import { HealthChart, type BucketDetail, type ChartSeries } from "./HealthChart";

type Row = { at: string; ml: number; temp: number | null; name: string };
const HOT = 32;
const nf = (v: number, d = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: d });

/** Quanto mais calor, mais água: orientação geral para o dia (não substitui restrição médica de líquidos). */
export function heatAdvice(temp: number | null) {
  if (temp === null) return null;
  if (temp >= 34)
    return "Muito quente: beba em pequenas porções ao longo do dia, mesmo sem sede, e reforce se suar ou se exercitar.";
  if (temp >= HOT)
    return "Calor forte: o suor aumenta a perda de água. Vale um copo a mais a cada 1–2 horas.";
  if (temp >= 29) return "Dia quente: mantenha a água por perto e não espere a sede.";
  if (temp <= 22) return "Tempo fresco: a sede diminui, mas o corpo continua precisando de água.";
  return "Temperatura amena: siga a sua meta normalmente.";
}

/**
 * Hidratação × temperatura: o quanto você bebeu por dia junto com a máxima do dia em Feijó,
 * a temperatura média na hora em que bebeu e a comparação entre dias quentes e amenos.
 */
export function HydrationWeather({
  patientId,
  ownerId,
  goal,
}: {
  patientId: string;
  ownerId: string;
  goal: number;
}) {
  const days = 14;
  const wx = useHourlyTemps(days + 1, { patientId, ownerId });
  const [rows, setRows] = useState<Row[] | null>(null);

  const bump = useIntakeBump();
  useEffect(() => {
    let alive = true;
    const db = supabase as any;
    const since = new Date(
      Date.parse(acreDateKey() + "T00:00:00-05:00") - (days - 1) * 86_400_000,
    ).toISOString();
    const pick = async (table: string, at: string, extra: string, fallbackName: string) => {
      let r = await db
        .from(table)
        .select(`amount_ml,${at},temp_c${extra}`)
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .gte(at, since)
        .limit(2000);
      // Sem a coluna de temperatura (SQL ainda não aplicado): usa o clima da hora pela internet.
      if (r.error)
        r = await db
          .from(table)
          .select(`amount_ml,${at}${extra}`)
          .eq("patient_id", patientId)
          .eq("owner_id", ownerId)
          .gte(at, since)
          .limit(2000);
      return (r.data ?? []).map((x: any) => ({
        at: x[at] as string,
        ml: Number(x.amount_ml) || 0,
        temp: x.temp_c === null || x.temp_c === undefined ? null : Number(x.temp_c),
        name: (x.name as string | undefined)?.trim() || fallbackName,
      }));
    };
    void Promise.all([
      pick("care_hydration", "recorded_at", "", "Água"),
      pick("care_client_beverages", "consumed_at", ",name", "Bebida"),
    ]).then(([a, b]) => alive && setRows([...a, ...b]));
    return () => {
      alive = false;
    };
  }, [patientId, ownerId, bump]);

  const data = useMemo(() => {
    const end = Date.parse(acreDateKey() + "T12:00:00Z");
    const keys = Array.from({ length: days }, (_, i) =>
      new Date(end - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10),
    );
    const buckets: Bucket[] = keys.map((k) => {
      const s = Date.parse(`${k}T00:00:00-05:00`);
      return {
        label: `${k.slice(8)}/${k.slice(5, 7)}`,
        long: new Intl.DateTimeFormat("pt-BR", {
          weekday: "long",
          day: "2-digit",
          month: "2-digit",
          timeZone: "UTC",
        }).format(new Date(k + "T12:00:00Z")),
        startMs: s,
        endMs: s + 86_400_000,
      };
    });
    const list = rows ?? [];
    const tempOf = (r: Row) => r.temp ?? wx.at(r.at);
    const ml = keys.map((k) =>
      list.filter((r) => acreDateKey(new Date(r.at)) === k).reduce((t, r) => t + r.ml, 0),
    );
    const max = keys.map((k) => {
      const v = Object.entries(wx.temps)
        .filter(([h]) => h.startsWith(k))
        .map(([, t]) => t);
      return v.length ? Math.max(...v) : 0;
    });
    // Temperatura média ponderada pelo volume, na hora em que bebeu.
    const withT = list.filter((r) => tempOf(r) !== null && r.ml > 0);
    const volT = withT.reduce((t, r) => t + r.ml, 0);
    const drinkTemp = volT ? withT.reduce((t, r) => t + tempOf(r)! * r.ml, 0) / volT : null;
    const active = keys.map((_, i) => i).filter((i) => ml[i] > 0 && max[i] > 0);
    const hot = active.filter((i) => max[i] >= HOT);
    const mild = active.filter((i) => max[i] < HOT);
    const avg = (ix: number[]) => (ix.length ? ix.reduce((t, i) => t + ml[i], 0) / ix.length : 0);
    return { keys, buckets, ml, max, drinkTemp, hot, mild, hotAvg: avg(hot), mildAvg: avg(mild) };
  }, [rows, wx.temps]);

  const series: ChartSeries[] = [
    {
      id: "ml",
      label: "Líquidos",
      color: "#0ea5e9",
      unit: "ml",
      values: data.ml,
      type: "bar",
      axis: "a",
      agg: "sum",
      limit: goal > 0 ? { value: goal, label: `meta ${nf(goal)} ml` } : undefined,
    },
    {
      id: "tmax",
      label: "Máxima do dia",
      short: "°C máx",
      color: "#f97316",
      unit: "°C",
      values: data.max,
      type: "line",
      axis: "b",
      agg: "avg",
    },
  ];

  // Ao clicar numa barra: cada registro do dia (hora, bebida, volume e temperatura) e o total.
  const details = (i: number): BucketDetail => {
    const b = data.buckets[i];
    const list = (rows ?? [])
      .filter((r) => {
        const t = Date.parse(r.at);
        return t >= b.startMs && t < b.endMs && r.ml > 0;
      })
      .sort((a, c) => Date.parse(a.at) - Date.parse(c.at));
    const total = list.reduce((t, r) => t + r.ml, 0);
    const water = list.filter((r) => r.name === "Água").reduce((t, r) => t + r.ml, 0);
    const temp = (r: Row) => r.temp ?? wx.at(r.at);
    return {
      rows: list.map((r) => ({
        at: Date.parse(r.at),
        label: r.name.charAt(0).toUpperCase() + r.name.slice(1),
        value: `${nf(r.ml)} ml`,
        note: temp(r) !== null ? `${nf(temp(r)!, 0)}°C na hora` : undefined,
      })),
      summary: list.length
        ? `Total: ${nf(total)} ml em ${list.length} ${list.length === 1 ? "registro" : "registros"} (água ${nf(water)} ml · outras bebidas ${nf(total - water)} ml)${goal > 0 ? ` · ${Math.round((total / goal) * 100)}% da meta${total > goal ? `, ${Math.round((total / goal) * 100) - 100}% acima` : ""}` : ""}${data.max[i] ? ` · máxima do dia ${nf(data.max[i], 0)}°C` : ""}.`
        : "Nenhum líquido registrado neste dia.",
    };
  };

  const now = wx.now;
  const verdict =
    data.hot.length && data.mild.length
      ? data.hotAvg >= data.mildAvg * 1.05
        ? `Nos dias quentes (máxima ≥ ${HOT}°C) você bebeu em média ${nf(data.hotAvg)} ml, contra ${nf(data.mildAvg)} ml nos amenos: você compensa o calor.`
        : `Nos dias quentes (máxima ≥ ${HOT}°C) você bebeu em média ${nf(data.hotAvg)} ml, sem aumento frente aos amenos (${nf(data.mildAvg)} ml). No calor o corpo perde mais água: vale beber mais nesses dias.`
      : data.hot.length || data.mild.length
        ? "Ainda faltam dias quentes e amenos com registro para comparar."
        : null;

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-l-2 border-orange-500 bg-muted/30 px-2.5 py-1.5 text-xs">
        <span className="inline-flex items-center gap-1.5">
          <Thermometer size={14} className="text-orange-500" />
          Agora em Feijó:{" "}
          {now !== null ? (
            <strong style={{ color: ink(feel(now).color) }}>
              {nf(now, 0)}°C · {feel(now).label}
            </strong>
          ) : (
            <span className="text-muted-foreground">sem conexão com o clima</span>
          )}
        </span>
        {data.drinkTemp !== null && (
          <span className="text-muted-foreground">
            Temperatura média quando você bebeu:{" "}
            <strong className="text-foreground">{nf(data.drinkTemp, 1)}°C</strong>
          </span>
        )}
        {now !== null && (
          <span className="basis-full text-muted-foreground">{heatAdvice(now)}</span>
        )}
      </div>
      {rows === null ? (
        <div className="h-40 animate-pulse bg-muted/50" />
      ) : (
        <HealthChart
          title="Líquidos e temperatura por dia"
          hint="Barras: o que você bebeu. Faixa abaixo: a temperatura máxima do dia em Feijó. Toque numa barra para ver cada registro."
          buckets={data.buckets}
          series={series}
          details={details}
        />
      )}
      {verdict && <p className="text-xs leading-snug text-muted-foreground">{verdict}</p>}
      <p className="text-[10.5px] text-muted-foreground">
        A temperatura de cada registro vem da internet (Open-Meteo, Feijó/AC) e é guardada junto com
        o líquido. Sem internet, o registro é salvo normalmente e o clima entra quando a conexão
        voltar. Quem tem restrição de líquidos deve seguir a orientação médica.
      </p>
    </div>
  );
}
