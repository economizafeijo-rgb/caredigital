/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Pause, Play, Plus, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { acreTimeLabel } from "@/lib/acre-time";
import { useDialog } from "@/lib/dialog";
import { detectAlcohol, detectCaffeine, detectLactose } from "@/lib/intake-detect";
import { useCountUp } from "@/lib/use-count-up";
import { drinkCards, type Card } from "./DrinkBoard";
import { FoodPhoto } from "./FoodPhoto";
import type { SceneKey } from "@/lib/care-now";
import { SceneButton } from "./SceneButton";
import { RealObject, type ObjectKind } from "./objects/RealObject";

export type StageRecord = { id: string; at: string; name: string; value: number; detail?: string };
export type Trial = { card: Card; name: string; value: number };
type Fact = { label: string; value: string };

const nf = (n: number) =>
  n.toLocaleString("pt-BR", { maximumFractionDigits: n < 100 && n % 1 ? 1 : 0 });
const clean = (label: string) =>
  label.replace(/\s*\(.*$|\s+-.*$| \/ .*$/, "").replace(/ xícara grande| com açúcar$/, "");

const PICKS = {
  lactose: [
    "leite integral",
    "café com leite integral",
    "iogurte natural",
    "nescau",
    "vitamina de banana",
  ],
  cafeina: [
    "café preto (puro",
    "café expresso",
    "café com leite integral",
    "chá preto",
    "coca-cola",
    "chá verde",
  ],
  alcool: ["cerveja (", "chope", "vinho tinto", "vinho branco", "champanhe"],
  agua: [
    "copo de água",
    "garrafinha",
    "água de coco",
    "suco de laranja",
    "chá de camomila",
    "limonada sem",
  ],
} as const;

/** Bebidas comuns para simular, já com a quantidade que cada uma soma na medida da área. */
export function trialsFor(area: keyof typeof PICKS): Trial[] {
  return PICKS[area].flatMap((start) => {
    const card = drinkCards.find((c) => c.label.toLowerCase().startsWith(start));
    if (!card) return [];
    const value =
      area === "agua"
        ? card.ml
        : area === "lactose"
          ? (detectLactose(card.text, card.ml)?.g ?? 0)
          : area === "cafeina"
            ? (detectCaffeine(card.text, card.ml, card.kind)?.mg ?? 0)
            : (detectAlcohol(card.text, card.ml)?.g ?? 0);
    return value > 0 ? [{ card, name: clean(card.label), value }] : [];
  });
}

/**
 * Área viva da ingestão de hoje. O objeto 3D enche com o que foi registrado; tocar num registro
 * volta o dia até aquele horário, "Rever o dia" passa registro por registro, e a simulação mostra
 * como o total ficaria com mais uma bebida antes de registrar.
 */
export function IntakeStage({
  title,
  kind,
  color,
  unit,
  records,
  limit,
  goal = false,
  status,
  facts = [],
  trials = [],
  patientId,
  onRecorded,
  actions,
  aside,
  empty,
}: {
  title: string;
  kind: ObjectKind;
  color: string;
  unit: string;
  records: StageRecord[];
  /** Limite do dia ou, com `goal`, a meta. */
  limit: number;
  goal?: boolean;
  status: string;
  facts?: Fact[];
  trials?: Trial[];
  patientId: string;
  onRecorded?: () => void;
  actions?: ReactNode;
  aside?: ReactNode;
  empty: string;
}) {
  const list = useMemo(
    () => records.filter((r) => r.value > 0).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)),
    [records],
  );
  const [step, setStep] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [trial, setTrial] = useState<Trial | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const row = useRef<HTMLUListElement>(null);
  const dialog = useDialog();
  const scene: SceneKey =
    kind === "mug"
      ? "cafeina"
      : kind === "milk"
        ? "lactose"
        : kind === "wine"
          ? "alcool"
          : goal
            ? "agua"
            : "bebidas";

  useEffect(() => {
    if (!playing) return undefined;
    const t = window.setTimeout(() => {
      const next = (step ?? -1) + 1;
      if (next >= list.length) {
        setPlaying(false);
        setStep(null);
      } else setStep(next);
    }, 1100);
    return () => window.clearTimeout(t);
  }, [playing, step, list.length]);
  // Só a fileira rola; a página fica parada.
  useEffect(() => {
    const el = step === null ? null : (row.current?.children[step] as HTMLElement | undefined);
    if (el && row.current)
      row.current.scrollTo?.({
        left: el.offsetLeft - row.current.clientWidth / 2 + el.clientWidth / 2,
        behavior: "smooth",
      });
  }, [step]);

  const all = list.reduce((s, r) => s + r.value, 0);
  const until = step === null ? list : list.slice(0, step + 1);
  const seen = until.reduce((s, r) => s + r.value, 0);
  const total = seen + (trial && step === null ? trial.value : 0);
  const focus = step === null ? null : list[step];
  const shown = useCountUp(Math.round(total * 10));
  const over = !goal && limit > 0 && total > limit;
  const tone = over ? "#f87171" : color;
  const scale = Math.max(limit, all + (trial?.value ?? 0), 1);
  const say = (v: number) => `${nf(Math.round(v * 10) / 10)} ${unit}`;

  async function register(t: Trial) {
    const ok = await dialog.confirm(
      `Registrar ${t.name.toLowerCase()}?`,
      `${t.card.ml} ml agora${unit === "ml" ? "" : `, com ${say(t.value)}`}.`,
      false,
      "Registrar",
    );
    if (!ok) return;
    setSaving(true);
    const { error } = await (supabase as any).rpc("care_log_unscheduled_intake", {
      p_patient_id: patientId,
      p_kind: t.card.kind,
      p_description: t.card.text,
      p_amount_ml: t.card.ml,
      p_request_id: crypto.randomUUID(),
      p_consumed_at: new Date().toISOString(),
    });
    setSaving(false);
    if (error) return setMsg("Não foi possível salvar agora. Tente de novo.");
    setTrial(null);
    setMsg(`${t.name} registrado.`);
    window.dispatchEvent(new Event("nv-intake-changed"));
    onRecorded?.();
  }

  return (
    <section
      aria-label={title}
      className="nv-is nv-dark nv-flip"
      style={{ "--c": color, "--t": tone } as CSSProperties}
    >
      {/* O copo abre para cima: no computador o botão fica no canto de baixo, sem cobrir a borda. */}
      <SceneButton
        scene={scene}
        className={`absolute right-2 top-2 z-[2] sm:left-2 sm:right-auto ${kind === "glass" ? "sm:bottom-2 sm:top-auto" : ""}`}
      />
      <div className="nv-is-scene" data-scene={scene}>
        <RealObject
          kind={kind}
          level={Math.min(1, total / (limit || 1000))}
          color={color}
          text={limit ? undefined : "sem-meta"}
          label={`${title}: ${say(total)}`}
          className="nv-is-object"
        />
      </div>
      <div className="nv-is-main">
        <header>
          <div>
            <p className="nv-is-when">
              {focus
                ? `Até as ${acreTimeLabel(focus.at)}`
                : trial
                  ? `Com mais ${trial.name.toLowerCase()}`
                  : title}
            </p>
            <p className="nv-is-total">
              {nf(shown / 10)} <small>{unit}</small>
              {limit > 0 && (
                <span>
                  {goal ? "de" : "limite"} {say(limit)}
                </span>
              )}
            </p>
            <p className="nv-is-status" aria-live="polite">
              {trial && limit > 0 && step === null
                ? goal
                  ? total >= limit
                    ? "A meta de hoje seria atingida."
                    : `Ainda faltariam ${say(limit - total)}.`
                  : over
                    ? `Passaria do limite em ${say(total - limit)}.`
                    : `Ainda sobrariam ${say(limit - total)}.`
                : status}
            </p>
          </div>
          {facts.length > 0 && (
            <dl className="nv-is-facts">
              {facts.map((f) => (
                <div key={f.label}>
                  <dt>{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {aside}
        </header>

        <div className="nv-is-bar" role="group" aria-label="Partes do total de hoje">
          {list.map((r, i) => (
            <button
              key={r.id}
              type="button"
              aria-label={`${r.name}, ${acreTimeLabel(r.at)}, ${say(r.value)}`}
              data-off={step !== null && i > step}
              aria-current={step === i ? "true" : undefined}
              onClick={() => {
                setPlaying(false);
                setStep(step === i ? null : i);
              }}
              style={{ width: `${(r.value / scale) * 100}%` }}
            />
          ))}
          {trial && step === null && (
            <i className="nv-is-ghost" style={{ width: `${(trial.value / scale) * 100}%` }} />
          )}
          {limit > 0 && scale > limit && (
            <b style={{ left: `${(limit / scale) * 100}%` }} aria-hidden="true" />
          )}
        </div>

        <div className="nv-is-row">
          {list.length ? (
            <div className="nv-is-day">
              <button
                type="button"
                className="nv-is-play"
                aria-label={playing ? "Pausar" : "Rever o dia"}
                title={playing ? "Pausar" : "Rever o dia"}
                onClick={() => {
                  setTrial(null);
                  if (!playing) setStep(0);
                  setPlaying(!playing);
                }}
              >
                {playing ? <Pause size={17} /> : <Play size={17} />}
              </button>
              <ul ref={row} aria-label="Registros de hoje">
                {list.map((r, i) => (
                  <li key={r.id} data-off={step !== null && i > step}>
                    <button
                      type="button"
                      aria-current={step === i ? "true" : undefined}
                      onClick={() => {
                        setPlaying(false);
                        setTrial(null);
                        setStep(step === i ? null : i);
                      }}
                    >
                      <FoodPhoto name={r.name} className="size-10" />
                      <span>
                        <strong>{r.name}</strong>
                        <small>
                          {acreTimeLabel(r.at)} · <b>{say(r.value)}</b>
                        </small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : trials.length === 0 ? (
            <p className="nv-is-empty">{empty}</p>
          ) : null}

          {actions}

          {trials.length > 0 && (
            <div className="nv-is-try">
              {trial ? (
                <div className="nv-is-picked">
                  <FoodPhoto name={trial.name} className="size-10" />
                  <p>
                    <strong>{trial.name}</strong>
                    <small>
                      {trial.card.ml} ml{unit === "ml" ? "" : ` · soma ${say(trial.value)}`}
                    </small>
                  </p>
                  <button
                    type="button"
                    className="nv-is-save"
                    disabled={saving}
                    onClick={() => void register(trial)}
                  >
                    <Plus size={16} aria-hidden="true" /> {saving ? "Salvando…" : "Registrar"}
                  </button>
                  <button
                    type="button"
                    aria-label="Desfazer simulação"
                    onClick={() => setTrial(null)}
                  >
                    <X size={16} />
                  </button>
                </div>
              ) : (
                <>
                  <p>E se eu tomar…</p>
                  <div>
                    {trials.map((t) => (
                      <button
                        key={t.card.key}
                        type="button"
                        onClick={() => {
                          setPlaying(false);
                          setStep(null);
                          setMsg("");
                          setTrial(t);
                        }}
                      >
                        <FoodPhoto name={t.name} className="size-7 !rounded-full" />
                        {t.name}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
        {msg && (
          <p role="status" className="nv-is-msg">
            {msg}
          </p>
        )}
      </div>
    </section>
  );
}
