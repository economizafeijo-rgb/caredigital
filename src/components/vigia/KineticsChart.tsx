import { ink } from "@/lib/ink";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  curve,
  dailyBuildUp,
  fmtDuration,
  isSlow,
  levelAt,
  milestones,
  stageOf,
  type Compound,
  type DosePoint,
} from "@/lib/drug-kinetics";

const TZ = "America/Rio_Branco";
const hhmm = (t: number) =>
  new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(t);
const dayHhmm = (t: number) =>
  new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ,
  }).format(t);

const H = 168;
const PAD = { l: 36, r: 10, t: 14, b: 22 };
const pct = (v: number) => `${Math.round(v * 100)}%`;
const tone = {
  idle: "text-muted-foreground",
  rise: "text-amber-600 dark:text-amber-300",
  peak: "text-emerald-600 dark:text-emerald-300",
  fall: "text-sky-600 dark:text-sky-300",
  done: "text-muted-foreground",
} as const;

/**
 * Gráfico interativo: concentração no sangue (linha) e efeito esperado (área) ao longo do tempo.
 * Toque ou passe o mouse para ler o valor em cada instante. Estimativa educativa, não é exame.
 */
export function KineticsChart({
  compound: x,
  doses,
  now,
  accent = "#e11d48",
  doseLabel = "dose",
}: {
  compound: Compound;
  doses: DosePoint[];
  now: number;
  accent?: string;
  doseLabel?: string;
}) {
  const slow = isSlow(x);
  const svgRef = useRef<SVGSVGElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  // Desenho na largura real do cartão: texto e altura não incham em telas largas.
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [hover, setHover] = useState<number | null>(null);
  const ms = useMemo(() => milestones(x), [x]);

  // Sem nenhuma dose: mostra a simulação de uma dose tomada agora.
  const sim = doses.length === 0;
  const used = useMemo<DosePoint[]>(
    () => (sim ? [{ at: now, projected: true }] : doses),
    [sim, doses, now],
  );

  const view = useMemo(() => {
    if (slow) {
      const days = Math.min(
        90,
        Math.max(7, Math.ceil((x.stores?.daysToSteady ?? ms.clearH / 24 / 2) * 1.6)),
      );
      // Uso diário: em vez do serrilhado dose a dose, a média de cada dia (linha) e a oscilação do dia (faixa).
      const raw = dailyBuildUp(x, days + 1);
      const pts = Array.from({ length: days + 1 }, (_, d) => {
        const inDay = raw.filter((p) => p.day >= d && p.day < d + 1);
        const vals = (inDay.length ? inDay : [raw[raw.length - 1]]).map((p) => p.level);
        return {
          day: d,
          level: vals.reduce((a, b) => a + b, 0) / vals.length,
          lo: Math.min(...vals),
          hi: Math.max(...vals),
        };
      });
      return { kind: "days" as const, days, pts };
    }
    const first = Math.min(...used.map((d) => d.at));
    const last = Math.max(...used.map((d) => d.at));
    const span = Math.min(ms.clearH, 48, Math.max(x.effectH * 1.35, ms.peakH * 3, 6));
    const from = Math.min(first, now) - 3_600_000;
    const to = Math.max(last + span * 3_600_000, now + 2 * 3_600_000);
    const pts = curve(x, used, from, to, 300);
    return { kind: "hours" as const, from, to, pts };
  }, [slow, x, used, now, ms]);

  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;

  const yMax = useMemo(() => {
    if (view.kind === "days") return 1.15;
    return Math.max(1.1, ...view.pts.map((p) => p.conc)) * 1.06;
  }, [view]);
  const xAt = (i: number, n: number) => PAD.l + (plotW * i) / (n - 1);
  const yAt = (v: number) => PAD.t + plotH * (1 - Math.min(v, yMax) / yMax);

  const series =
    view.kind === "hours"
      ? view.pts.map((p) => ({ label: dayHhmm(p.t), conc: p.conc, effect: p.effect, t: p.t }))
      : view.pts.map((p) => ({
          label: `dia ${p.day.toFixed(1)}`,
          conc: p.level,
          effect: Math.min(1, p.level),
          t: p.day,
          lo: p.lo,
          hi: p.hi,
        }));
  const n = series.length;
  const line = (key: "conc" | "effect") =>
    series
      .map((p, i) => `${i ? "L" : "M"}${xAt(i, n).toFixed(1)},${yAt(p[key]).toFixed(1)}`)
      .join(" ");
  const area = `${line("effect")} L${xAt(n - 1, n).toFixed(1)},${yAt(0)} L${xAt(0, n).toFixed(1)},${yAt(0)} Z`;
  const band =
    view.kind === "days"
      ? series
          .map(
            (p, i) =>
              `${i ? "L" : "M"}${xAt(i, n).toFixed(1)},${yAt((p as { hi?: number }).hi ?? p.conc).toFixed(1)}`,
          )
          .join(" ") +
        " " +
        series
          .map((p, i) => ({ p, i }))
          .reverse()
          .map(
            ({ p, i }) =>
              `L${xAt(i, n).toFixed(1)},${yAt((p as { lo?: number }).lo ?? p.conc).toFixed(1)}`,
          )
          .join(" ") +
        " Z"
      : "";

  // Marcas do eixo X.
  const ticks: Array<{ i: number; text: string }> = [];
  if (view.kind === "hours") {
    const totalH = (view.to - view.from) / 3_600_000;
    const step = totalH > 36 ? 6 : totalH > 18 ? 3 : totalH > 8 ? 2 : 1;
    const startHour = Math.ceil(view.from / 3_600_000 / step) * step;
    for (let h = startHour; h * 3_600_000 <= view.to; h += step) {
      const i = Math.round(((h * 3_600_000 - view.from) / (view.to - view.from)) * (n - 1));
      ticks.push({ i, text: hhmm(h * 3_600_000) });
    }
  } else {
    const step = view.days > 40 ? 14 : view.days > 20 ? 7 : view.days > 10 ? 2 : 1;
    for (let d = 0; d <= view.days; d += step)
      ticks.push({
        i: Math.round((d / view.days) * (n - 1)),
        text: d === 0 ? "início" : `${d} dias`,
      });
  }

  const idx = (clientX: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return null;
    const px = ((clientX - r.left) / r.width) * W;
    return Math.max(0, Math.min(n - 1, Math.round(((px - PAD.l) / plotW) * (n - 1))));
  };
  const nowIdx =
    view.kind === "hours"
      ? Math.round(((now - view.from) / (view.to - view.from)) * (n - 1))
      : null;
  const at = hover ?? (nowIdx !== null ? Math.max(0, Math.min(n - 1, nowIdx)) : 0);
  const cur = series[at];
  const stage =
    view.kind === "hours"
      ? stageOf(x, used, view.kind === "hours" ? (hover !== null ? view.pts[at].t : now) : now)
      : null;

  const cards =
    view.kind === "hours"
      ? [
          ["Começa a agir", fmtDuration(ms.onsetH)],
          ["Pico no sangue", fmtDuration(ms.peakH)],
          ["Efeito dura até", fmtDuration(ms.effectEndH)],
          ["Sai do sangue", fmtDuration(ms.clearH)],
        ]
      : [
          ["Nível estável", x.stores ? `${x.stores.daysToSteady} dias` : fmtDuration(ms.clearH)],
          ["Meia-vida", fmtDuration(x.halfLifeH)],
          ["Pico (1 dose)", fmtDuration(ms.peakH)],
          ["Some após parar", fmtDuration(ms.clearH)],
        ];

  return (
    <div className="min-w-0">
      <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
        {cards.map(([k, v]) => (
          <div key={k} className="bg-card px-2 py-1">
            <p className="truncate text-[10.5px] font-semibold text-muted-foreground">{k}</p>
            <p className="text-[13px] font-extrabold tabular-nums">{v}</p>
          </div>
        ))}
      </div>

      <div ref={boxRef} className="mt-2">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          className="block h-auto max-w-full touch-pan-y select-none"
          role="img"
          aria-label={`Gráfico de concentração e efeito de ${x.label} ao longo do tempo`}
          onPointerMove={(e) => setHover(idx(e.clientX))}
          onPointerDown={(e) => setHover(idx(e.clientX))}
          onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
        >
          <defs>
            <linearGradient id={`kc-${x.key}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#10b981" stopOpacity=".22" />
              <stop offset="1" stopColor="#10b981" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.25, 0.5, 0.75, 1].map((g) => (
            <g key={g}>
              <line
                x1={PAD.l}
                x2={W - PAD.r}
                y1={yAt(g)}
                y2={yAt(g)}
                stroke="currentColor"
                strokeOpacity=".1"
              />
              <text
                x={PAD.l - 6}
                y={yAt(g) + 3}
                textAnchor="end"
                fontSize="10"
                fill="var(--muted-foreground)"
              >
                {pct(g)}
              </text>
            </g>
          ))}
          {ticks.map((t) => (
            <text
              key={t.i}
              x={xAt(t.i, n)}
              y={H - 6}
              textAnchor="middle"
              fontSize="10"
              fill="currentColor"
              opacity=".6"
            >
              {t.text}
            </text>
          ))}
          {view.kind === "hours" && <path d={area} fill={`url(#kc-${x.key})`} />}
          {view.kind === "days" && <path d={band} fill={accent} fillOpacity=".14" />}
          <path
            d={line("conc")}
            fill="none"
            stroke={accent}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {view.kind === "hours" &&
            used.map((d, k) => {
              const i = Math.round(((d.at - view.from) / (view.to - view.from)) * (n - 1));
              if (i < 0 || i > n - 1) return null;
              return (
                <g key={k}>
                  <line
                    x1={xAt(i, n)}
                    x2={xAt(i, n)}
                    y1={PAD.t}
                    y2={yAt(0)}
                    stroke={accent}
                    strokeOpacity=".5"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={xAt(i, n)}
                    cy={yAt(0)}
                    r="5"
                    fill={d.projected ? "transparent" : accent}
                    stroke={accent}
                    strokeWidth="2"
                  />
                </g>
              );
            })}
          {nowIdx !== null && nowIdx >= 0 && nowIdx <= n - 1 && (
            <g>
              <line
                x1={xAt(nowIdx, n)}
                x2={xAt(nowIdx, n)}
                y1={PAD.t}
                y2={yAt(0)}
                stroke="#38bdf8"
                strokeWidth="1.5"
              />
              <text
                x={xAt(nowIdx, n) + 4}
                y={PAD.t + 9}
                fontSize="10"
                fontWeight="700"
                fill={ink("#38bdf8")}
              >
                agora
              </text>
            </g>
          )}
          {view.kind === "days" && x.stores && (
            <g>
              <line
                x1={xAt(Math.round((x.stores.daysToSteady / view.days) * (n - 1)), n)}
                x2={xAt(Math.round((x.stores.daysToSteady / view.days) * (n - 1)), n)}
                y1={PAD.t}
                y2={yAt(0)}
                stroke="#10b981"
                strokeDasharray="4 3"
              />
              <text
                x={xAt(Math.round((x.stores.daysToSteady / view.days) * (n - 1)), n) + 4}
                y={PAD.t + 9}
                fontSize="10"
                fontWeight="700"
                fill={ink("#10b981")}
              >
                estável
              </text>
            </g>
          )}
          <g>
            <line
              x1={xAt(at, n)}
              x2={xAt(at, n)}
              y1={PAD.t}
              y2={yAt(0)}
              stroke="currentColor"
              strokeOpacity=".45"
            />
            <circle
              cx={xAt(at, n)}
              cy={yAt(cur.conc)}
              r="4.5"
              fill={accent}
              stroke="#fff"
              strokeWidth="1.5"
            />
            <circle
              display={view.kind === "days" ? "none" : undefined}
              cx={xAt(at, n)}
              cy={yAt(cur.effect)}
              r="4"
              fill="#10b981"
              stroke="#fff"
              strokeWidth="1.5"
            />
          </g>
        </svg>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-1 pt-1 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <i className="inline-block h-0.5 w-4" style={{ background: accent }} />{" "}
            {view.kind === "days" ? "Nível no corpo (média do dia)" : "No sangue"}
          </span>
          {view.kind === "days" ? (
            <span className="inline-flex items-center gap-1">
              <i className="inline-block h-2.5 w-4" style={{ background: accent, opacity: 0.25 }} />{" "}
              Oscilação ao longo do dia
            </span>
          ) : (
            <>
              <span className="inline-flex items-center gap-1">
                <i className="inline-block size-2.5 bg-emerald-500/40" /> Efeito esperado
              </span>
              <span className="inline-flex items-center gap-1">
                <i className="inline-block size-2.5 rounded-full" style={{ background: accent }} />{" "}
                {doseLabel} tomada
              </span>
              <span className="inline-flex items-center gap-1">
                <i
                  className="inline-block size-2.5 rounded-full border-2"
                  style={{ borderColor: accent }}
                />{" "}
                prevista
              </span>
            </>
          )}
        </div>
      </div>

      <p
        className="mt-1.5 flex flex-wrap items-baseline gap-x-4 gap-y-0.5 border-l-2 bg-muted/30 px-2.5 py-1 text-xs"
        style={{ borderColor: accent }}
        aria-live="polite"
      >
        <span className="text-muted-foreground">
          {view.kind === "hours" ? (hover !== null ? "Instante" : "Agora") : "Dia"}{" "}
          <strong className="text-foreground tabular-nums">
            {view.kind === "days" ? `${Math.round(Number(cur.t))}` : cur.label}
          </strong>
        </span>
        <span className="text-muted-foreground">
          {view.kind === "days" ? "Nível" : "No sangue"}{" "}
          <strong className="tabular-nums" style={{ color: ink(accent) }}>
            {pct(cur.conc)}
          </strong>
        </span>
        {view.kind === "hours" && (
          <span className="text-muted-foreground">
            Efeito{" "}
            <strong className="tabular-nums text-emerald-600 dark:text-emerald-300">
              {pct(cur.effect)}
            </strong>
          </span>
        )}
        <span className="text-[10.5px] text-muted-foreground">
          Passe o mouse ou toque no gráfico
        </span>
      </p>
      {stage && (
        <p className={`mt-1.5 text-xs font-semibold ${tone[stage.tone]}`}>
          {sim ? "Simulação de uma dose tomada agora. " : ""}
          {stage.label}.
        </p>
      )}
      {view.kind === "days" && (
        <p className="mt-1.5 text-xs text-muted-foreground">
          Simulação de uso diário, sem pular doses.{" "}
          {x.stores?.note ?? "O nível sobe aos poucos até estabilizar."}
        </p>
      )}
      <details className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
        <summary className="cursor-pointer font-semibold text-foreground/80">
          Como ler e limites da estimativa
        </summary>
        <p className="mt-1">{x.note}</p>
        <p className="mt-1">
          Estimativa com valores médios de bula e literatura para adultos. O tempo real muda com
          idade, peso, fígado, rins, comida e a forma do produto. Não é exame nem orientação médica;
          siga a receita.
        </p>
      </details>
    </div>
  );
}

/** Usado pelos cartões de resumo de fora do gráfico. */
export function levelNow(x: Compound, doses: DosePoint[], now: number) {
  return levelAt(x, doses, now);
}
