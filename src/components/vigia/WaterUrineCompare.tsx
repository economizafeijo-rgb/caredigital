import { ink } from "@/lib/ink";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Droplets, Scale } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { fetchAll } from "@/lib/fetch-all";
import { acreDateKey } from "@/lib/acre-time";
import {
  analyze,
  buckets,
  byDay,
  history,
  hourlyOfDay,
  periodKey,
  periodLabel,
  shiftPeriod,
  sumPrefix,
  type Grain,
  type Totals,
} from "@/lib/water-urine";

const IN = "#0ea5e9";
const OUT = "#f59e0b";
const nf = (v: number, d = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: d });
const TONE = {
  ok: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  warn: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  info: "bg-muted text-muted-foreground",
} as const;
const GRAINS: { id: Grain; label: string }[] = [
  { id: "dia", label: "Dia" },
  { id: "mes", label: "Mês" },
  { id: "ano", label: "Ano" },
];

type Liquid = { at: string; v: number };
type Urine = { at: string; ml: number | null };

function useAllRecords(patientId: string, ownerId: string) {
  const [data, setData] = useState<{ liquids: Liquid[]; urine: Urine[]; loaded: boolean }>({
    liquids: [],
    urine: [],
    loaded: false,
  });
  useEffect(() => {
    let active = true;
    const db = supabase as any;
    const q = (t: string, cols: string, col: string) =>
      fetchAll((a, b) =>
        db
          .from(t)
          .select(cols)
          .eq("patient_id", patientId)
          .eq("owner_id", ownerId)
          .order(col)
          .range(a, b),
      );
    void Promise.all([
      q("care_hydration", "amount_ml,recorded_at", "recorded_at"),
      q("care_client_beverages", "amount_ml,consumed_at", "consumed_at"),
      q("care_urination_logs", "at,ml", "at"),
    ]).then(([w, b, u]: any[]) => {
      if (!active) return;
      setData({
        liquids: [
          ...(w.data ?? []).map((x: any) => ({ at: x.recorded_at, v: Number(x.amount_ml) || 0 })),
          ...(b.data ?? []).map((x: any) => ({ at: x.consumed_at, v: Number(x.amount_ml) || 0 })),
        ],
        urine: (u.data ?? []).map((x: any) => ({ at: x.at, ml: x.ml })),
        loaded: true,
      });
    });
    return () => {
      active = false;
    };
  }, [patientId, ownerId]);
  return data;
}

function Delta({ a, b, bad }: { a: number; b: number; bad?: boolean }) {
  if (!b && !a) return <span className="text-muted-foreground">–</span>;
  const d = a - b;
  const pct = b ? Math.round((d / b) * 100) : null;
  const up = d > 0;
  const tone =
    d === 0
      ? "text-muted-foreground"
      : (up && bad) || (!up && !bad && false)
        ? "text-amber-600 dark:text-amber-400"
        : "text-foreground";
  return (
    <span className={`tabular-nums ${tone}`}>
      {d > 0 ? "+" : ""}
      {nf(d)}
      {pct !== null ? ` (${d > 0 ? "+" : ""}${pct}%)` : ""}
    </span>
  );
}

/** Água que entrou × urina que saiu: por dia, mês e ano, com diferença, leitura e histórico. */
export function WaterUrineCompare({ patientId, ownerId }: { patientId: string; ownerId: string }) {
  const { liquids, urine, loaded } = useAllRecords(patientId, ownerId);
  const [grain, setGrain] = useState<Grain>("dia");
  const [key, setKey] = useState(() => acreDateKey());
  const [pick, setPick] = useState<string | null>(null);
  const days = useMemo(() => byDay(liquids, urine), [liquids, urine]);
  const today = acreDateKey();
  const cur = periodKey(key, grain);
  const prevKey = shiftPeriod(cur, grain, -1);
  const nowKey = periodKey(today, grain);

  const t = useMemo(() => sumPrefix(days, cur), [days, cur]);
  const p = useMemo(() => sumPrefix(days, prevKey), [days, prevKey]);
  const hourly = useMemo(
    () => (grain === "dia" ? hourlyOfDay(cur, liquids, urine) : { in: [], out: [], trips: [] }),
    [grain, cur, liquids, urine],
  );
  const cols = useMemo(() => buckets(grain, cur, days, hourly), [grain, cur, days, hourly]);
  const findings = useMemo(() => analyze(t, grain), [t, grain]);
  const hist = useMemo(() => history(days, grain, grain === "dia" ? 14 : 12), [days, grain]);
  const max = Math.max(1, ...cols.map((c) => Math.max(c.inMl, c.outMl)));
  const sel = pick ? cols.find((c) => c.key === pick) : null;
  const balance = t.inMl - t.outMl;

  const setGrainKey = (g: Grain) => {
    setGrain(g);
    setKey(today);
    setPick(null);
  };
  const go = (n: number) => {
    setKey(shiftPeriod(cur, grain, n));
    setPick(null);
  };

  const W = 640;
  const H = 120;
  const slot = W / cols.length;
  const bw = Math.max(2, Math.min(14, slot / 2 - 1.5));

  const rows: {
    label: string;
    a: number;
    b: number;
    fmt?: (v: number) => string;
    bad?: boolean;
  }[] = [
    { label: "Ingerido (ml)", a: t.inMl, b: p.inMl },
    { label: "Urinado (ml)", a: t.outMl, b: p.outMl },
    { label: "Idas ao banheiro", a: t.trips, b: p.trips },
    { label: "Diferença (ml)", a: balance, b: p.inMl - p.outMl },
  ];

  return (
    <section aria-label="Água e micção" className="border border-border bg-card">
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border px-3 py-1.5">
        <Scale size={15} className="text-primary" aria-hidden="true" />
        <strong className="text-[13px]">Água × micção</strong>
        <div role="tablist" className="ml-auto flex border border-border">
          {GRAINS.map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={grain === g.id}
              onClick={() => setGrainKey(g.id)}
              className={`px-2.5 py-1 text-[11px] font-semibold ${grain === g.id ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              {g.label}
            </button>
          ))}
        </div>
      </header>

      <div className="flex items-center gap-1 border-b border-border px-3 py-1.5">
        <button
          type="button"
          aria-label="Período anterior"
          onClick={() => go(-1)}
          className="p-1 text-muted-foreground"
        >
          <ChevronLeft size={16} />
        </button>
        <span className="min-w-0 flex-1 text-center text-[13px] font-semibold">
          {periodLabel(cur, grain, true)}
          {cur === nowKey ? " · atual" : ""}
        </span>
        <button
          type="button"
          aria-label="Próximo período"
          disabled={cur >= nowKey}
          onClick={() => go(1)}
          className="p-1 text-muted-foreground disabled:opacity-30"
        >
          <ChevronRight size={16} />
        </button>
      </div>

      {!loaded ? (
        <p className="p-3 text-xs text-muted-foreground">Carregando registros…</p>
      ) : (
        <div className="space-y-3 p-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="border border-border p-2">
              <div className="text-[10px] font-semibold text-muted-foreground">Ingerido</div>
              <div className="text-base font-bold tabular-nums" style={{ color: ink(IN) }}>
                {nf(t.inMl)} ml
              </div>
            </div>
            <div className="border border-border p-2">
              <div className="text-[10px] font-semibold text-muted-foreground">Urinado</div>
              <div className="text-base font-bold tabular-nums" style={{ color: ink(OUT) }}>
                {nf(t.outMl)} ml
              </div>
              <div className="text-[10px] text-muted-foreground">
                {t.trips} {t.trips === 1 ? "ida" : "idas"}
                {t.trips && t.tripsMl < t.trips ? ` · ${t.tripsMl} com ml` : ""}
              </div>
            </div>
            <div className="border border-border p-2">
              <div className="text-[10px] font-semibold text-muted-foreground">Diferença</div>
              <div className="text-base font-bold tabular-nums">
                {balance > 0 ? "+" : ""}
                {nf(balance)} ml
              </div>
              <div className="text-[10px] text-muted-foreground">
                {t.inMl && t.tripsMl
                  ? `saiu ${Math.round((t.outMl / t.inMl) * 100)}% do que entrou`
                  : "entrou − saiu"}
              </div>
            </div>
          </div>

          <div>
            <svg
              viewBox={`0 0 ${W} ${H + 16}`}
              className="w-full"
              role="img"
              aria-label="Ingerido e urinado"
            >
              {cols.map((c, i) => {
                const x = i * slot + slot / 2;
                const hi = (c.inMl / max) * H;
                const ho = (c.outMl / max) * H;
                const on = pick === c.key;
                return (
                  <g
                    key={c.key}
                    onClick={() => setPick(on ? null : c.key)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={i * slot}
                      y={0}
                      width={slot}
                      height={H + 16}
                      fill={on ? "currentColor" : "transparent"}
                      opacity={on ? 0.07 : 0}
                    />
                    <rect
                      x={x - bw - 0.5}
                      y={H - hi}
                      width={bw}
                      height={hi}
                      rx={Math.min(3, bw / 2)}
                      fill={IN}
                    />
                    <rect
                      x={x + 0.5}
                      y={H - ho}
                      width={bw}
                      height={ho}
                      rx={Math.min(3, bw / 2)}
                      fill={OUT}
                    />
                    {(cols.length <= 12 || i % (grain === "dia" ? 3 : 5) === 0) && (
                      <text
                        x={x}
                        y={H + 12}
                        textAnchor="middle"
                        fontSize={10}
                        className="fill-muted-foreground"
                      >
                        {c.label}
                      </text>
                    )}
                  </g>
                );
              })}
              <line x1={0} x2={W} y1={H} y2={H} stroke="currentColor" opacity={0.2} />
            </svg>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <i className="size-2 rounded-sm" style={{ background: IN }} /> Ingerido
              </span>
              <span className="inline-flex items-center gap-1">
                <i className="size-2 rounded-sm" style={{ background: OUT }} /> Urinado
              </span>
              <span className="ml-auto min-h-4 tabular-nums">
                {sel
                  ? `${sel.label}: ${nf(sel.inMl)} ml entrou · ${nf(sel.outMl)} ml saiu · ${sel.trips} ${sel.trips === 1 ? "ida" : "idas"}`
                  : "Toque numa coluna para ver o detalhe"}
              </span>
            </div>
          </div>

          <ul className="space-y-1">
            {findings.map((f, i) => (
              <li key={i} className={`px-2 py-1.5 text-xs ${TONE[f.tone]}`}>
                {f.text}
              </li>
            ))}
          </ul>

          <div>
            <div className="mb-1 flex items-center gap-1 text-[12px] font-semibold">
              <Droplets size={13} className="text-sky-500" /> Com {periodLabel(prevKey, grain)}
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[10px] text-muted-foreground">
                  <th className="py-0.5 font-semibold" />
                  <th className="py-0.5 text-right font-semibold">{periodLabel(cur, grain)}</th>
                  <th className="py-0.5 text-right font-semibold">{periodLabel(prevKey, grain)}</th>
                  <th className="py-0.5 text-right font-semibold">Variação</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.label} className="border-t border-border">
                    <td className="py-1">{r.label}</td>
                    <td className="py-1 text-right tabular-nums font-semibold">{nf(r.a)}</td>
                    <td className="py-1 text-right tabular-nums">{nf(r.b)}</td>
                    <td className="py-1 text-right">
                      <Delta a={r.a} b={r.b} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {hist.length > 0 && (
            <div>
              <div className="mb-1 text-[12px] font-semibold">
                Histórico por {grain === "dia" ? "dia" : grain === "mes" ? "mês" : "ano"}
              </div>
              <div className="max-h-56 overflow-y-auto border border-border">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-card">
                    <tr className="text-left text-[10px] text-muted-foreground">
                      <th className="px-2 py-1 font-semibold">Período</th>
                      <th className="px-2 py-1 text-right font-semibold">Entrou</th>
                      <th className="px-2 py-1 text-right font-semibold">Saiu</th>
                      <th className="px-2 py-1 text-right font-semibold">Idas</th>
                      <th className="px-2 py-1 text-right font-semibold">Saiu/entrou</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hist.map(({ key: k, t: h }: { key: string; t: Totals }) => (
                      <tr
                        key={k}
                        onClick={() => {
                          setKey(k);
                          setPick(null);
                        }}
                        className={`cursor-pointer border-t border-border ${k === cur ? "bg-primary/10" : ""}`}
                      >
                        <td className="px-2 py-1 font-semibold">{periodLabel(k, grain)}</td>
                        <td className="px-2 py-1 text-right tabular-nums">{nf(h.inMl)}</td>
                        <td className="px-2 py-1 text-right tabular-nums">{nf(h.outMl)}</td>
                        <td className="px-2 py-1 text-right tabular-nums">{h.trips}</td>
                        <td className="px-2 py-1 text-right tabular-nums">
                          {h.inMl && h.tripsMl ? `${Math.round((h.outMl / h.inMl) * 100)}%` : "–"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
