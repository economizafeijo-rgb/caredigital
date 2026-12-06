import { stageAt, stageWindows } from "@/lib/metabolic-curves";

const TZ = "America/Rio_Branco";
const hhmm = (t: number) =>
  new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(t);
const TONE = { ok: "#10b981", warn: "#f59e0b", danger: "#ef4444" } as const;

/** Estágios do álcool em linhas compactas: horário de entrada e saída; sintomas no estágio atual e ao abrir. */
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
  // Antes de o álcool chegar ao sangue, mostra os sintomas do próximo estágio previsto.
  const next =
    wins.find((w) => w.key !== current?.key && w.enter !== null && w.enter > now) ?? null;
  return (
    <section aria-label="Estágios do efeito do álcool" className="mt-2.5">
      <h4 className="mb-1 text-[11px] font-semibold text-muted-foreground">
        Estágios e horários estimados
      </h4>
      <ol className="divide-y divide-border border border-border text-xs">
        {wins.map((w) => {
          const here = current?.key === w.key;
          const past = w.leave !== null && w.leave < now && !w.openEnded;
          const future = w.enter !== null && w.enter > now;
          return (
            <li
              key={w.key}
              aria-current={here ? "step" : undefined}
              className={`px-2 py-1.5 ${here ? "bg-muted/70" : ""} ${past ? "opacity-55" : ""}`}
            >
              <div className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: TONE[w.tone] }}
                />
                <span className={`min-w-0 flex-1 truncate ${here ? "font-bold" : "font-medium"}`}>
                  {w.label}
                  {here ? " · agora" : future ? " · previsto" : ""}
                </span>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                  {hhmm(w.enter!)}–{hhmm(w.leave!)}
                </span>
              </div>
              {(here || (!current && next?.key === w.key)) && (
                <p className="mt-0.5 pl-4 text-[11px] leading-snug text-muted-foreground">
                  {w.symptoms}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      <details className="mt-1 text-[11px] text-muted-foreground">
        <summary className="cursor-pointer select-none font-medium">
          Sintomas de cada estágio
        </summary>
        <ul className="mt-1 grid gap-1">
          {wins.map((w) => (
            <li key={w.key}>
              <b className="text-foreground">{w.label}:</b> {w.symptoms}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
