import { useEffect, useRef, useState } from "react";
import { segMinutes, type SleepSegment } from "@/lib/sleep-segments";

export type TimelineDay = {
  day: string;
  log?: { bed_at: string; wake_at: string };
  segs: SleepSegment[];
  night: number;
  total: number;
  score: number | null;
};

export const SLEEP_COLORS = { night: "#6366f1", back: "#a78bfa", nap: "#f59e0b" } as const;
const ACRE = "-05:00";
const H = 3_600_000;
const tz = "America/Rio_Branco";
const clock = (ms: number) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(
    new Date(ms),
  );
const hm = (h: number) => `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;
const short = (key: string) => key.slice(8, 10) + "/" + key.slice(5, 7);
const prevKey = (key: string) =>
  new Date(Date.parse(key + "T12:00:00Z") - 86_400_000).toISOString().slice(0, 10);

/**
 * Linha do tempo do sono: cada coluna é um dia, de 18h da véspera a 18h do dia.
 * Mostra quando dormiu, quando voltou a dormir e os cochilos; o total fica embaixo.
 */
export function SleepTimeline({
  days,
  selected,
  onSelect,
  scoreLabel,
}: {
  days: TimelineDay[];
  selected: string | null;
  /** piece: "night" ou o id do registro clicado (volta a dormir / cochilo). */
  onSelect: (day: string, piece?: string) => void;
  scoreLabel: (s: number) => string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => setNote(null), 2600);
    return () => window.clearTimeout(t);
  }, [note]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const small = w < 480; // celular: gráfico mais alto e letras maiores
  const left = small ? 30 : 34,
    top = 6,
    plotH = small ? 176 : 132,
    bottom = 34,
    height = top + plotH + bottom;
  const plotW = w - left - 4;
  // Poucos dias: colunas com largura máxima, alinhadas à direita (o dia mais recente fica no canto).
  const col = Math.min(64, plotW / Math.max(1, days.length));
  const x0 = left + plotW - col * days.length;
  const barW = Math.max(5, Math.min(20, col * 0.56));
  const y = (h: number) => top + (h / 24) * plotH; // h = horas desde 18h da véspera
  const showTotals = col >= 30;
  const labelEvery = Math.max(1, Math.ceil((small ? 38 : 34) / col));
  const ticks = [0, 6, 12, 18, 24];
  const tickName = (t: number) => `${String((18 + t) % 24).padStart(2, "0")}h`;

  const pieces = (d: TimelineDay) => {
    const origin = Date.parse(prevKey(d.day) + "T18:00:00" + ACRE);
    const span = (a: number, b: number) => [
      Math.max(0, (a - origin) / H),
      Math.min(24, (b - origin) / H),
    ];
    const out: { id: string; kind: "night" | "back" | "nap"; a: number; b: number }[] = [];
    if (d.log) {
      const [a, b] = span(Date.parse(d.log.bed_at), Date.parse(d.log.wake_at));
      if (b > a) out.push({ id: "night", kind: "night", a, b });
    }
    for (const s of d.segs) {
      const [a, b] = span(Date.parse(s.start_at), Date.parse(s.end_at));
      if (b > a) out.push({ id: s.id, kind: s.kind, a, b });
    }
    return out;
  };

  const hd = hover !== null ? days[hover] : null;
  const tipLeft = hover !== null ? x0 + col * hover + col / 2 : 0;
  const pick = (d: TimelineDay) => {
    if (d.total > 0) {
      setNote(null);
      onSelect(d.day);
    } else setNote(`Sem registro de sono em ${short(d.day)}.`);
  };

  return (
    <div ref={box} className="relative select-none">
      <svg
        width={w}
        height={height}
        role="img"
        aria-label="Linha do tempo do sono por dia: noite, volta a dormir e cochilos"
        onPointerLeave={() => setHover(null)}
      >
        {/* janela noturna de referência 22h–06h */}
        <rect
          x={left}
          y={y(4)}
          width={plotW}
          height={y(12) - y(4)}
          className="fill-indigo-500/[.06]"
        />
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={left}
              x2={left + plotW}
              y1={y(t)}
              y2={y(t)}
              stroke="currentColor"
              className={t === 6 ? "text-border" : "text-border/60"}
              strokeDasharray={t === 6 ? undefined : "2 5"}
            />
            <text
              x={left - 6}
              y={y(t) + 3.5}
              textAnchor="end"
              fontSize={small ? 11.5 : 10.5}
              className="fill-muted-foreground tabular-nums"
            >
              {tickName(t)}
            </text>
          </g>
        ))}
        {days.length > 0 && x0 > left + 120 && (
          <text
            x={left + (x0 - left) / 2}
            y={top + plotH / 2}
            textAnchor="middle"
            fontSize={11}
            className="fill-muted-foreground"
          >
            Registros a partir de {short(days[0].day)}
          </text>
        )}
        {days.map((d, i) => {
          const cx = x0 + col * i + col / 2;
          const has = d.total > 0;
          const isSel = selected === d.day;
          const dim = selected && !isSel ? 0.55 : 1;
          return (
            <g key={d.day}>
              {(hover === i || isSel) && (
                <rect
                  x={x0 + col * i + 1}
                  y={top}
                  width={col - 2}
                  height={plotH}
                  className={isSel ? "fill-indigo-500/[.12]" : "fill-foreground/[.05]"}
                />
              )}

              {showTotals && has && (
                <text
                  x={cx}
                  y={top + plotH + 14}
                  textAnchor={i === days.length - 1 && small ? "end" : "middle"}
                  fontSize={10.5}
                  fontWeight={700}
                  fill={d.total >= 7 ? "#10b981" : d.total >= 5 ? "#f59e0b" : "#f43f5e"}
                  className="tabular-nums"
                >
                  {hm(d.total)}
                </text>
              )}
              {(days.length - 1 - i) % labelEvery === 0 && (
                <text
                  x={i === days.length - 1 && small ? w - 1 : cx}
                  y={top + plotH + (showTotals ? 29 : 18)}
                  textAnchor={i === days.length - 1 && small ? "end" : "middle"}
                  fontSize={10.5}
                  className={isSel ? "fill-foreground font-bold" : "fill-muted-foreground"}
                  textDecoration={has ? "underline" : undefined}
                >
                  {short(d.day)}
                </text>
              )}
              <rect
                x={x0 + col * i}
                y={top}
                width={col}
                height={plotH + bottom}
                fill="transparent"
                style={{ cursor: "pointer" }}
                role="button"
                aria-label={`${short(d.day)}: ${has ? `${hm(d.total)} de sono` : "sem registro"}`}
                onPointerEnter={() => setHover(i)}
                onPointerMove={() => hover !== i && setHover(i)}
                onClick={() => pick(d)}
              />
              {pieces(d).map((p) => (
                <rect
                  key={p.id}
                  x={cx - barW / 2 - 2}
                  y={y(p.a) - 1}
                  width={barW + 4}
                  height={Math.max(5, y(p.b) - y(p.a) + 2)}
                  rx={Math.min(5, barW / 2 + 2)}
                  fill={SLEEP_COLORS[p.kind]}
                  className="nv-sleep-grow transition-[filter] hover:brightness-125"
                  fillOpacity={dim}
                  stroke="var(--card, #fff)"
                  strokeWidth={p.kind === "night" ? 2 : 3}
                  style={{ cursor: "pointer", animationDelay: `${i * 40}ms` }}
                  role="button"
                  aria-label={`${short(d.day)}: ${p.kind === "night" ? "noite" : p.kind === "back" ? "voltou a dormir" : "cochilo"}`}
                  onPointerEnter={() => setHover(i)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setNote(null);
                    onSelect(d.day, p.id);
                  }}
                />
              ))}
            </g>
          );
        })}
      </svg>

      {hd && hd.total > 0 && (
        <div
          className="pointer-events-none absolute top-1 z-10 w-64 rounded-xl border border-border bg-card/95 px-3 py-2 text-xs shadow-pop backdrop-blur"
          style={{
            left: Math.min(Math.max(0, tipLeft - 128), w - 256),
          }}
        >
          <p className="flex items-baseline justify-between gap-2">
            <strong className="text-sm">{short(hd.day)}</strong>
            {hd.score !== null && (
              <span className="text-muted-foreground">
                Nota <strong className="text-foreground">{hd.score}</strong> ·{" "}
                {scoreLabel(hd.score)}
              </span>
            )}
          </p>
          {hd.log && (
            <Row color={SLEEP_COLORS.night} label="Noite">
              {clock(Date.parse(hd.log.bed_at))}–{clock(Date.parse(hd.log.wake_at))}
            </Row>
          )}
          {hd.segs
            .slice()
            .sort((a, b) => a.start_at.localeCompare(b.start_at))
            .map((s) => (
              <Row
                key={s.id}
                color={SLEEP_COLORS[s.kind]}
                label={s.kind === "back" ? "Voltou a dormir" : "Cochilo"}
              >
                {clock(Date.parse(s.start_at))}–{clock(Date.parse(s.end_at))} ·{" "}
                {hm(segMinutes(s) / 60)}
              </Row>
            ))}
          <p className="mt-1.5 flex justify-between border-t border-border pt-1.5">
            <span className="text-muted-foreground">Sono da noite</span>
            <strong className="tabular-nums">{hm(hd.night)}</strong>
          </p>
          {hd.total > hd.night && (
            <p className="flex justify-between">
              <span className="text-muted-foreground">Total em 24 h</span>
              <strong className="tabular-nums">{hm(hd.total)}</strong>
            </p>
          )}
          <p className="mt-1 text-[10px] text-muted-foreground">
            Clique numa barra para ver os detalhes
          </p>
        </div>
      )}
      <p
        role="status"
        aria-live="polite"
        className={`pointer-events-none absolute bottom-0 right-1 text-[11px] text-muted-foreground transition-opacity ${note ? "opacity-100" : "opacity-0"}`}
      >
        {note}
      </p>
    </div>
  );
}

function Row({
  color,
  label,
  children,
}: {
  color: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <p className="mt-1 flex items-center gap-1.5">
      <i className="size-2.5 shrink-0 rounded-sm" style={{ background: color }} />
      <span className="text-muted-foreground">{label}</span>
      <span className="ml-auto tabular-nums">{children}</span>
    </p>
  );
}
