import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useDialog } from "@/lib/dialog";
import {
  MAX_GOAL_KG,
  MIN_GOAL_KG,
  healthyWeightRange,
  parseGoalKg,
  saveWeightGoal,
} from "@/lib/weight-goal";
import { kgText } from "@/lib/weight-format";
import { bmiCategory, bmiOf } from "@/lib/weight-journey";
import { Sheet } from "./Sheet";
import { WeightRuler } from "./WeightRuler";

type Props = {
  patientId: string;
  ownerId: string;
  current: number | null;
  lastWeight: number | null;
  heightCm: number | null;
  adult: boolean;
  onClose: () => void;
};

/** Edita a meta de peso. Ao salvar, todo o sistema recarrega a partir do evento global. */
export function WeightGoalEditor({
  patientId,
  ownerId,
  current,
  lastWeight,
  heightCm,
  adult,
  onClose,
}: Props) {
  const dialog = useDialog();
  const range = adult ? healthyWeightRange(heightCm) : null;
  const start = current ?? lastWeight ?? 70;
  const [value, setValue] = useState(String(start).replace(".", ","));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const kg = parseGoalKg(value);
  const diff = kg !== null && lastWeight ? kg - lastWeight : null;
  const bmi = kg !== null && heightCm ? bmiOf(kg, heightCm) : null;

  async function persist(next: number | null) {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await saveWeightGoal(patientId, ownerId, next);
      dialog.notify(
        next === null ? "Meta de peso removida." : `Meta atualizada para ${kgText(next)} kg.`,
        "success",
      );
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar a meta.");
    } finally {
      setSaving(false);
    }
  }

  const ideas = [
    ...(lastWeight && (!range || lastWeight * 0.95 >= range.min)
      ? [{ kg: Math.round(lastWeight * 9.5) / 10, label: "5% a menos" }]
      : []),
    ...(range
      ? [
          { kg: range.max, label: "topo da faixa adequada" },
          { kg: Math.round(((range.min + range.max) / 2) * 10) / 10, label: "meio da faixa" },
        ]
      : []),
  ];

  return (
    <Sheet
      title="Meta de peso"
      subtitle={
        range
          ? `Faixa adequada na sua altura: ${kgText(range.min)} a ${kgText(range.max)} kg.`
          : undefined
      }
      onClose={onClose}
      footer={
        <>
          {current !== null && (
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                const ok = await dialog.confirm(
                  "Remover meta de peso?",
                  "Os gráficos e indicadores deixam de mostrar a linha da meta.",
                  true,
                  "Remover",
                );
                if (ok) void persist(null);
              }}
              className="mr-auto h-11 !rounded-xl px-3 text-sm font-semibold text-destructive hover:bg-destructive/10"
            >
              Remover meta
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              kg === null
                ? setError(`Informe um peso entre ${MIN_GOAL_KG} e ${MAX_GOAL_KG} kg.`)
                : void persist(kg)
            }
            className="inline-flex h-11 items-center gap-2 !rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {saving && <Loader2 size={16} className="animate-spin" />}
            Salvar meta
          </button>
        </>
      }
    >
      <WeightRuler
        label="Meta"
        unit="kg"
        value={value}
        onChange={(v) => {
          setValue(v);
          setError("");
        }}
        min={MIN_GOAL_KG}
        max={MAX_GOAL_KG}
        step={0.1}
        fallback={start}
        marks={lastWeight ? [{ at: lastWeight, label: "hoje", color: "#0d9488" }] : []}
      />
      <p className="mt-3 text-center text-sm">
        {diff !== null &&
          (Math.abs(diff) < 0.1
            ? "É o seu peso de hoje: uma meta de manutenção."
            : `${kgText(Math.abs(diff))} kg para ${diff < 0 ? "perder" : "ganhar"}.`)}{" "}
        {bmi && adult && (
          <span className="text-muted-foreground">
            IMC {kgText(bmi)}, {bmiCategory(bmi).label.toLowerCase()}.
          </span>
        )}
      </p>
      {range && kg !== null && kg < range.min && (
        <p className="mt-3 rounded-xl bg-amber-500/15 p-3 text-sm">
          Essa meta fica abaixo da faixa adequada. Converse com um profissional antes de segui-la.
        </p>
      )}
      {ideas.length > 0 && (
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {ideas.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => setValue(String(s.kg).replace(".", ","))}
              className="!rounded-xl border border-border p-3 text-left transition hover:bg-muted"
            >
              <b className="block text-base tabular-nums">{kgText(s.kg)} kg</b>
              <span className="text-xs text-muted-foreground">{s.label}</span>
            </button>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold text-destructive">
          {error}
        </p>
      )}
    </Sheet>
  );
}
