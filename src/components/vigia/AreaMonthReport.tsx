/* eslint-disable @typescript-eslint/no-explicit-any */
import { useChartHeight } from "@/hooks/use-chart-height";
import { useEffect, useMemo, useRef, useState } from "react";
import { useKept } from "@/lib/use-kept";
import { CalendarRange, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { acreDateKey } from "@/lib/acre-time";
import { buildDays, type DayMetrics } from "@/lib/day-metrics";
import { axisTicks, columnPath, runs, smoothPath } from "@/lib/chart";
import { lastMonths, monthLabel } from "@/lib/health-ranges";
import { loadPeriodRaw, resolveTargets } from "@/lib/period-data";
import { CountText } from "./CountText";
import { DayDetailDialog } from "./DayDetailDialog";
import { PillTabs } from "./PillTabs";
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
  flat = false,
}: {
  patientId: string;
  ownerId: string;
  area: MonthArea;
  /** Sempre aberto, em cartão próprio, quando a aba inteira é do relatório. */
  flat?: boolean;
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
  const { value: sel, peek: setSel, keep } = useKept<number>();
  const [detail, setDetail] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    setSel(null);
    keep(null);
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
  }, [patientId, ownerId, ym, spec, setSel, keep]);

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

  const body = (
    <>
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
            className={`h-7 shrink-0 rounded-full border px-2.5 font-semibold ${m === ym ? "border-transparent text-white" : "border-border hover:bg-muted"}`}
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
              <div key={k} className="rounded-xl border border-border px-3 py-2">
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
            onKeep={keep}
            onOpen={(day) => setDetail(day)}
          />
          <p className="mt-1 text-xs text-muted-foreground">
            {focus
              ? `${dm(focus.day)}: ${focus.v !== null ? spec.fmt(focus.v) : "sem registro"} · toque de novo para abrir o dia`
              : vals.length
                ? `${vals.length} de ${rows.length} dias com registro. Cor cheia ou ✓ = dentro da meta. Linha = média de 7 dias. Toque num dia para ver o valor e de novo para abrir.`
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
    </>
  );
  if (flat)
    return (
      <section
        aria-label={spec.title}
        className="min-w-0 rounded-2xl border border-border bg-card p-4"
      >
        <h3 className="mb-3 text-base font-bold">{spec.title}</h3>
        {body}
      </section>
    );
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
      {body}
    </Retractable>
  );
}

type MonthView = "barras" | "calendario";

/** O mês em barras com média de 7 dias ou em calendário, onde o tom mostra o quanto se chegou perto da meta. */
function MonthBars({
  rows,
  target,
  color,
  sel,
  setSel,
  isOk,
  fmt,
  onKeep,
  onOpen: open,
}: {
  rows: { day: string; v: number | null }[];
  target: number | null;
  color: string;
  sel: number | null;
  setSel: (i: number | null) => void;
  isOk: (v: number) => boolean;
  fmt: (v: number) => string;
  /** Fixa o dia aberto: ao fechar o detalhe, ele continua marcado no gráfico. */
  onKeep: (i: number) => void;
  onOpen: (day: string) => void;
}) {
  const onOpen = (day: string) => {
    onKeep(rows.findIndex((r) => r.day === day));
    open(day);
  };
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [view, setView] = useState<MonthView>("barras");
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const max = Math.max(1, ...rows.map((r) => r.v ?? 0));
  return (
    <div className="mt-3">
      <div className="flex justify-end">
        <PillTabs
          value={view}
          onChange={setView}
          label="Forma do gráfico"
          options={[
            { value: "barras", label: "Barras" },
            { value: "calendario", label: "Calendário" },
          ]}
        />
      </div>
      <div ref={box} className="mt-1 w-full" onMouseLeave={() => setSel(null)}>
        {view === "barras" ? (
          <DayBars
            rows={rows}
            target={target}
            color={color}
            sel={sel}
            setSel={setSel}
            isOk={isOk}
            fmt={fmt}
            onOpen={onOpen}
            w={w}
          />
        ) : (
          <MonthCalendar
            rows={rows}
            full={target ?? max}
            color={color}
            sel={sel}
            setSel={setSel}
            isOk={isOk}
            fmt={fmt}
            onOpen={onOpen}
          />
        )}
      </div>
    </div>
  );
}

type DaysProps = {
  rows: { day: string; v: number | null }[];
  color: string;
  sel: number | null;
  setSel: (i: number | null) => void;
  isOk: (v: number) => boolean;
  fmt: (v: number) => string;
  onOpen: (day: string) => void;
};

function DayBars({
  rows,
  target,
  color,
  sel,
  setSel,
  isOk,
  fmt,
  onOpen,
  w,
}: DaysProps & { target: number | null; w: number }) {
  const plotH = useChartHeight(170);
  const ticks = axisTicks(Math.max(target ? target * 1.15 : 0, ...rows.map((r) => r.v ?? 0), 1));
  // Margem do tamanho do maior número do eixo ("3.000 kcal" não cabia em uma margem fixa).
  const pad = { l: 14 + Math.max(...ticks.map((t) => fmt(t).length)) * 6, r: 6, t: 14, b: 22 };
  const slot = (w - pad.l - pad.r) / Math.max(rows.length, 28);
  const bw = Math.max(3, Math.min(20, slot - 2, slot * 0.66));
  const top = ticks[ticks.length - 1];
  const y = (v: number) => pad.t + plotH - (v / top) * plotH;
  const cx = (i: number) => pad.l + slot * i + slot / 2;
  // Média dos últimos 7 dias com registro: mostra a tendência sem o sobe e desce diário.
  const trend = rows.map((r, i) => {
    if (r.v === null) return null;
    const last = rows.slice(Math.max(0, i - 6), i + 1).flatMap((x) => (x.v === null ? [] : [x.v]));
    return { x: cx(i), y: y(last.reduce((a, v) => a + v, 0) / last.length) };
  });
  return (
    <svg
      width={w}
      height={pad.t + plotH + pad.b}
      role="img"
      aria-label="Um valor por dia do mês, com a meta"
    >
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke="var(--border)" />
          <text
            x={pad.l - 8}
            y={y(t) + 3.5}
            textAnchor="end"
            fontSize="10.5"
            fill="var(--muted-foreground)"
            className="tabular-nums"
          >
            {fmt(t)}
          </text>
        </g>
      ))}
      {rows.map((r, i) => {
        const on = sel === i;
        const v = r.v ?? 0;
        const ok = r.v !== null && isOk(r.v);
        return (
          <g
            key={r.day}
            style={{ cursor: "pointer" }}
            onMouseEnter={() => setSel(i)}
            onClick={() => (on ? onOpen(r.day) : setSel(i))}
          >
            <rect
              x={cx(i) - slot / 2}
              y={pad.t}
              width={slot}
              height={plotH}
              rx={5}
              fill="var(--foreground)"
              opacity={on ? 0.08 : 0}
            />
            {r.v === null ? (
              <circle cx={cx(i)} cy={y(0) - 4} r={1.6} fill="var(--muted-foreground)" />
            ) : (
              <path
                d={columnPath(cx(i) - bw / 2, y(v), bw, Math.max(2, y(0) - y(v)))}
                fill={color}
                opacity={ok ? 1 : 0.45}
                className="nv-col-grow"
                style={{ animationDelay: `${i * 14}ms` }}
              />
            )}
            {(i === 0 || (i + 1) % 5 === 0 || i === rows.length - 1) && (
              <text
                x={cx(i)}
                y={pad.t + plotH + 16}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight={on ? 700 : 500}
                fill={on ? "var(--foreground)" : "var(--muted-foreground)"}
              >
                {Number(r.day.slice(8))}
              </text>
            )}
          </g>
        );
      })}
      {target ? (
        <g className="pointer-events-none">
          <line
            x1={pad.l}
            x2={w - pad.r}
            y1={y(target)}
            y2={y(target)}
            stroke="var(--muted-foreground)"
            strokeDasharray="4 4"
          />
          <text
            x={w - pad.r}
            y={y(target) - 5}
            textAnchor="end"
            fontSize="10.5"
            fontWeight="600"
            fill="var(--foreground)"
            stroke="var(--card)"
            strokeWidth={3}
            paintOrder="stroke"
          >
            meta {fmt(target)}
          </text>
        </g>
      ) : null}
      {runs(trend).map((run) => (
        <path
          key={run[0].x}
          d={smoothPath(run)}
          fill="none"
          stroke="var(--foreground)"
          strokeWidth={2}
          strokeLinecap="round"
          pathLength={1}
          className="nv-draw pointer-events-none"
        />
      ))}
    </svg>
  );
}

function MonthCalendar({
  rows,
  full,
  color,
  sel,
  setSel,
  isOk,
  fmt,
  onOpen,
}: DaysProps & { full: number }) {
  if (!rows.length) return null;
  const lead = new Date(`${rows[0].day}T12:00:00Z`).getUTCDay();
  return (
    <div className="mx-auto grid max-w-xl grid-cols-7 gap-1 py-1">
      {["dom", "seg", "ter", "qua", "qui", "sex", "sáb"].map((d) => (
        <span key={d} className="pb-0.5 text-center text-[11px] text-muted-foreground">
          {d}
        </span>
      ))}
      {Array.from({ length: lead }, (_, i) => (
        <span key={`v${i}`} />
      ))}
      {rows.map((r, i) => {
        const k = r.v === null ? 0 : Math.min(1, r.v / full);
        return (
          <button
            key={r.day}
            type="button"
            onMouseEnter={() => setSel(i)}
            onFocus={() => setSel(i)}
            onClick={() => onOpen(r.day)}
            aria-label={`Dia ${Number(r.day.slice(8))}: ${r.v === null ? "sem registro" : fmt(r.v)}`}
            className="nv-col-fade flex h-12 flex-col items-start justify-between rounded-lg border p-1.5 text-left leading-none"
            style={{
              animationDelay: `${i * 12}ms`,
              background:
                r.v === null
                  ? "transparent"
                  : `color-mix(in srgb, ${color} ${Math.round(8 + k * 42)}%, var(--card))`,
              borderColor: sel === i ? "var(--foreground)" : "var(--border)",
            }}
          >
            <span className="flex w-full items-center justify-between text-[11px] text-foreground/75">
              {Number(r.day.slice(8))}
              {r.v !== null && isOk(r.v) && <Check size={12} strokeWidth={3} aria-hidden="true" />}
            </span>
            <span className="max-w-full truncate text-[11.5px] font-bold tabular-nums max-sm:text-[10px]">
              {r.v === null ? "" : fmt(r.v)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
