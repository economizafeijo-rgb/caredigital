import { useMemo, useRef, useState } from "react";
import { ChartColumn, ChartSpline } from "lucide-react";
import { runs, smoothPath } from "@/lib/chart";
import type { ClientSection } from "@/lib/client-pages";
import { centerInRow } from "@/lib/center-in-row";
import { LiveScene } from "./LiveScene";
import { StagePhoto } from "./LiveStage";
import { DayIntakeDialog } from "./IntakeViews";
import { SceneButton } from "./SceneButton";
import { RealObject } from "./objects/RealObject";
import {
  AREA_METRICS,
  DAYS,
  METRICS,
  fmt,
  objectText,
  short,
  useAreaDays,
  weekday,
  type MetricKey,
} from "./area-metrics";

/**
 * Painel vivo da área: a cena mostra o dia escolhido e o gráfico traz os últimos 14 dias.
 * Passar o mouse espia um dia; tocar fixa o dia na cena até tocar de novo ou voltar para hoje.
 */
export function AreaPulse({
  area,
  patientId,
  ownerId,
  waterTarget,
  revision,
}: {
  area: ClientSection;
  patientId: string;
  ownerId: string;
  waterTarget: number | null;
  revision: number;
}) {
  const keys = AREA_METRICS[area];
  const [chosen, setChosen] = useState<MetricKey | null>(null);
  const { days, failed } = useAreaDays(patientId, ownerId, waterTarget, revision);
  const [shape, setShape] = useState<"barras" | "linha">("barras");
  const [peek, setPeek] = useState<number | null>(null);
  // Dia fixado pelo toque: a cena fica nele mesmo sem o mouse por cima e ao trocar de medida.
  const [pinned, setPinned] = useState<string | null>(null);
  const pinnedBefore = useRef<string | null>(null);
  const [openDay, setOpenDay] = useState<{ day: string; mark?: string } | null>(null);
  const plot = useRef<HTMLDivElement>(null);

  const key = chosen ?? keys[0];
  const m = METRICS[key];
  const values = useMemo(() => (days ?? []).map((d) => m.get(d)), [days, m]);
  const filled = values.filter((v): v is number => v !== null);
  const last = values.length - 1;
  // Peso não é diário: sem medida hoje, vale a mais recente.
  const rest =
    key === "peso" ? values.reduce<number>((a, v, i) => (v !== null ? i : a), last) : last;
  const pin = pinned ? (days ?? []).findIndex((d) => d.day === pinned) : -1;
  const at = pin >= 0 ? pin : (peek ?? rest);
  const day = days?.[at] ?? null;
  const value = values[at] ?? null;
  const goal = day ? (m.goal?.(day) ?? null) : null;
  const line = days?.length ? (m.goal?.(days[last]) ?? null) : null;
  const isWeight = key === "peso";
  const low = isWeight && filled.length ? Math.min(...filled) - 1 : 0;
  // Folga no alto para a etiqueta do dia não cobrir a coluna.
  const top = low + (Math.max(...filled, line ?? 0, low + 1) - low) * 1.14;
  const span = top - low;
  const ratio = value === null ? null : goal ? value / goal : (value - low) / (span / 1.14);
  const avg = filled.length ? filled.reduce((a, b) => a + b, 0) / filled.length : null;
  const hits = days?.filter((d, i) => {
    const g = m.goal?.(d);
    const v = values[i];
    return g && v !== null && v >= g;
  }).length;
  const when = !day ? "" : at === last ? "Hoje" : `${weekday(day.day)}, ${short(day.day)}`;

  // Linha: um ponto por dia com registro, na mesma escala das barras (0 a 100% da altura).
  const ink = `color-mix(in srgb, ${m.color} 82%, var(--foreground))`;
  const curve = values.map((v, i) =>
    v === null ? null : { x: i + 0.5, y: 100 - Math.max(1, ((v - low) / span) * 100) },
  );

  const indexAt = (clientX: number) => {
    const box = plot.current?.getBoundingClientRect();
    if (!box || !values.length) return null;
    const i = Math.floor(((clientX - box.left) / box.width) * values.length);
    return Math.max(0, Math.min(last, i));
  };
  // No toque não existe "passar por cima": o dedo já fixa o dia.
  const pickAt = (clientX: number, touch: boolean) => {
    const next = indexAt(clientX);
    if (next === null) return;
    if (!touch) return setPeek(next);
    if (next !== at) navigator.vibrate?.(4);
    setPinned(days?.[next]?.day ?? null);
  };
  const release = () => {
    setPinned(null);
    setPeek(null);
  };

  // Alimentos aparecem um a um na cena; as demais medidas usam o objeto 3D.
  const object = m.scene === "food" ? undefined : m.object;
  const sceneLabel = `Animação de ${m.label.toLowerCase()}: ${value === null ? "sem registro" : fmt(value, m)}`;
  const scene =
    m.scene === "run" ? (
      <StagePhoto kind="run" />
    ) : (
      <LiveScene
        kind={m.scene}
        value={ratio}
        color={m.color}
        items={day ? m.items?.(day) : undefined}
        strict
        onPick={(id) => day && m.focus && setOpenDay({ day: day.day, mark: id })}
        label={sceneLabel}
      />
    );

  return (
    <section aria-label={`Resumo vivo: ${m.label}`} className="nv-pulse">
      <div
        data-scene={key}
        data-scene-day={at === last ? undefined : day?.day}
        className={`nv-pulse-scene nv-dark ${(m.scene === "run" || m.scene === "sky") && !object ? "" : "nv-flip"}`}
      >
        {m.focus && day && value !== null && (
          <button
            type="button"
            onClick={() => setOpenDay({ day: day.day })}
            className="nv-scene-btn nv-pulse-open"
          >
            Ver registros
          </button>
        )}
        <SceneButton
          scene={key}
          day={at === last ? undefined : day?.day}
          className="absolute right-2.5 top-2.5 z-[2]"
        />
        {object ? (
          <RealObject
            key={object}
            kind={object}
            level={(day && m.fill?.(day)) ?? ratio ?? 0}
            color={(day && m.tint?.(day)) ?? m.color}
            text={objectText(key, m, day, value)}
            label={sceneLabel}
            className="nv-pulse-object"
            fallback={scene}
          />
        ) : (
          scene
        )}
        <div className="pointer-events-none relative flex flex-col items-start p-4">
          <p className="text-[13px] font-semibold text-white/80">{m.label}</p>
          <p className="mt-1 text-[1.75rem] font-extrabold leading-none tracking-tight tabular-nums text-white">
            {value === null ? "Sem registro" : fmt(value, m)}
          </p>
          <p className="mt-1.5 text-xs font-medium text-white/75 first-letter:uppercase">
            {when}
            {goal ? ` · meta ${fmt(goal, m)}` : ""}
            {day && m.extra?.(day) ? ` · ${m.extra(day)}` : ""}
          </p>
        </div>
      </div>

      <div className="nv-pulse-chart">
        <div className="flex items-center justify-between gap-2 sm:flex-wrap">
          <div role="group" aria-label="Medida mostrada" className="nv-pulse-keys">
            {keys.length === 1 && (
              <b className="self-center px-1 text-[13px] font-semibold">{m.label} por dia</b>
            )}
            {(keys.length > 1 ? keys : []).map((k) => (
              <button
                key={k}
                type="button"
                ref={k === key ? centerInRow : undefined}
                aria-pressed={k === key}
                onClick={() => {
                  setChosen(k);
                  setPeek(null);
                }}
                className="nv-pulse-chip"
              >
                {METRICS[k].label}
              </button>
            ))}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {pin >= 0 ? (
              <button type="button" onClick={release} className="nv-pulse-chip !text-primary">
                <span className="max-sm:hidden">Voltar para hoje</span>
                <span className="sm:hidden">Hoje</span>
              </button>
            ) : (
              <p className="text-xs text-muted-foreground max-sm:hidden">
                Toque num dia para fixar
              </p>
            )}
            <div role="group" aria-label="Forma do gráfico" className="flex gap-0.5">
              {(
                [
                  ["barras", ChartColumn, "Ver em barras"],
                  ["linha", ChartSpline, "Ver em linha"],
                ] as const
              ).map(([v, Icon, name]) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={shape === v}
                  aria-label={name}
                  title={name}
                  onClick={() => setShape(v)}
                  className="nv-pulse-chip !px-2"
                >
                  <Icon size={16} aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          ref={plot}
          role="slider"
          tabIndex={0}
          aria-label={`${m.label} por dia`}
          aria-valuemin={0}
          aria-valuemax={Math.max(0, last)}
          aria-valuenow={Math.max(0, at)}
          aria-valuetext={`${when}: ${value === null ? "sem registro" : fmt(value, m)}`}
          onPointerMove={(e) => pickAt(e.clientX, e.pointerType === "touch")}
          onPointerDown={(e) => {
            pinnedBefore.current = pinned;
            pickAt(e.clientX, e.pointerType === "touch");
          }}
          onClick={(e) => {
            const picked = days?.[indexAt(e.clientX) ?? -1]?.day;
            if (!picked) return;
            if (picked === pinnedBefore.current) release();
            else setPinned(picked);
          }}
          onPointerLeave={(e) => e.pointerType === "mouse" && setPeek(null)}
          onBlur={() => setPeek(null)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && day && m.focus) setOpenDay({ day: day.day });
            if (e.key === "Escape") release();
            const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
            if (!step) return;
            e.preventDefault();
            setPinned(days?.[Math.max(0, Math.min(last, at + step))]?.day ?? null);
          }}
          className="nv-pulse-plot"
        >
          {line && !isWeight ? (
            <span className="nv-pulse-goal" style={{ bottom: `${(line / top) * 100}%` }}>
              <em>meta {fmt(line, m)}</em>
            </span>
          ) : null}
          {(days ?? Array.from({ length: DAYS }, () => null)).map((d, i) => {
            const v = values[i] ?? null;
            const g = d ? m.goal?.(d) : null;
            const done = v !== null && g ? v >= g : false;
            return (
              <span key={d?.day ?? i} className="nv-pulse-col" data-on={i === at || i === peek}>
                {(i === at || i === peek) && v !== null && (
                  <b
                    className="nv-pulse-tag"
                    data-line={shape === "linha" || undefined}
                    data-edge={i > last - 2 ? "end" : i < 2 ? "start" : undefined}
                    style={{ bottom: `min(${((v - low) / span) * 100}%, 100% - 1.25rem)` }}
                  >
                    {fmt(v, m)}
                  </b>
                )}
                <i
                  key={key}
                  hidden={shape === "linha" && v !== null}
                  data-empty={v === null}
                  style={{
                    height: v === null ? "4px" : `${Math.max(3, ((v - low) / span) * 100)}%`,
                    background:
                      v === null
                        ? undefined
                        : `linear-gradient(to top, color-mix(in srgb, ${ink} 62%, transparent), ${ink})`,
                    ["--c" as string]: m.color,
                    opacity: v === null || done || !g ? undefined : 0.5,
                    animationDelay: `${i * 22}ms`,
                  }}
                />
              </span>
            );
          })}
          {shape === "linha" && filled.length > 0 && (
            <>
              <svg
                key={key}
                viewBox={`0 0 ${values.length} 100`}
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 size-full"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={`nv-area-${key}`} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0" stopColor={m.color} stopOpacity="0.35" />
                    <stop offset="1" stopColor={m.color} stopOpacity="0" />
                  </linearGradient>
                </defs>
                {runs(curve).map((run) => (
                  <g key={run[0].x} className="nv-col-fade">
                    <path
                      d={`${smoothPath(run)}L${run[run.length - 1].x},100L${run[0].x},100Z`}
                      fill={`url(#nv-area-${key})`}
                    />
                    <path
                      d={smoothPath(run)}
                      fill="none"
                      stroke={ink}
                      strokeWidth={2}
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                ))}
              </svg>
              {curve.map(
                (p, i) =>
                  p && (
                    <span
                      key={i}
                      aria-hidden="true"
                      className="nv-pulse-dot"
                      data-on={i === at}
                      style={{
                        left: `${(p.x / values.length) * 100}%`,
                        top: `${p.y}%`,
                        background: ink,
                      }}
                    />
                  ),
              )}
            </>
          )}
          {!filled.length && (
            <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-muted-foreground">
              {failed
                ? "Não foi possível ler os seus registros agora."
                : days
                  ? `Nenhum registro de ${m.label.toLowerCase()} em ${DAYS} dias. O primeiro já aparece aqui.`
                  : "Lendo os seus registros…"}
            </p>
          )}
        </div>
        <div className="nv-pulse-axis" aria-hidden="true">
          {(days ?? []).map((d, i) => (
            <span key={d.day} data-on={i === at}>
              {d.day.slice(8)}
            </span>
          ))}
        </div>
        <dl className="nv-pulse-facts">
          <div>
            <dt>Média</dt>
            <dd>{avg === null ? "sem dados" : fmt(avg, m)}</dd>
          </div>
          <div>
            <dt>{isWeight ? "Menor" : "Maior"}</dt>
            <dd>
              {filled.length
                ? fmt(isWeight ? Math.min(...filled) : Math.max(...filled), m)
                : "sem dados"}
            </dd>
          </div>
          <div>
            <dt>Dias com registro</dt>
            <dd>
              {filled.length} de {DAYS}
            </dd>
          </div>
          {m.goal ? (
            <div>
              <dt>Dias na meta</dt>
              <dd>{hits ?? 0}</dd>
            </div>
          ) : null}
        </dl>
      </div>
      {openDay && days && (
        <DayIntakeDialog
          days={days}
          start={openDay.day}
          mark={openDay.mark}
          focus={m.focus}
          onClose={() => setOpenDay(null)}
        />
      )}
    </section>
  );
}
