import { ChevronDown, ChevronUp, Expand } from "lucide-react";
import { pulseOpen } from "@/lib/care-now";
import { pulsePace } from "@/lib/weight-pulse";
import { kgText } from "./useBodyLive";
import { Badge, n0, n1, PulseScale, SAY, signed, useNewFood, usePulse } from "./WeightPulse";

const EMPTY = { grams: 0, burned: 0, foods: [] };

/** A balança de dois pratos na própria página: pende na hora para ganho ou perda. */
export function PulseHero() {
  const pulse = usePulse(200);
  const fresh = useNewFood(pulse);
  if (!pulse)
    return (
      <div className="nv-pw-stage nv-pw-hero" aria-busy={pulse === undefined}>
        <PulseScale moment={EMPTY} />
        <p className="nv-pw-wait">
          {pulse === null ? "Registre o seu peso para a balança começar." : "Calculando…"}
        </p>
      </div>
    );
  const up = pulse.state === "ganhando";
  const Arrow = up ? ChevronUp : ChevronDown;
  return (
    <section
      className="nv-pw-stage nv-pw-hero"
      data-state={pulse.state}
      aria-label={`Balança ao vivo: ${SAY[pulse.state].word.toLowerCase()} peso`}
    >
      <div
        className="nv-pw-pan"
        data-side="left"
        style={{ "--c": "#38bdf8" } as React.CSSProperties}
      >
        <i />
        Corpo gastou
        <b>{n1(pulse.burned)} kcal</b>
      </div>
      <PulseScale moment={pulse} />
      <div
        className="nv-pw-pan"
        data-side="right"
        style={{ "--c": "#f59e0b" } as React.CSSProperties}
      >
        <i />
        {pulse.logged ? "Você comeu" : "Comeu (sua média)"}
        <b>{n0(pulse.eaten)} kcal</b>
      </div>
      {fresh && (
        <span key={fresh.id} className="nv-pw-pop" role="status">
          {fresh.name.slice(0, 22)} {signed(fresh.grams)}
        </span>
      )}
      <div className="nv-pw-read">
        <div>
          <Badge state={pulse.state} />
          <p className="nv-pw-kg">
            {kgText(pulse.kg, 2)} <span>kg</span>
          </p>
        </div>
        <div className="nv-pw-live">
          <small>Saldo de hoje, ao vivo</small>
          <b>
            {pulse.state !== "estavel" && (
              <span className="nv-pw-flow" data-up={up || undefined} aria-hidden="true">
                <Arrow size={15} strokeWidth={3} />
                <Arrow size={15} strokeWidth={3} />
              </span>
            )}
            {pulse.grams > 0 ? "+" : "−"}
            {Math.abs(pulse.grams).toLocaleString("pt-BR", {
              minimumFractionDigits: 3,
              maximumFractionDigits: 3,
            })}{" "}
            g
          </b>
          <small>−{n1(pulsePace(pulse).perHour)} g a cada hora</small>
        </div>
      </div>
      <button
        type="button"
        className="nv-pw-full"
        aria-haspopup="dialog"
        aria-label="Abrir a balança em tela grande"
        title="Abrir em tela grande"
        onClick={() => pulseOpen.set(true)}
      >
        <Expand size={16} aria-hidden="true" />
      </button>
    </section>
  );
}
