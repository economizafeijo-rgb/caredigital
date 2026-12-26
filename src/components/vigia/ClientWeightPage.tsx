import { useEffect, useState } from "react";
import { revealElement } from "./WindowDeck";
import { DayDetailDialog } from "./DayDetailDialog";
import { useWeightData } from "./useWeightData";
import { WeightDriversPanel } from "./WeightDriversPanel";
import { WeightGoalEditor } from "./WeightGoalEditor";
import { WeightHistory } from "./WeightHistory";
import { WeightOverview } from "./WeightOverview";
import { WeightPlan } from "./WeightPlan";
import { WeightRegister } from "./WeightRegister";
import { WeightVariation } from "./WeightVariation";
import { BodyLivePanels } from "./ExcessPanel";
import { Pane } from "./WindowDeck";
import { PulseStrip } from "./WeightPulse";
import { BodyScale } from "./BodyScale";

type Props = {
  patientId: string;
  ownerId: string;
  heightCm: number | null;
  currentWeight: number | null;
  ageYears?: number | null;
  onRecorded?: () => void;
};

export function ClientWeightPage({
  patientId,
  ownerId,
  heightCm,
  currentWeight,
  ageYears = null,
  onRecorded,
}: Props) {
  const [revision, setRevision] = useState(0);
  const { points, target, state } = useWeightData(patientId, ownerId, heightCm, revision);
  const [editingGoal, setEditingGoal] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const last = points.at(-1);
  const cm = heightCm || last?.cm || null;
  const adult = ageYears === null || ageYears >= 18;
  const changed = () => {
    setRevision((v) => v + 1);
    onRecorded?.();
  };

  const goRegister = () => {
    const el = document.querySelector('[data-register-target="Inserir peso"]');
    if (el) revealElement(el as HTMLElement, "start");
  };

  useEffect(() => {
    if (!highlightId) return;
    const timer = window.setTimeout(() => setHighlightId(null), 5000);
    return () => window.clearTimeout(timer);
  }, [highlightId]);

  if (state === "unavailable")
    return (
      <p role="status" className="rounded-2xl border border-warning/30 bg-warning/10 p-4 text-sm">
        Não foi possível carregar o histórico de peso agora. Verifique a conexão e abra a página de
        novo.
      </p>
    );

  return (
    <div className="grid grid-cols-1 gap-3" aria-label="Registro e evolução do peso">
      <Pane tab="Resumo|Ao vivo">
        <PulseStrip />
      </Pane>
      <Pane tab="Resumo">
        {last ? (
          <WeightOverview
            points={points}
            target={target}
            heightCm={cm}
            adult={adult}
            onGoal={() => setEditingGoal(true)}
            onDay={setDay}
          />
        ) : state === "loading" ? (
          <div className="grid gap-3 lg:grid-cols-[19rem_minmax(0,1fr)]" aria-busy="true">
            <div className="h-96 animate-pulse rounded-2xl bg-muted" />
            <div className="h-96 animate-pulse rounded-2xl bg-muted" />
          </div>
        ) : (
          <section className="grid justify-items-center gap-3 rounded-2xl border border-border bg-card p-6 text-center shadow-card">
            <BodyScale kg={null} className="max-w-[16rem]" />
            <h3 className="text-lg font-bold">Suba na balança</h3>
            <p className="max-w-sm text-sm text-muted-foreground">
              Com o primeiro registro você vê o IMC e o caminho até a meta. A partir do terceiro, o
              ritmo e a previsão.
            </p>
            <button
              type="button"
              onClick={goRegister}
              className="h-11 !rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
            >
              Registrar meu peso
            </button>
          </section>
        )}
      </Pane>
      <Pane tab="Ao vivo">
        <BodyLivePanels patientId={patientId} ownerId={ownerId} onRegister={goRegister} />
      </Pane>
      <Pane tab="Registrar">
        <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <WeightRegister
            patientId={patientId}
            ownerId={ownerId}
            points={points}
            target={target}
            heightCm={heightCm}
            currentWeight={currentWeight}
            adult={adult}
            onSaved={changed}
            onDuplicate={(p) => setHighlightId(p.id)}
          />
          <WeightHistory
            patientId={patientId}
            ownerId={ownerId}
            points={points}
            highlightId={highlightId}
            adult={adult}
            onChanged={changed}
            onDay={setDay}
          />
        </div>
      </Pane>
      <Pane tab="Variação">
        <div className="grid grid-cols-1 gap-3">
          <WeightVariation points={points} onDay={setDay} />
          <WeightDriversPanel patientId={patientId} ownerId={ownerId} revision={revision} />
        </div>
      </Pane>
      <Pane tab="Plano">
        <WeightPlan
          patientId={patientId}
          ownerId={ownerId}
          currentWeight={last?.kg ?? currentWeight}
          target={target}
        />
      </Pane>
      {editingGoal && (
        <WeightGoalEditor
          patientId={patientId}
          ownerId={ownerId}
          current={target}
          lastWeight={last?.kg ?? currentWeight}
          heightCm={cm}
          adult={adult}
          onClose={() => setEditingGoal(false)}
        />
      )}
      <DayDetailDialog
        patientId={patientId}
        ownerId={ownerId}
        focus="peso"
        day={day}
        onClose={() => setDay(null)}
      />
    </div>
  );
}
