import { stageAt, stageWindows } from "@/lib/metabolic-curves";

const TZ = "America/Rio_Branco";
const hhmm = (t: number) =>
  new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(t);

const TONE = {
  ok: "#10b981",
  warn: "#f59e0b",
  danger: "#ef4444",
} as const;

/** Estágios do efeito do álcool com o horário estimado de cada um (começa, termina, agora). */
export function AlcoholStages({
  series,
  now,
}: {
  series: { t: number; v: number }[];
  now: number;
}) {
  const wins = stageWindows(series).filter((w) => w.enter !== null);
  if (!wins.length) return null;
  const nowV = [...series].reverse().find((p) => p.t <= now)?.v ?? 0;
  const current = stageAt(nowV);
  const end = series.find((p) => p.t >= now && p.v < 0.02);
  return (
    <section aria-label="Estágios do efeito do álcool" className="mt-3">
      <h4 className="text-xs font-bold">Efeito no organismo, por estágio</h4>
      <p className="text-[11px] text-muted-foreground">
        {current ? `Agora: ${current.label.toLowerCase()}.` : "Agora: sem efeito estimado."}{" "}
        {end ? `Volta a zero por volta das ${hhmm(end.t)}.` : ""}
      </p>
      <ol className="mt-1.5 grid gap-1.5">
        {wins.map((w) => {
          const here = current?.key === w.key;
          const past = w.leave !== null && w.leave < now && !w.openEnded;
          const future = w.enter !== null && w.enter > now;
          return (
            <li
              key={w.key}
              aria-current={here ? "step" : undefined}
              className={`border p-2 ${here ? "border-foreground bg-muted/60" : "border-border"} ${past ? "opacity-60" : ""}`}
              style={{ borderLeft: `4px solid ${TONE[w.tone]}` }}
            >
              <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs font-bold">
                <span>
                  {w.label}
                  {here ? " · agora" : ""}
                </span>
                <span className="font-mono text-[11px] font-semibold tabular-nums text-muted-foreground">
                  {hhmm(w.enter!)} às {hhmm(w.leave!)}
                  {future ? " (previsto)" : ""}
                </span>
              </p>
              <p className="text-[11px] leading-snug text-muted-foreground">
                {w.symptoms}{" "}
                <span className="tabular-nums">
                  ({String(w.from).replace(".", ",")}
                  {Number.isFinite(w.to) ? `–${String(w.to).replace(".", ",")}` : "+"} g/L)
                </span>
              </p>
            </li>
          );
        })}
      </ol>
      <p className="mt-1 text-[10.5px] text-muted-foreground">
        Estimativa. Tolerância, peso, comida e remédios mudam muito os sintomas e os horários.
      </p>
    </section>
  );
}
