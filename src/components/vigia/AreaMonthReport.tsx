/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarRange } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { acreDateKey } from "@/lib/acre-time";
import { buildDays, type DayMetrics } from "@/lib/day-metrics";
import { lastMonths, monthLabel } from "@/lib/health-ranges";
import { loadPeriodRaw, resolveTargets } from "@/lib/period-data";
import { CountText } from "./CountText";
import { DayDetailDialog } from "./DayDetailDialog";
import { Retractable } from "./Retractable";

export type MonthArea = "agua" | "alimentacao" | "sono";

type Spec = {
  title: string;
  accent: string;
  unit: string;
  focus: "hidratacao" | "alimentacao" | "sono";
  value: (d: DayMetrics) => number | null;
  target: (t: ReturnType<typeof resolveTargets>) => number | null;
  fmt: (v: number) => string;
  inGoal: (v: number, target: number | null) => boolean;
  goalLabel: string;
};

const nf = (v: number, d = 0) =>
  v.toLocaleString("pt-BR", { maximumFractionDigits: d, minimumFractionDigits: 0 });
const hm = (h: number) => `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;

const SPECS: Record<MonthArea, Spec> = {
  agua: {
    title: "Água do mês",
    accent: "#0ea5e9",
    unit: "ml",
    focus: "hidratacao",
    value: (d) => (d.waterMl > 0 ? d.waterMl : null),
    target: (t) => t.waterMl,
    fmt: (v) => (v >= 1000 ? `${nf(v / 1000, 1)} L` : `${nf(v)} ml`),
    inGoal: (v, t) => !!t && v >= t,
    goalLabel: "Dias na meta",
  },
  alimentacao: {
    title: "Alimentação do mês",
    accent: "#10b981",
    unit: "kcal",
    focus: "alimentacao",
    value: (d) => (d.kcal > 0 ? Math.round(d.kcal) : null),
    target: (t) => t.kcal,
    fmt: (v) => `${nf(v)} kcal`,
    inGoal: (v, t) => !!t && Math.abs(v - t) <= t * 0.1,
    goalLabel: "Dias perto da meta (±10%)",
  },
  sono: {
    title: "Sono do mês",
    accent: "#818cf8",
    unit: "h",
    focus: "sono",
    value: (d) => (d.sleep?.hours ? Number(d.sleep.hours.toFixed(2)) : null),
    target: () => 8,
    fmt: (v) => hm(v),
    inGoal: (v) => v >= 7 && v <= 9,
    goalLabel: "Noites entre 7 e 9h",
  },
};

/**
 * Relatório de um mês escolhido (últimos 12) para Água, Alimentação ou Sono:
 * resumo, gráfico de um ponto por dia com a meta e toque no dia para ver o detalhe.
 */
export function AreaMonthReport({
  patientId,
  ownerId,
  area,
}: {
  patientId: string;
  ownerId: string;
  area: MonthArea;
}) {
  const spec = SPECS[area];
  const months = lastMonths(12);
  const [ym, setYm] = useState(months[0]);
  const [state, setState] = useState<{
    ym: string;
    days: DayMetrics[];
    target: number | null;
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    setSel(null);
    const [y, m] = ym.split("-").map(Number);
    const from = `${ym}-01`;
    const last = `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
    const today = acreDateKey();
    const to = last > today ? today : last;
    void Promise.all([
      loadPeriodRaw(patientId, ownerId, from, to),
      (supabase as any)
        .from("care_hydration_profiles")
        .select("target_ml")
        .eq("patient_id", patientId)
        .maybeSingle()
        .then(
          (r: any) => Number(r?.data?.target_ml) || null,
          () => null,
        ),
    ]).then(
      ([result, water]) => {
        if (!alive) return;
        const targets = resolveTargets(result.prefs, water);
        const days = buildDays(result.raw, from, to, { targets, nowMs: Date.now() });
        setState({ ym, days, target: spec.target(targets) });
      },
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [patientId, ownerId, ym, spec]);

  const rows = useMemo(
    () => (state?.ym === ym ? state.days.map((d) => ({ day: d.day, v: spec.value(d) })) : []),
    [state, ym, spec],
  );
  const target = state?.target ?? null;
  const vals = rows.filter((r) => r.v !== null) as { day: string; v: number }[];
  const total = vals.reduce((a, r) => a + r.v, 0);
  const avg = vals.length ? total / vals.length : 0;
  const best = vals.reduce<{ day: string; v: number } | null>(
    (a, r) => (!a || r.v > a.v ? r : a),
    null,
  );
  const worst = vals.reduce<{ day: string; v: number } | null>(
    (a, r) => (!a || r.v < a.v ? r : a),
    null,
  );
  const ok = vals.filter((r) => spec.inGoal(r.v, target)).length;
  const focus = sel !== null ? rows[sel] : null;
  const dm = (k: string) => `${k.slice(8)}/${k.slice(5, 7)}`;

  return (
    <Retractable
      id={`mes-${area}`}
      eyebrow="Relatório por mês"
      title={spec.title}
      accent={spec.accent}
      summary={
        state?.ym === ym
          ? `${monthLabel(ym)} · média ${vals.length ? spec.fmt(avg) : "—"} · ${vals.length} ${vals.length === 1 ? "dia" : "dias"} com registro`
          : "Carregando…"
      }
      defaultOpen={false}
      bodyClassName="px-3.5 pb-3.5"
    >
      <div
        className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs"
        role="group"
        aria-label="Escolher mês"
      >
        <CalendarRange size={14} className="shrink-0 text-muted-foreground" />
        {months.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={m === ym}
            onClick={() => setYm(m)}
            className={`h-7 shrink-0 border px-2.5 font-semibold ${m === ym ? "border-transparent text-white" : "border-border hover:bg-muted"}`}
            style={m === ym ? { background: spec.accent } : undefined}
          >
            {
              ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][
                Number(m.slice(5, 7)) - 1
              ]
            }
            /{m.slice(2, 4)}
          </button>
        ))}
      </div>

      {failed ? (
        <p role="alert" className="mt-2 text-sm text-destructive">
          Não foi possível carregar o mês. Tente de novo.
        </p>
      ) : state?.ym !== ym ? (
        <div className="mt-2 h-56 animate-pulse bg-muted/50" />
      ) : (
        <>
          <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              [
                "Média por dia",
                vals.length ? spec.fmt(avg) : "—",
                target ? `meta ${spec.fmt(target)}` : "",
              ],
              [
                spec.goalLabel,
                `${ok} de ${vals.length}`,
                vals.length ? `${Math.round((ok / vals.length) * 100)}% dos dias` : "",
              ],
              ["Melhor dia", best ? spec.fmt(best.v) : "—", best ? dm(best.day) : ""],
              ["Dia mais baixo", worst ? spec.fmt(worst.v) : "—", worst ? dm(worst.day) : ""],
            ].map(([k, v, n]) => (
              <div key={k} className="border border-border px-3 py-2">
                <dt className="text-[11px] font-semibold text-muted-foreground">{k}</dt>
                <dd className="font-display text-lg font-extrabold tabular-nums">
                  <CountText>{v}</CountText>
                </dd>
                {n && <dd className="text-[11px] text-muted-foreground">{n}</dd>}
              </div>
            ))}
          </dl>
          <MonthBars
            rows={rows}
            target={target}
            color={spec.accent}
            sel={sel}
            setSel={setSel}
            isOk={(v) => spec.inGoal(v, target)}
            fmt={spec.fmt}
            onOpen={(day) => setDetail(day)}
          />
          <p className="mt-1 text-xs text-muted-foreground">
            {focus
              ? `${dm(focus.day)}: ${focus.v !== null ? spec.fmt(focus.v) : "sem registro"} · toque de novo para abrir o dia`
              : vals.length
                ? `${vals.length} de ${rows.length} dias com registro. Verde = na meta, amarelo = acima, linha = média de 7 dias. Toque numa barra para ver o valor; toque de novo para abrir o dia.`
                : `Nenhum registro em ${monthLabel(ym)}.`}
          </p>
        </>
      )}
      <DayDetailDialog
        patientId={patientId}
        ownerId={ownerId}
        focus={spec.focus}
        day={detail}
        onClose={() => setDetail(null)}
      />
    </Retractable>
  );
}

function MonthBars({
  rows,
  target,
  color,
  sel,
  setSel,
  isOk,
  fmt,
  onOpen,
}: {
  rows: { day: string; v: number | null }[];
  target: number | null;
  color: string;
  sel: number | null;
  setSel: (i: number | null) => void;
  isOk: (v: number) => boolean;
  fmt: (v: number) => string;
  onOpen: (day: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 190;
  const pad = { l: 8, r: 8, t: 16, b: 22 };
  const iw = w - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const n = Math.max(rows.length, 28);
  const slot = iw / n;
  const bw = Math.max(4, Math.min(22, slot * 0.7));
  const top = Math.max(target ? target * 1.25 : 0, ...rows.map((r) => r.v ?? 0), 1);
  const y = (v: number) => pad.t + ih - (v / top) * ih;
  // Média móvel dos últimos 7 dias com registro: mostra a tendência sem o sobe e desce diário.
  const trend = rows
    .map((r, i) => {
      if (r.v === null) return null;
      const last = rows.slice(Math.max(0, i - 6), i + 1).flatMap((x) => (x.v === null ? [] : [x.v]));
      const avg = last.reduce((a, v) => a + v, 0) / last.length;
      return `${(pad.l + slot * i + slot / 2).toFixed(1)},${y(avg).toFixed(1)}`;
    })
    .filter(Boolean)
    .map((p, i) => `${i ? "L" : "M"}${p}`)
    .join("");
  return (
    <div ref={box} className="mt-2 w-full" onMouseLeave={() => setSel(null)}>
      <svg width={w} height={H} role="img" aria-label="Um valor por dia do mês, com a meta">
        <defs>
          <linearGradient id={`mb-${color.slice(1)}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="1" />
            <stop offset="100%" stopColor={color} stopOpacity="0.35" />
          </linearGradient>
        </defs>
        <line
          x1={pad.l}
          x2={w - pad.r}
          y1={y(0)}
          y2={y(0)}
          stroke="currentColor"
          className="text-border"
        />
        {target ? (
          <g>
            <line
              x1={pad.l}
              x2={w - pad.r}
              y1={y(target)}
              y2={y(target)}
              stroke="#10b981"
              strokeDasharray="6 4"
              strokeWidth={1.5}
            />
            <text
              x={w - pad.r}
              y={y(target) - 4}
              textAnchor="end"
              fontSize="10"
              fontWeight="700"
              fill="#10b981"
            >
              meta {fmt(target)}
            </text>
          </g>
        ) : null}
        {rows.map((r, i) => {
          const cx = pad.l + slot * i + slot / 2;
          const on = sel === i;
          const v = r.v ?? 0;
          const ok = r.v !== null && isOk(r.v);
          const above = r.v !== null && !ok && !!target && r.v > target;
          return (
            <g
              key={r.day}
              style={{ cursor: "pointer", opacity: sel !== null && !on ? 0.4 : 1 }}
              onMouseEnter={() => setSel(i)}
              onClick={() => (on ? onOpen(r.day) : setSel(i))}
            >
              <rect x={cx - slot / 2} y={pad.t} width={slot} height={ih} fill="transparent" />
              {r.v === null ? (
                <circle
                  cx={cx}
                  cy={y(0) - 3}
                  r={1.8}
                  fill="currentColor"
                  className="text-muted-foreground"
                />
              ) : (
                <rect
                  x={cx - bw / 2}
                  y={y(v)}
                  width={bw}
                  height={Math.max(2, y(0) - y(v))}
                  rx={Math.min(5, bw / 2)}
                  fill={ok ? "#10b981" : above ? "#f59e0b" : `url(#mb-${color.slice(1)})`}
                  className="nv-bar"
                  style={{ transformBox: "fill-box", transformOrigin: "bottom", animationDelay: `${i * 18}ms` }}
                  stroke={on ? "#fff" : "none"}
                  strokeWidth={1.5}
                />
              )}
              {on && r.v !== null && (
                <text
                  x={cx}
                  y={y(v) - 5}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  className="fill-foreground"
                >
                  {fmt(v)}
                </text>
              )}
              {(i === 0 || (i + 1) % 5 === 0 || i === rows.length - 1) && (
                <text
                  x={cx}
                  y={H - 6}
                  textAnchor="middle"
                  fontSize="10"
                  className="fill-muted-foreground"
                >
                  {Number(r.day.slice(8))}
                </text>
              )}
            </g>
          );
        })}
        {trend && (
          <path
            d={trend}
            fill="none"
            stroke="currentColor"
            className="nv-draw pointer-events-none text-foreground/70"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            pathLength={1}
          />
        )}
      </svg>
    </div>
  );
}
