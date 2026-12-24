/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from "react";
import { CircleAlert, CircleCheck, Ruler, Scale } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { acreAddDays, acreDateKey } from "@/lib/acre-time";
import { useDialog } from "@/lib/dialog";
import { healthyWeightRange } from "@/lib/weight-goal";
import { changeText, dateText, dayText, kgText } from "@/lib/weight-format";
import { bmiCategory, bmiOf, type Weighing } from "@/lib/weight-journey";
import { BodyScale } from "./BodyScale";
import { WeightRuler } from "./WeightRuler";

export const parseKg = (raw: string) => Number(raw.replace(",", "."));
/** Texto do problema, ou null quando peso e altura são válidos. */
export function measureError(kg: number, cm: number): string | null {
  if (!Number.isFinite(kg) || kg < 20 || kg > 350) return "Informe um peso entre 20 e 350 kg.";
  if (!Number.isFinite(cm) || cm < 100 || cm > 230) return "Informe a altura entre 100 e 230 cm.";
  return null;
}

export function WeightRegister({
  patientId,
  ownerId,
  points,
  target,
  heightCm,
  currentWeight,
  adult,
  onSaved,
  onDuplicate,
}: {
  patientId: string;
  ownerId: string;
  points: Weighing[];
  target: number | null;
  heightCm: number | null;
  currentWeight: number | null;
  adult: boolean;
  onSaved: () => void;
  onDuplicate: (existing: Weighing) => void;
}) {
  const dialog = useDialog();
  const today = acreDateKey();
  const last = points.at(-1);
  const [date, setDate] = useState(today);
  const [weight, setWeight] = useState("");
  const [height, setHeight] = useState("");
  const [editHeight, setEditHeight] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const touched = useRef(false);

  // Parte do último registro, até a pessoa mexer.
  const startKg = last?.kg ?? currentWeight;
  useEffect(() => {
    if (!touched.current && startKg) setWeight(String(startKg).replace(".", ","));
  }, [startKg]);

  const knownCm = heightCm || last?.cm || null;
  const kg = parseKg(weight);
  const cm = height ? parseKg(height) : (knownCm ?? NaN);
  const before = [...points].reverse().find((p) => p.day < date);
  const taken = points.find((p) => p.day === date);
  const bmi = kg > 0 && cm > 0 ? bmiOf(kg, cm) : null;

  async function save() {
    if (saving) return;
    const problem = measureError(kg, cm);
    if (problem) return setMessage({ ok: false, text: problem });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > acreDateKey())
      return setMessage({
        ok: false,
        text: "Escolha uma data válida que não esteja no futuro.",
      });
    // Inserir nunca sobrescreve: uma data já registrada fica protegida pelo cadeado.
    if (taken) {
      onDuplicate(taken);
      return setMessage({
        ok: false,
        text: `Já existe um registro em ${dateText(date)}, de ${kgText(taken.kg)} kg. Para corrigir, libere a edição no cadeado do histórico.`,
      });
    }
    if (
      !(await dialog.confirm(
        "Confirmar registro de peso?",
        `Registrar ${kgText(kg)} kg, com altura de ${kgText(cm, 0)} cm, em ${dateText(date)}?`,
        false,
        "Confirmar registro",
      ))
    )
      return;
    setSaving(true);
    setMessage(null);
    const auth = await supabase.auth.getUser();
    if (!auth.data.user) {
      setSaving(false);
      return setMessage({ ok: false, text: "Entre na sua conta para registrar o peso." });
    }
    const result = await (supabase as any).from("care_body_measurements").insert({
      patient_id: patientId,
      owner_id: ownerId,
      recorded_by: auth.data.user.id,
      recorded_on: date,
      weight_kg: kg,
      height_cm: cm,
    });
    setSaving(false);
    if (result.error) {
      const repeated = result.error.code === "23505";
      if (repeated) onSaved();
      return setMessage({
        ok: false,
        text: repeated
          ? `Já existe um registro em ${dateText(date)}. Libere a edição no cadeado do histórico para corrigir.`
          : "Não foi possível salvar. Verifique sua conexão e permissões.",
      });
    }
    setMessage({
      ok: true,
      text: `${kgText(kg)} kg salvos em ${dayText(date)}${before ? `: ${changeText(kg - before.kg)} que em ${dayText(before.day)}` : ""}.`,
    });
    touched.current = false;
    onSaved();
  }

  const days = [
    { value: today, label: "Hoje" },
    { value: acreAddDays(today, -1), label: "Ontem" },
  ];

  return (
    <section
      className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-card"
      aria-label="Inserir peso"
      data-register-target="Inserir peso"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-bold">Quanto deu na balança?</h3>
        <div className="flex flex-wrap items-center gap-1.5">
          {days.map((d) => (
            <button
              key={d.label}
              type="button"
              aria-current={date === d.value}
              onClick={() => setDate(d.value)}
              className={`h-10 !rounded-xl border px-3.5 text-[13px] font-semibold transition ${date === d.value ? "border-primary bg-primary/10" : "border-border hover:bg-muted"}`}
            >
              {d.label}
            </button>
          ))}
          <label className="contents">
            <span className="sr-only">Data</span>
            <input
              autoComplete="off"
              type="date"
              max={today}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={`h-10 rounded-xl border bg-surface px-2.5 text-[13px] font-semibold ${days.some((d) => d.value === date) ? "border-border" : "border-primary"}`}
            />
          </label>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-1 items-center gap-4 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
        <BodyScale
          kg={Number.isFinite(kg) && kg > 0 ? kg : null}
          target={target}
          healthy={adult && cm > 0 ? healthyWeightRange(cm) : null}
          caption={date ? dayText(date) : undefined}
          className="mx-auto max-w-[11rem] sm:max-w-[15rem]"
        />
        <div className="grid min-w-0 gap-3">
          <WeightRuler
            label="Peso"
            unit="kg"
            value={weight}
            onChange={(v) => {
              touched.current = true;
              setMessage(null);
              setWeight(v);
            }}
            min={20}
            max={350}
            step={0.1}
            fallback={startKg ?? 70}
            marks={[
              ...(before ? [{ at: before.kg, label: "anterior", color: "#94a3b8" }] : []),
              ...(target ? [{ at: target, label: "meta", color: "#8b5cf6" }] : []),
            ]}
          />
          <dl className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-muted/50 p-3">
              <dt className="text-xs text-muted-foreground">
                {before ? `Desde ${dayText(before.day)}` : "Primeira pesagem"}
              </dt>
              <dd className="text-base font-bold tabular-nums">
                {before && kg > 0 ? changeText(kg - before.kg) : "sem comparação"}
              </dd>
            </div>
            <div className="rounded-xl bg-muted/50 p-3">
              <dt className="text-xs text-muted-foreground">IMC</dt>
              <dd className="text-base font-bold tabular-nums">
                {bmi ? kgText(bmi) : "falta a altura"}
                {bmi && adult && (
                  <span className="ml-1.5 text-[13px] font-medium text-muted-foreground">
                    {bmiCategory(bmi).label.toLowerCase()}
                  </span>
                )}
              </dd>
            </div>
          </dl>
        </div>
      </div>
      <div className="mt-3 border-t border-border pt-3">
        {knownCm && !editHeight ? (
          <button
            type="button"
            onClick={() => setEditHeight(true)}
            className="inline-flex h-10 items-center gap-2 !rounded-xl px-2 text-[13px] font-medium text-muted-foreground hover:text-foreground"
          >
            <Ruler size={16} /> Altura de {kgText(cm, 0)} cm. <b className="text-primary">Mudar</b>
          </button>
        ) : (
          <WeightRuler
            label="Altura"
            unit="cm"
            value={height || (knownCm ? String(Math.round(knownCm)) : "")}
            onChange={setHeight}
            min={100}
            max={230}
            step={1}
            fallback={knownCm ?? 170}
            compact
          />
        )}
      </div>
      <button
        type="button"
        disabled={saving}
        onClick={() => void save()}
        className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 !rounded-xl bg-primary text-[15px] font-semibold text-primary-foreground transition hover:brightness-110 active:scale-[.99] disabled:opacity-60"
      >
        <Scale size={18} />
        {saving ? "Salvando…" : "Inserir registro"}
      </button>
      {message && (
        <p
          role="status"
          className={`nv-saved mt-3 flex items-start gap-2 rounded-xl p-3 text-sm font-medium ${message.ok ? "bg-emerald-500/12 text-emerald-800 dark:text-emerald-200" : "bg-destructive/10 text-destructive"}`}
        >
          {message.ok ? (
            <CircleCheck size={18} className="mt-px shrink-0" />
          ) : (
            <CircleAlert size={18} className="mt-px shrink-0" />
          )}
          {message.text}
        </p>
      )}
    </section>
  );
}
