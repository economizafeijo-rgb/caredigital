import { useMemo } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

/** Como o cliente se sentiu ao acordar. Guardado no começo das observações: "Ao acordar: <rótulo>". */
export const WAKE_FEELINGS = [
  { key: "Muito descansado", emoji: "😄", color: "#10b981", score: 5 },
  { key: "Descansado", emoji: "🙂", color: "#22c55e", score: 4 },
  { key: "Normal", emoji: "😐", color: "#38bdf8", score: 3 },
  { key: "Cansado", emoji: "🥱", color: "#f59e0b", score: 2 },
  { key: "Exausto", emoji: "😫", color: "#f97316", score: 1 },
  { key: "Com dor de cabeça", emoji: "🤕", color: "#ef4444", score: 1 },
] as const;
export type WakeFeeling = (typeof WAKE_FEELINGS)[number]["key"];

const PREFIX = /^Ao acordar: ([^·]+?)(?: · |$)/;
export function readFeeling(notes: string | null | undefined) {
  const m = notes?.match(PREFIX);
  return WAKE_FEELINGS.find((f) => f.key === m?.[1]?.trim()) ?? null;
}
export function stripFeeling(notes: string | null | undefined) {
  return (notes ?? "").replace(PREFIX, "").trim();
}
export function withFeeling(feeling: WakeFeeling | null, notes: string) {
  const rest = notes.trim();
  if (!feeling) return rest || null;
  return rest ? `Ao acordar: ${feeling} · ${rest}` : `Ao acordar: ${feeling}`;
}

/** Cartões para escolher como acordou. */
export function WakeFeelingCards({
  value,
  onChange,
}: {
  value: WakeFeeling | null;
  onChange: (v: WakeFeeling | null) => void;
}) {
  return (
    <fieldset>
      <legend className="text-[11px] font-semibold text-muted-foreground">
        Como você acordou?
      </legend>
      <div className="mt-1 grid grid-cols-3 gap-1.5">
        {WAKE_FEELINGS.map((f) => {
          const on = value === f.key;
          return (
            <button
              key={f.key}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? null : f.key)}
              className={`flex h-9 items-center gap-1.5 border px-2 text-left text-[11px] font-semibold leading-tight transition-colors duration-150 active:scale-[.97] ${on ? "text-foreground" : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"}`}
              style={
                on
                  ? {
                      borderColor: f.color,
                      background: `color-mix(in srgb, ${f.color} 14%, transparent)`,
                    }
                  : undefined
              }
            >
              <span className="text-base leading-none" aria-hidden="true">
                {f.emoji}
              </span>
              <span className="min-w-0 truncate">
                {f.key === "Com dor de cabeça" ? "Dor de cabeça" : f.key}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

type Log = {
  sleep_date: string;
  bed_at: string;
  wake_at: string;
  awakenings: number;
  notes: string | null;
};
const hm = (h: number) => `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;

/** Horas dormidas x acordado por dia, e o catálogo de como acordou. */
export function SleepWakePanel({ logs, range }: { logs: Log[]; range: number }) {
  const rows = useMemo(() => {
    const byDay = new Map(logs.map((l) => [l.sleep_date, l]));
    const end = Date.now();
    return Array.from({ length: range }, (_, i) => {
      const key = new Date(end - (range - 1 - i) * 86_400_000 - 5 * 3_600_000)
        .toISOString()
        .slice(0, 10);
      const l = byDay.get(key);
      const sleep = l ? Math.max(0, (Date.parse(l.wake_at) - Date.parse(l.bed_at)) / 3_600_000) : 0;
      const f = l ? readFeeling(l.notes) : null;
      return {
        day: key.slice(8, 10) + "/" + key.slice(5, 7),
        dormido: l ? +sleep.toFixed(2) : 0,
        acordado: l ? +Math.max(0, 24 - sleep).toFixed(2) : 0,
        despertares: l?.awakenings ?? 0,
        feeling: f,
        has: !!l,
      };
    });
  }, [logs, range]);
  const done = rows.filter((r) => r.has);
  const avgSleep = done.length ? done.reduce((a, r) => a + r.dormido, 0) / done.length : 0;
  const counts = WAKE_FEELINGS.map((f) => ({
    ...f,
    n: logs.filter((l) => readFeeling(l.notes)?.key === f.key).length,
  })).filter((f) => f.n > 0);
  const totalFelt = counts.reduce((a, f) => a + f.n, 0);
  const rested = counts.filter((f) => f.score >= 4).reduce((a, f) => a + f.n, 0);

  return (
    <section
      className="border border-border bg-card p-3.5 shadow-card"
      aria-label="Sono e tempo acordado"
    >
      <h3 className="text-sm font-bold">Horas dormidas e tempo acordado</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {done.length
          ? `Média de ${hm(avgSleep)} de sono e ${hm(24 - avgSleep)} acordado por dia nos últimos ${range} dias.`
          : "Registre suas noites para ver o equilíbrio entre sono e tempo acordado."}
      </p>
      <div className="mt-2 h-52">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 6, right: 4, left: -18, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.08} />
            <XAxis
              dataKey="day"
              tick={{ fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
            />
            <YAxis
              domain={[0, 24]}
              ticks={[0, 6, 12, 18, 24]}
              tick={{ fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              unit="h"
            />
            <ReferenceLine y={8} stroke="#6366f1" strokeDasharray="4 4" />
            <Tooltip
              isAnimationActive={false}
              cursor={{ fill: "currentColor", fillOpacity: 0.05 }}
              content={({ active, payload }) => {
                const r = active ? (payload?.[0]?.payload as (typeof rows)[number]) : null;
                if (!r) return null;
                return (
                  <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-md">
                    <p className="font-bold">{r.day}</p>
                    {r.has ? (
                      <>
                        <p>
                          Dormiu {hm(r.dormido)} · acordado {hm(r.acordado)}
                        </p>
                        <p>
                          {r.despertares} {r.despertares === 1 ? "despertar" : "despertares"} na
                          noite
                        </p>
                        {r.feeling && (
                          <p>
                            Ao acordar: {r.feeling.emoji} {r.feeling.key}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-muted-foreground">Sem registro</p>
                    )}
                  </div>
                );
              }}
            />
            <Bar dataKey="dormido" stackId="d" fill="#6366f1" name="Dormido" />
            <Bar
              dataKey="acordado"
              stackId="d"
              fill="#fbbf24"
              fillOpacity={0.45}
              radius={[4, 4, 0, 0]}
              name="Acordado"
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2 rounded-sm bg-indigo-500" /> Dormido
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2 rounded-sm bg-amber-400/60" /> Acordado
        </span>
        <span>Linha tracejada: meta de 8h</span>
      </p>

      <div className="mt-3 border-t border-border pt-3">
        <p className="text-xs font-bold">Como você tem acordado</p>
        {totalFelt ? (
          <>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Acordou descansado em {rested} de {totalFelt}{" "}
              {totalFelt === 1 ? "registro" : "registros"} ({Math.round((rested / totalFelt) * 100)}
              %).
              {rested / totalFelt < 0.5 &&
                " Mais da metade das manhãs foram de cansaço: vale rever horário de dormir, cafeína e telas à noite."}
            </p>
            <ul className="mt-2 grid gap-1.5">
              {counts.map((f) => (
                <li
                  key={f.key}
                  className="grid grid-cols-[9.5rem_minmax(0,1fr)_2rem] items-center gap-2 text-xs"
                >
                  <span className="truncate">
                    {f.emoji} {f.key}
                  </span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <i
                      className="block h-full rounded-full"
                      style={{ width: `${(f.n / totalFelt) * 100}%`, background: f.color }}
                    />
                  </span>
                  <span className="text-right tabular-nums">{f.n}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-0.5 text-xs text-muted-foreground">
            Ao registrar a noite, escolha um dos cartões de como acordou. Eles aparecem aqui.
          </p>
        )}
      </div>
    </section>
  );
}
