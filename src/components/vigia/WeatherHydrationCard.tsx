import { useIntakeBump } from "./useIntakeBump";
import { ink } from "@/lib/ink";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
import { Thermometer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { acreDateKey } from "@/lib/acre-time";
import { dayTempStats, feel, tempLiquidLink, useHourlyTemps } from "@/lib/weather";

const nf = (n: number) => Math.round(n).toLocaleString("pt-BR");

/** Líquidos por dia (água + bebidas) dos últimos 30 dias, para cruzar com a temperatura. */
function useLiquidByDay(patientId: string, ownerId: string) {
  const [map, setMap] = useState<Map<string, number>>(new Map());
  const bump = useIntakeBump();
  useEffect(() => {
    let live = true;
    const db = supabase as any;
    const since = new Date(Date.now() - 31 * 86_400_000).toISOString();
    const q = (t: string, cols: string, col: string) =>
      db
        .from(t)
        .select(cols)
        .eq("patient_id", patientId)
        .eq("owner_id", ownerId)
        .gte(col, since)
        .limit(3000)
        .then(
          (r: any) => r.data ?? [],
          () => [],
        );
    void Promise.all([
      q("care_hydration", "amount_ml,recorded_at", "recorded_at"),
      q("care_client_beverages", "amount_ml,consumed_at", "consumed_at"),
    ]).then(([w, b]) => {
      if (!live) return;
      const m = new Map<string, number>();
      const add = (at: string, ml: number) => {
        const k = acreDateKey(at);
        m.set(k, (m.get(k) ?? 0) + (Number(ml) || 0));
      };
      for (const x of w) add(x.recorded_at, x.amount_ml);
      for (const x of b) add(x.consumed_at, x.amount_ml);
      setMap(m);
    });
    return () => {
      live = false;
    };
  }, [patientId, ownerId, bump]);
  return map;
}

/**
 * Clima x hidratação: a temperatura de hoje e, com o histórico real, se nos dias mais quentes
 * você bebeu mais. "compact" mostra só uma linha (Meu dia, Visão geral).
 */
export function WeatherHydrationCard({
  patientId,
  ownerId,
  compact = false,
}: {
  patientId: string;
  ownerId: string;
  compact?: boolean;
}) {
  const wx = useHourlyTemps(31, { patientId, ownerId });
  const liquid = useLiquidByDay(patientId, ownerId);
  const today = acreDateKey();
  const t = useMemo(() => dayTempStats(wx.temps, today), [wx.temps, today]);
  const link = useMemo(() => {
    const past = new Map([...liquid].filter(([k]) => k < today));
    return tempLiquidLink(wx.temps, past);
  }, [wx.temps, liquid, today]);
  if (!t) return null;
  const f = feel(t.max);
  const hot = t.max >= 30;
  const extra =
    link && link.r >= 0.3 && link.hotMl > link.coolMl ? Math.round(link.hotMl - link.coolMl) : 0;
  const tip = hot
    ? extra
      ? `Calor hoje: nos seus dias quentes você bebe ~${nf(extra)} ml a mais. Mire nisso.`
      : "Calor hoje: o suor aumenta a perda de água. Beba aos poucos, sem esperar a sede."
    : t.max <= 22
      ? "Dia fresco: a sede aparece menos, mas a meta de água continua valendo."
      : "Temperatura amena: siga a meta normal.";
  if (compact)
    return (
      <p className="flex items-center gap-1.5 text-[11px] leading-snug text-muted-foreground">
        <Thermometer size={13} style={{ color: ink(f.color) }} aria-hidden="true" />
        <span>
          <b className="text-foreground">
            {nf(t.min)}–{nf(t.max)} °C hoje
          </b>{" "}
          · {tip}
        </span>
      </p>
    );
  const strength =
    !link || Math.abs(link.r) < 0.3
      ? "sem relação clara"
      : `${Math.abs(link.r) >= 0.6 ? "relação forte" : "relação moderada"} ${link.r > 0 ? "(mais calor, mais líquido)" : "(mais calor, menos líquido)"}`;
  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <p className="flex items-center gap-1.5 text-sm font-bold">
        <Thermometer size={15} style={{ color: ink(f.color) }} aria-hidden="true" />
        Clima e hidratação
      </p>
      <div className="mt-2 grid grid-cols-3 gap-1.5 text-center">
        {[
          ["Agora", wx.now !== null ? `${nf(wx.now)} °C` : "–"],
          ["Máx. hoje", `${nf(t.max)} °C`],
          ["Média hoje", `${nf(t.avg)} °C`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-muted/50 px-2 py-1.5">
            <p className="text-sm font-extrabold tabular-nums">{v}</p>
            <p className="text-[10px] text-muted-foreground">{k}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[12px] leading-snug">{tip}</p>
      <p className="mt-2 text-[12px] leading-snug text-muted-foreground">
        {link ? (
          <>
            <b className="text-foreground">Seu histórico ({link.n} dias):</b> nos dias mais quentes
            (~{nf(link.hotC)} °C) você bebeu {nf(link.hotMl)} ml; nos mais frescos (~
            {nf(link.coolC)} °C), {nf(link.coolMl)} ml. {strength[0].toUpperCase()}
            {strength.slice(1)}. É uma tendência dos seus dados, não prova de causa.
          </>
        ) : (
          "Com 5 dias de registro de líquidos e clima, mostramos aqui se você bebe mais nos dias quentes."
        )}
      </p>
    </div>
  );
}
