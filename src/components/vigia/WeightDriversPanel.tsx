import { ink } from "@/lib/ink";
import { useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Equal } from "lucide-react";
import { acreAddDays, acreDateKey } from "@/lib/acre-time";
import { buildDays } from "@/lib/day-metrics";
import { loadPeriodRaw, resolveTargets, type PeriodData } from "@/lib/period-data";
import { analyzeWeight, type Habit } from "@/lib/weight-drivers";
import { useWeightGoalVersion } from "@/lib/weight-goal";
import { kgText } from "@/lib/weight-format";

const amount = (h: Habit, v: number | null) =>
  v === null
    ? "sem registro"
    : h.unit === "%"
      ? `${kgText(v, 0)}%`
      : `${kgText(v, h.decimals ?? 0)} ${h.unit}`;

/** Para que lado o hábito empurrou o peso: "up", "down" ou "same" (mudou pouco ou falta dado). */
function side(h: Habit): "up" | "down" | "same" {
  if (h.before === null || h.after === null) return "same";
  const diff = h.after - h.before;
  const enough =
    h.unit === "por dia"
      ? Math.abs(diff) >= 0.3
      : Math.abs(diff) >= Math.max(0.01, Math.abs(h.before) * 0.15);
  return !enough ? "same" : Math.sign(diff) === h.weightEffect ? "up" : "down";
}

const TONE = {
  up: { icon: ArrowUpRight, color: "#f97316", text: "tende a subir o peso" },
  down: { icon: ArrowDownRight, color: "#10b981", text: "tende a baixar o peso" },
  same: { icon: Equal, color: "#94a3b8", text: "mudou pouco" },
};

/** Compara as duas últimas quinzenas de hábitos com a variação do peso. */
export function WeightDriversPanel({
  patientId,
  ownerId,
  revision = 0,
}: {
  patientId: string;
  ownerId: string;
  revision?: number;
}) {
  const [data, setData] = useState<PeriodData | null>(null);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const goalVersion = useWeightGoalVersion();
  const today = acreDateKey();
  const from = acreAddDays(today, -27);

  useEffect(() => {
    let active = true;
    loadPeriodRaw(patientId, ownerId, from, today).then(
      (d) => {
        if (!active) return;
        setData(d);
        setFailed(false);
      },
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [patientId, ownerId, from, today, revision, goalVersion]);

  const result = useMemo(() => {
    if (!data) return null;
    const targets = resolveTargets(data.prefs, null);
    const days = buildDays(data.raw, from, today, { targets, nowMs: Date.now() });
    return analyzeWeight(days, data.raw.weights, targets.kcal);
  }, [data, from, today]);

  const habits = (result?.habits ?? []).filter((h) => h.before !== null || h.after !== null);
  const order = { up: 0, down: 1, same: 2 };
  const sorted = [...habits].sort((a, b) => order[side(a)] - order[side(b)]);
  const focus = sorted.find((h) => h.key === picked) ?? sorted[0];
  const tone = focus && TONE[side(focus)];
  const top = focus ? Math.max(focus.before ?? 0, focus.after ?? 0, 0.001) : 1;

  return (
    <section
      className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-card"
      aria-label="O que pode ter mexido no peso"
    >
      <h3 className="text-lg font-bold">O que pode ter mexido no peso</h3>
      <p className="text-[13px] text-muted-foreground">
        Seus hábitos da última quinzena, comparados com os da quinzena anterior.
      </p>
      {failed ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Não foi possível carregar seus hábitos agora. Verifique a conexão.
        </p>
      ) : !result ? (
        <div className="mt-3 h-40 animate-pulse rounded-xl bg-muted" />
      ) : !focus || !tone ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Registre refeições, água, sono e atividade por alguns dias para ver esta comparação.
        </p>
      ) : (
        <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div className="grid content-start gap-1.5 grid-cols-2">
            {sorted.map((h) => {
              const t = TONE[side(h)];
              return (
                <button
                  key={h.key}
                  type="button"
                  aria-current={h === focus}
                  onClick={() => setPicked(h.key)}
                  className={`flex min-h-11 items-center gap-2 !rounded-xl border px-3 py-2 text-left text-[13px] font-medium leading-tight transition ${h === focus ? "border-primary bg-primary/10" : "border-border hover:bg-muted"}`}
                >
                  <t.icon
                    size={17}
                    className="shrink-0"
                    style={{ color: ink(t.color) }}
                    aria-label={t.text}
                  />
                  {h.label}
                </button>
              );
            })}
          </div>
          <div key={focus.key} className="nv-swap-in flex flex-col rounded-2xl bg-muted/45 p-4">
            <p className="flex items-center gap-2 text-base font-bold">
              <tone.icon size={20} style={{ color: ink(tone.color) }} />
              {focus.label}
            </p>
            <div className="mt-3 grid gap-3">
              {(
                [
                  ["Quinzena anterior", focus.before, "#94a3b8"],
                  ["Última quinzena", focus.after, tone.color],
                ] as const
              ).map(([name, v, color]) => (
                <div key={name}>
                  <p className="flex justify-between text-[13px]">
                    <span className="text-muted-foreground">{name}</span>
                    <b className="tabular-nums">{amount(focus, v)}</b>
                  </p>
                  <div className="mt-1 h-3 rounded-full bg-background">
                    <i
                      className="nv-grow-x block h-full rounded-full"
                      style={{ width: `${((v ?? 0) / top) * 100}%`, background: color }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-sm">
              {focus.before === null || focus.after === null
                ? "Falta registro em uma das quinzenas para comparar."
                : side(focus) === "same"
                  ? "Mudou pouco entre as duas quinzenas, então dificilmente explica a variação."
                  : `Essa mudança ${tone.text}.`}
            </p>
            {result.balance && (focus.key === "kcal" || focus === sorted[0]) && (
              <p className="mt-2 text-[13px] text-muted-foreground">
                Você come em média {kgText(result.balance.avgKcal, 0)} kcal por dia, com meta de{" "}
                {kgText(result.balance.target, 0)}. Mantido assim, equivale a cerca de{" "}
                <b className="text-foreground">
                  {kgText(Math.abs(result.balance.kgPerWeek), 2)} kg{" "}
                  {result.balance.kgPerWeek < 0 ? "a menos" : "a mais"} por semana
                </b>
                .
              </p>
            )}
            {result.drivers
              .filter((d) => d.tone === "info")
              .map((d) => (
                <p key={d.text} className="mt-2 text-[13px] text-muted-foreground">
                  {d.text}
                </p>
              ))}
          </div>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        São associações dos seus registros, não causa comprovada. Mudanças de poucos dias costumam
        ser água, intestino ou ciclo hormonal.
      </p>
    </section>
  );
}
