import { ink } from "@/lib/ink";
import { useMemo, type CSSProperties, type ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, Minus, X, type LucideIcon } from "lucide-react";
import { runs, smoothPath } from "@/lib/chart";
import type { Focus, Intake } from "@/lib/consumed";
import type { DayMetrics, GoalMetric, GoalResult } from "@/lib/day-metrics";
import { FoodPhoto } from "./FoodPhoto";
import { dayTitle, IntakeList } from "./IntakeViews";
import { RealObject, type ObjectKind } from "./objects/RealObject";

const n = (v: number, d = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: d });
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const OBJECT: Partial<Record<GoalMetric, [ObjectKind, string]>> = {
  hidratacao: ["glass", "#38bdf8"],
  calorias: ["apple", "#fbbf24"],
  suplementos: ["supplement", "#a78bfa"],
  medicacao: ["pills", "#fb7185"],
  sono: ["moon", "#a5b4fc"],
};

/** O resultado da meta em uma frase: quanto falta, quanto faltou ou quanto passou. */
export function goalSaid(g: GoalResult): string {
  if (g.status === "atingida") return "Meta atingida";
  if (g.status === "sem_registro") return "Sem registro";
  const left = g.target - g.actual;
  const unit = g.unit === "doses" && Math.abs(left) === 1 ? "dose" : g.unit;
  if (left < 0) return `${n(-left, 1)} ${unit} acima`;
  if (g.status === "em_andamento")
    return left ? `Falta${left === 1 ? "" : "m"} ${n(left, 1)} ${unit}` : "Fecha no fim do dia";
  return `Falt${left === 1 ? "ou" : "aram"} ${n(left, 1)} ${unit}`;
}

/** Uma ficha por meta do dia, com objeto real, quanto foi feito e quanto falta. */
export function GoalCards({
  goals,
  onPick,
}: {
  goals: GoalResult[];
  onPick: (metric: GoalMetric) => void;
}) {
  if (!goals.length)
    return <p className="nv-ld-empty">Nenhuma meta para avaliar neste dia. Complete o perfil.</p>;
  return (
    <ul className="nv-goals">
      {goals.map((g) => {
        const [kind, color] = OBJECT[g.metric] ?? [];
        return (
          <li key={g.metric}>
            <button
              type="button"
              data-status={g.status}
              title={`Critério: ${g.rule}`}
              onClick={() => onPick(g.metric)}
            >
              {kind ? (
                <RealObject
                  kind={kind}
                  level={Math.min(1, g.pct / 100)}
                  color={color ?? "#3fe0c8"}
                  label=""
                  className="nv-goal-art"
                />
              ) : (
                <FoodPhoto name="Frango" className="nv-goal-art !rounded-full" />
              )}
              <span className="min-w-0 flex-1">
                <b>{g.label}</b>
                <strong>
                  {n(g.actual, 1)}
                  <small>
                    {" "}
                    de {n(g.target, 1)} {g.unit}
                  </small>
                </strong>
                <i>
                  <i style={{ transform: `scaleX(${Math.min(1, g.pct / 100)})` }} />
                </i>
                <em>
                  {g.status === "atingida" && <Check size={13} aria-hidden="true" />}
                  {goalSaid(g)}
                </em>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Quadro meta × dia: dá para ver qual meta falhou e quando. */
export function GoalGrid({
  days,
  active,
  onDay,
}: {
  days: DayMetrics[];
  active: string;
  onDay: (day: string) => void;
}) {
  const rows = useMemo(() => {
    const seen = new Map<GoalMetric, string>();
    for (const d of days) for (const g of d.goals) seen.set(g.metric, g.label);
    return [...seen];
  }, [days]);
  return (
    <div className="nv-gg" style={{ "--n": days.length } as CSSProperties}>
      <div className="nv-gg-row">
        <span />
        {days.map((d) => (
          <button
            key={d.day}
            type="button"
            aria-pressed={d.day === active}
            aria-label={`Ver metas de ${dayTitle(d.day)}`}
            onClick={() => onDay(d.day)}
          >
            {d.day.slice(8)}
          </button>
        ))}
        <span>Cumpridas</span>
      </div>
      {rows.map(([metric, label]) => {
        const list = days.map((d) => d.goals.find((g) => g.metric === metric));
        return (
          <div key={metric} className="nv-gg-row">
            <b>{label}</b>
            {list.map((g, i) => {
              const said = g ? goalSaid(g) : "Sem meta";
              return (
                <button
                  key={days[i].day}
                  type="button"
                  tabIndex={-1}
                  data-on={days[i].day === active}
                  data-status={g?.status ?? "sem_registro"}
                  aria-label={`${label}, ${ddmm(days[i].day)}: ${said}`}
                  title={`${ddmm(days[i].day)}: ${said}`}
                  onClick={() => onDay(days[i].day)}
                >
                  <i>
                    {g?.status === "atingida" ? (
                      <Check size={14} strokeWidth={3} aria-hidden="true" />
                    ) : g && g.status !== "sem_registro" ? (
                      <u style={{ height: `${Math.min(100, Math.max(8, g.pct))}%` }} />
                    ) : (
                      <Minus size={12} aria-hidden="true" />
                    )}
                  </i>
                </button>
              );
            })}
            <span>
              {list.filter((g) => g?.status === "atingida").length} de{" "}
              {list.filter((g) => g && g.status !== "sem_registro").length}
            </span>
          </div>
        );
      })}
      <p className="nv-gg-key" aria-hidden="true">
        <span data-status="atingida">Atingida</span>
        <span data-status="nao_atingida">Parcial, a altura mostra quanto foi feito</span>
        <span data-status="em_andamento">Em andamento</span>
      </p>
    </div>
  );
}

export type Row = { label: string; day?: string; v: number | null };
/** Gráfico do período: cada coluna é uma data, tocável, com o valor escrito em cima. */
export function DayBars({
  rows,
  goal,
  line,
  color,
  fmt,
  active,
  onDay,
  label,
}: {
  rows: Row[];
  goal: number | null;
  /** Medidas que não são diárias (peso, IMC) viram linha. */
  line: boolean;
  color: string;
  fmt: (v: number | null) => string;
  active: string;
  onDay: (day: string) => void;
  label: string;
}) {
  const list = line ? rows.slice(-14) : rows;
  const vals = list.map((r) => r.v).filter((v): v is number => v !== null);
  if (!vals.some((v) => v > 0))
    return <p className="nv-ld-empty">O gráfico começa no seu primeiro registro.</p>;
  const spread = Math.max(...vals, goal ?? 0) - Math.min(...vals, goal ?? Infinity);
  const low = line ? Math.min(...vals, goal ?? Infinity) - Math.max(0.5, spread * 0.25) : 0;
  const high = low + (Math.max(...vals, goal ?? 0) - low) * 1.16;
  const y = (v: number) => ((v - low) / (high - low)) * 100;
  const short = (v: number) => n(v, v < 100 ? 1 : 0);
  const curve = list.map((r, i) => (r.v === null ? null : { x: i + 0.5, y: 100 - y(r.v) }));
  return (
    <div
      className="nv-db"
      role="group"
      aria-label={label}
      style={{ "--c": color, "--n": list.length } as CSSProperties}
    >
      <div className="nv-db-plot">
        {goal ? (
          <span
            className="nv-db-goal"
            style={{ bottom: `calc(var(--foot) + (100% - var(--foot)) * ${y(goal) / 100})` }}
          >
            {" "}
          </span>
        ) : null}
        {line && (
          <svg viewBox={`0 0 ${list.length} 100`} preserveAspectRatio="none" aria-hidden="true">
            {runs(curve).map((run) => (
              <g key={run[0].x}>
                <path
                  d={`${smoothPath(run)}L${run[run.length - 1].x},100L${run[0].x},100Z`}
                  fill={color}
                  opacity=".14"
                />
                <path
                  d={smoothPath(run)}
                  fill="none"
                  stroke={color}
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            ))}
          </svg>
        )}
        {list.map((r, i) => {
          const on = r.day === active;
          const done = goal && r.v !== null && !line ? r.v >= goal : null;
          return (
            <button
              key={r.day ?? i}
              type="button"
              aria-pressed={on}
              data-done={done ?? undefined}
              data-line={line || undefined}
              aria-label={`${r.day ? dayTitle(r.day) : r.label}: ${fmt(r.v)}${done ? ", meta atingida" : ""}`}
              onClick={() => r.day && onDay(r.day)}
            >
              <span>
                {r.v ? (
                  <b style={{ bottom: `calc(${y(r.v)}% + ${line ? 9 : 3}px)` }}>{short(r.v)}</b>
                ) : null}
                <i
                  data-none={!r.v || undefined}
                  style={
                    line
                      ? { bottom: `calc(${y(r.v ?? low)}% - 5px)` }
                      : {
                          height: r.v ? `${Math.max(2, y(r.v))}%` : undefined,
                          animationDelay: `${i * 24}ms`,
                        }
                  }
                />
              </span>
              <small>{r.day ? ddmm(r.day) : r.label}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Janela de detalhes do painel ao vivo: resumo com objeto real à esquerda, período e registros à direita. */
export function LiveDetail({
  title,
  icon: Icon,
  color,
  value,
  sub,
  pct,
  facts,
  art,
  days,
  day,
  onDay,
  goals,
  onGoal,
  chart,
  records,
  focus,
  mark,
  listTitle,
  onClose,
  onOpen,
}: {
  title: string;
  icon: LucideIcon;
  color: string;
  value: string;
  sub: string;
  /** Quanto da meta, de 0 a 100; sem meta não há barra. */
  pct: number | null;
  facts: { label: string; value: string }[];
  art: ReactNode;
  days: DayMetrics[];
  day: DayMetrics;
  onDay: (day: string) => void;
  /** Só na janela de metas. */
  goals?: GoalResult[];
  onGoal: (metric: GoalMetric) => void;
  chart: Omit<Parameters<typeof DayBars>[0], "active" | "onDay">;
  records: Intake[];
  focus?: Focus;
  mark: string | null;
  listTitle: string;
  onClose: () => void;
  onOpen?: () => void;
}) {
  const at = days.findIndex((d) => d.day === day.day);
  return (
    <div className="nv-ld-back nv-dark nv-flip" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={`Detalhes de ${title}`}
        data-nofit=""
        onClick={(e) => e.stopPropagation()}
        className="nv-ld"
        style={{ "--c": color } as CSSProperties}
      >
        <header>
          <Icon size={20} aria-hidden="true" style={{ color: ink(color) }} />
          <h2>{title}</h2>
          <div className="nv-ld-days">
            <button
              type="button"
              aria-label="Dia anterior"
              disabled={at <= 0}
              onClick={() => onDay(days[at - 1].day)}
            >
              <ChevronLeft size={17} aria-hidden="true" />
            </button>
            <span>{dayTitle(day.day)}</span>
            <button
              type="button"
              aria-label="Dia seguinte"
              disabled={at === days.length - 1}
              onClick={() => onDay(days[at + 1].day)}
            >
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
          {onOpen && (
            <button type="button" onClick={onOpen} className="nv-ld-open">
              Abrir área <ChevronRight size={15} aria-hidden="true" />
            </button>
          )}
          <button type="button" onClick={onClose} aria-label="Fechar detalhes" className="nv-ld-x">
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="nv-ld-body">
          <aside>
            <div className="nv-ld-art">{art}</div>
            <p className="nv-ld-value">{value}</p>
            <p className="nv-ld-sub">{sub}</p>
            {pct !== null && (
              <span className="nv-ld-bar">
                <i style={{ transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})` }} />
              </span>
            )}
            <dl>
              {facts.map((f) => (
                <div key={f.label}>
                  <dt>{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
          </aside>
          {goals ? (
            <div className="nv-ld-main">
              <GoalCards goals={goals} onPick={onGoal} />
              <section>
                <h3>Últimos {days.slice(-14).length} dias, meta por meta</h3>
                <GoalGrid
                  days={days.slice(Math.max(0, Math.min(at - 6, days.length - 14))).slice(0, 14)}
                  active={day.day}
                  onDay={onDay}
                />
              </section>
            </div>
          ) : (
            <div className="nv-ld-main">
              <section className="nv-ld-chart">
                <h3>
                  {chart.label}
                  {chart.goal ? <span>Meta {chart.fmt(chart.goal)}</span> : null}
                </h3>
                <DayBars {...chart} active={day.day} onDay={onDay} />
              </section>
              {focus && (
                <section className="nv-ld-list">
                  <h3>{listTitle}</h3>
                  <div>
                    {records.length ? (
                      <IntakeList key={day.day} list={records} focus={focus} mark={mark} />
                    ) : (
                      <p className="nv-ld-empty">Nada registrado neste dia.</p>
                    )}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
