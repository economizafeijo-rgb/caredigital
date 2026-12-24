import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Box,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Plus,
  Sparkles,
  Waves,
  X,
} from "lucide-react";
import { sceneOpen, openArea, type PatientLink, type SceneKey } from "@/lib/care-now";
import type { ClientSection } from "@/lib/client-pages";
import { intakesFor, sumOf, valueIn, valueText, type Focus } from "@/lib/consumed";
import type { DayMetrics } from "@/lib/day-metrics";
import { foodPhoto } from "@/lib/food-photo";
import { isFullscreen } from "@/lib/fullscreen";
import { useCountUp } from "@/lib/use-count-up";
import { fmt, METRICS, objectText, short, weekday, type Metric } from "./area-metrics";
import { IntakeCard, IntakeStrip, PillBox } from "./IntakeViews";
import { LiveScene, type SceneItem, type SceneKind } from "./LiveScene";
import { StagePhoto } from "./LiveStage";
import { RealObject, type ObjectKind } from "./objects/RealObject";
import { SceneBackdrop } from "./SceneBackdrop";
import { closeScene } from "./SceneButton";
import { deltaText, kgText, weightNow } from "./useBodyLive";
import { useQuickWater } from "./useQuickWater";

type Def = {
  title: string;
  area: ClientSection;
  object: ObjectKind;
  metric?: Metric;
  /** Cena desenhada, além do objeto 3D. */
  scene?: SceneKind | "run";
  color?: string;
};
const BEBIDAS: Metric = {
  label: "Bebidas",
  unit: "ml",
  color: "#f59e5b",
  scene: "liquid",
  focus: "bebidas",
  get: (d) => sumOf(d, "bebidas") || null,
};
const def = (
  title: string,
  area: ClientSection,
  object: ObjectKind,
  metric: Metric,
  scene: Def["scene"],
): Def => ({ title, area, object, metric, scene });
export const SCENES: Record<SceneKey, Def> = {
  metas: def("Metas do dia", "indicadores", "rings", METRICS.metas, "rings"),
  agua: def("Hidratação", "hidratacao", "glass", METRICS.agua, "liquid"),
  bebidas: def("Bebidas", "hidratacao", "glass", BEBIDAS, "liquid"),
  calorias: def("Refeições", "alimentacao", "apple", METRICS.calorias, "food"),
  proteina: def("Proteína", "alimentacao", "eggs", METRICS.proteina, "food"),
  carbo: def("Carboidrato", "alimentacao", "bread", METRICS.carbo, "food"),
  gordura: def("Gordura", "alimentacao", "oil", METRICS.gordura, "food"),
  sodio: def("Sódio", "alimentacao", "salt", METRICS.sodio, "food"),
  acucar: def("Açúcar", "alimentacao", "sugar", METRICS.acucar, "food"),
  medicacao: def("Medicação", "medicacao", "pills", METRICS.medicacao, undefined),
  suplementos: def("Suplementos", "suplementos", "supplement", METRICS.suplementos, undefined),
  sono: def("Sono", "sono", "moon", METRICS.sono, "sky"),
  atividade: def("Atividade", "atividade", "dumbbell", METRICS.atividade, "run"),
  distancia: def("Distância", "atividade", "dumbbell", METRICS.distancia, "run"),
  peso: def("Peso", "peso", "scale", METRICS.peso, undefined),
  miccao: def("Micção", "miccao", "jar", METRICS.miccao, "liquid"),
  cafeina: def("Cafeína", "cafeina", "mug", METRICS.cafeina, "liquid"),
  lactose: def("Lactose", "lactose", "milk", METRICS.lactose, undefined),
  alcool: def("Álcool", "alcool", "wine", METRICS.alcool, undefined),
  batimentos: { title: "Batimentos", area: "batimentos", object: "heart", color: "#fb7185" },
  medidas: { title: "Medidas do corpo", area: "medidas", object: "mannequin", color: "#a5b4fc" },
  sintomas: { title: "Sintomas", area: "sintomas", object: "thermometer", color: "#fb7185" },
  agenda: { title: "Meu dia", area: "agenda", object: "clock", color: "#3fe0c8" },
  historico: { title: "Histórico", area: "historico", object: "clock", color: "#3fe0c8" },
};
/** Ordem das setas: um serviço por vez. */
const TOUR: SceneKey[] = [
  "metas",
  "agua",
  "bebidas",
  "calorias",
  "sodio",
  "acucar",
  "medicacao",
  "suplementos",
  "atividade",
  "sono",
  "peso",
  "miccao",
  "cafeina",
  "lactose",
  "alcool",
  "batimentos",
];

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Os registros do dia como peças da cena, com foto e tamanho pelo valor. */
function pieces(d: DayMetrics | null, focus: Focus | undefined, color: string, until?: number) {
  if (!d || !focus) return [];
  return intakesFor(d, focus)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .slice(0, until)
    .slice(-24)
    .map((x): SceneItem => ({
      id: x.id,
      label: x.name,
      value: valueIn(focus, x),
      note: valueText(focus, x),
      color,
      text:
        x.kind === "miccao"
          ? valueText("miccao", x).replace(" ml", "")
          : x.kind === "bebida" && !foodPhoto(x.name)
            ? String(x.amount ?? "")
            : undefined,
    }));
}

export function SceneFull({ link, days }: { link: PatientLink; days: DayMetrics[] | null }) {
  const open = sceneOpen.use();
  // O Esc do navegador sai da tela cheia sem avisar a página: a cena fecha junto.
  useEffect(() => {
    let was = isFullscreen();
    const change = () => {
      const now = isFullscreen();
      if (was && !now) closeScene();
      was = now;
    };
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);
  return open ? (
    <Stage key={open.key} at={open.key} startDay={open.day} link={link} days={days} />
  ) : null;
}

function Stage({
  at,
  startDay,
  link,
  days,
}: {
  at: SceneKey;
  startDay?: string;
  link: PatientLink;
  days: DayMetrics[] | null;
}) {
  const s = SCENES[at];
  const m = s.metric;
  const color = m?.color ?? s.color ?? "#3fe0c8";
  const [picked, setPicked] = useState<string | null>(startDay ?? null);
  const [solid, setSolid] = useState(!s.scene);
  const [item, setItem] = useState<string | null>(null);
  const [step, setStep] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const water = useQuickWater(link.patientId);

  const list = days ?? [];
  const last = list.length - 1;
  const values = useMemo(() => (days ?? []).map((d) => m?.get(d) ?? null), [days, m]);
  const found = picked ? list.findIndex((d) => d.day === picked) : -1;
  // Peso e sono não mudam a cada hora: sem escolha, vale o último registro.
  const rest =
    at === "peso" || at === "sono"
      ? values.reduce<number>((a, v, i) => (v !== null ? i : a), last)
      : last;
  const index = found >= 0 ? found : rest;
  const day = list[index] ?? null;
  const focus = m?.focus;
  const all = useMemo(
    () =>
      day && focus
        ? intakesFor(day, focus).sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
        : [],
    [day, focus],
  );
  const countable = Boolean(focus && focus !== "tudo" && all.length > 0 && !solidOnly(at));
  const until = step === null ? all : all.slice(0, step + 1);
  const full = values[index] ?? null;
  const value =
    step !== null && countable && focus ? until.reduce((t, x) => t + valueIn(focus, x), 0) : full;
  const goal = day ? (m?.goal?.(day) ?? null) : null;
  const top = Math.max(1, ...values.map((v) => v ?? 0));
  const level = value === null ? 0 : goal ? value / goal : value / top;
  const shown = useCountUp(value ?? 0);
  const opened = all.find((x) => x.id === item) ?? null;
  const items = useMemo(
    () =>
      s.scene === "rings"
        ? day
          ? m?.items?.(day)
          : undefined
        : pieces(day, focus, color, step === null ? undefined : step + 1),
    [s.scene, day, m, focus, color, step],
  );
  const when = !day ? "" : index === last ? "Hoje" : `${weekday(day.day)}, ${short(day.day)}`;

  const close = closeScene;
  const go = (by: number) => {
    const i = Math.max(0, TOUR.indexOf(at));
    sceneOpen.set({ key: TOUR[(i + by + TOUR.length) % TOUR.length] });
  };
  const ref = useRef({ close, go });
  ref.current = { close, go };
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    root.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") ref.current.close();
      else if ((e.target as HTMLElement).closest("input,[data-days]")) return;
      else if (e.key === "ArrowRight") ref.current.go(1);
      else if (e.key === "ArrowLeft") ref.current.go(-1);
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  /** Mexe na cena como se a pessoa tocasse em vários pontos dela. */
  const stir = () => {
    const c = stage.current?.querySelector("canvas");
    if (!c || still()) return;
    c.dispatchEvent(new Event("nv-react"));
    if (solid) return;
    const r = c.getBoundingClientRect();
    [0.22, 0.5, 0.78].forEach((x, i) =>
      window.setTimeout(() => {
        const p = {
          clientX: r.left + r.width * x,
          clientY: r.top + r.height * (s.scene === "liquid" ? 0.2 : 0.55),
        };
        c.dispatchEvent(new PointerEvent("pointerdown", p));
        c.dispatchEvent(new PointerEvent("pointerleave", p));
      }, i * 170),
    );
  };
  // A cena recebe a pessoa em movimento, sem esperar o primeiro toque.
  useEffect(() => {
    const t = window.setTimeout(() => stirRef.current(), 650);
    return () => window.clearTimeout(t);
  }, [solid]);
  const stirRef = useRef(stir);
  stirRef.current = stir;

  // Rever: o dia registro por registro ou, sem registros, os 14 dias.
  useEffect(() => {
    if (!playing) return undefined;
    const t = window.setTimeout(
      () => {
        if (countable) {
          const next = (step ?? -1) + 1;
          if (next >= all.length) {
            setStep(null);
            setPlaying(false);
          } else setStep(next);
        } else if (index >= last) setPlaying(false);
        else setPicked(list[index + 1].day);
      },
      countable ? 950 : 750,
    );
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, step, index, countable, all.length]);
  const play = () => {
    setItem(null);
    if (playing) return setPlaying(false);
    if (countable) setStep(0);
    else if (list.length) setPicked(list[0].day);
    setPlaying(true);
  };
  const pick = (d: string) => {
    setPlaying(false);
    setStep(null);
    setItem(null);
    setPicked(d);
  };

  const kg = weightNow.use();
  const live = at === "peso" && !picked && kg?.patientId === link.patientId ? kg : null;
  const label = `${s.title}: ${value === null || !m ? "sem registro" : fmt(value, m)}`;
  const doses = at === "medicacao" || at === "suplementos";
  return createPortal(
    <div
      ref={root}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`${s.title} em tela cheia`}
      data-scene-full=""
      data-nofit=""
      className="nv-full nv-dark nv-flip"
      style={{ "--c": color } as CSSProperties}
    >
      <SceneBackdrop scene={at} />
      <div ref={stage} className="nv-full-stage" data-solid={solid}>
        {solid || !s.scene ? (
          <RealObject
            key={s.object}
            kind={s.object}
            level={(day && m?.fill?.(day)) ?? (m ? Math.min(1, level) : 0.6)}
            color={color}
            bpm={at === "batimentos" ? 72 : undefined}
            text={m && at !== "bebidas" ? objectText(at as never, m, day, value) : undefined}
            at={0.35}
            label={`${label}. Arraste para girar, toque para interagir.`}
            className="nv-full-object"
          />
        ) : s.scene === "run" ? (
          <StagePhoto kind="run" />
        ) : (
          <LiveScene
            kind={s.scene}
            value={value === null ? null : level}
            color={color}
            items={items}
            active={item}
            onPick={(id) => setItem(id === item ? null : id)}
            strict
            big
            head={150}
            goalLine={Boolean(goal)}
            label={`${label}. Toque ou arraste para interagir.`}
          />
        )}
      </div>

      <header className="nv-full-top">
        <div>
          <h2>{s.title}</h2>
          {m ? (
            <>
              <strong>
                {value === null
                  ? "Sem registro"
                  : doses && goal
                    ? `${Math.round(shown)} de ${goal} doses`
                    : fmt(shown, m)}
              </strong>
              <p>
                <span className="inline-block first-letter:uppercase">{when}</span>
                {step !== null && until.length > 0
                  ? ` · até ${until[until.length - 1].name}`
                  : goal && !doses && at !== "metas"
                    ? ` · ${Math.round(level * 100)}% de ${fmt(goal, m)}`
                    : ""}
              </p>
              {live && (
                <button
                  type="button"
                  className="nv-full-live"
                  onClick={() => {
                    close();
                    openArea("peso");
                  }}
                >
                  Agora: cerca de {kgText(live.kg)} kg ({deltaText(live.delta)})
                </button>
              )}
            </>
          ) : (
            <p>Arraste para girar e toque para interagir.</p>
          )}
        </div>
        <button type="button" onClick={close} className="nv-full-close">
          <X size={18} aria-hidden="true" /> Fechar tela
        </button>
      </header>

      <button
        type="button"
        className="nv-full-side"
        data-side="left"
        aria-label="Serviço anterior"
        onClick={() => go(-1)}
      >
        <ChevronLeft size={24} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="nv-full-side"
        data-side="right"
        aria-label="Próximo serviço"
        onClick={() => go(1)}
      >
        <ChevronRight size={24} aria-hidden="true" />
      </button>

      <footer className="nv-full-foot">
        {opened && (
          <div className="nv-full-card">
            <IntakeCard x={opened} onClose={() => setItem(null)} />
          </div>
        )}
        {doses && days && day && (
          <PillBox
            days={days}
            kind={at === "medicacao" ? "medication" : "supplements"}
            color={color}
            active={day.day}
            onPick={pick}
          />
        )}
        {!doses && focus && focus !== "tudo" && until.length > 0 && (
          <IntakeStrip
            list={until}
            focus={focus}
            active={item}
            onPick={(id) => setItem(id === item ? null : id)}
          />
        )}
        <div className="nv-full-bar">
          <div className="nv-full-tools">
            {m && (
              <button type="button" onClick={play} aria-pressed={playing}>
                {playing ? <Pause size={17} /> : <Play size={17} />}
                {playing ? "Pausar" : countable ? "Rever o dia" : "Rever 14 dias"}
              </button>
            )}
            {(solid || s.scene !== "run") && (
              <button type="button" onClick={stir}>
                {s.scene === "liquid" && !solid ? <Waves size={17} /> : <Sparkles size={17} />}
                Animar
              </button>
            )}
            {s.scene && (
              <button type="button" onClick={() => setSolid(!solid)} aria-pressed={solid}>
                <Box size={17} /> {solid ? "Ver cena" : "Objeto 3D"}
              </button>
            )}
            {at === "agua" && index === last && (
              <button type="button" disabled={water.busy} onClick={() => void water.add(250)}>
                <Plus size={17} /> 250 ml
              </button>
            )}
            <button
              type="button"
              data-main=""
              onClick={() => {
                close();
                openArea(s.area);
              }}
            >
              Abrir área <ArrowRight size={17} />
            </button>
          </div>
          {m && list.length > 0 && !doses && (
            <div className="nv-full-days" data-days="" role="group" aria-label="Últimos 14 dias">
              {list.map((d, i) => {
                const v = values[i];
                return (
                  <button
                    key={d.day}
                    type="button"
                    aria-pressed={i === index}
                    aria-label={`${short(d.day)}: ${v === null ? "sem registro" : fmt(v, m)}`}
                    title={`${short(d.day)}: ${v === null ? "sem registro" : fmt(v, m)}`}
                    onClick={() => pick(d.day)}
                  >
                    <span>
                      <i
                        data-empty={v === null}
                        style={{ height: `${v === null ? 6 : Math.max(10, (v / top) * 100)}%` }}
                      />
                    </span>
                    <small>{d.day.slice(8)}</small>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </footer>
    </div>,
    document.body,
  );
}
/** Doses mostram a semana no organizador; rever passa os dias, não cada comprimido. */
const solidOnly = (k: SceneKey) => k === "medicacao" || k === "suplementos";
