import { useEffect, useRef, useState } from "react";
import { Rotate3d } from "lucide-react";
import { PLACE, type Sizes } from "@/lib/body-form";
import { MEASURES, type MeasureKey } from "@/lib/body-metrics";
import type { Figure, Spot } from "./figure";

const LABEL = Object.fromEntries(MEASURES.map((m) => [m.key, m.label])) as Record<
  MeasureKey,
  string
>;
const cm = (v: number) =>
  v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const VIEWS = [
  ["Frente", 0],
  ["Lado", Math.PI / 2],
  ["Costas", Math.PI],
] as const;

/** Corpo 3D com as medidas da pessoa: gira, a fita envolve a parte escolhida e cada parte é tocável. */
export function BodyFigure({
  sex,
  sizes,
  weightKg,
  heightCm,
  selected,
  onSelect,
  close = false,
  dots = true,
  tag = true,
  label,
}: {
  sex: string | null;
  sizes: Partial<Sizes>;
  weightKg: number | null;
  heightCm: number | null;
  selected: MeasureKey;
  onSelect: (k: MeasureKey) => void;
  close?: boolean;
  dots?: boolean;
  tag?: boolean;
  label: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const figure = useRef<Figure | null>(null);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "off">("loading");
  const pick = useRef(onSelect);
  pick.current = onSelect;
  const [dark, setDark] = useState(true);
  useEffect(() => {
    const read = () => setDark(document.documentElement.classList.contains("dark"));
    read();
    const o = new MutationObserver(read);
    o.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => o.disconnect();
  }, []);
  const props = { sizes, weightKg, heightCm, selected, close, dark };
  const last = useRef(props);
  last.current = props;
  const kind = sex === "female" ? "female" : "male";
  useEffect(() => {
    let on = true;
    // O motor 3D só é baixado quando a área abre.
    import("./figure").then(
      ({ mountFigure }) => {
        if (!on || !canvas.current) return;
        figure.current = mountFigure(canvas.current, kind, last.current, {
          pick: (k) => pick.current(k),
          spots: setSpots,
        });
        figure.current?.turnTo(PLACE[last.current.selected].yaw);
        setState(figure.current ? "ready" : "off");
      },
      () => on && setState("off"),
    );
    return () => {
      on = false;
      figure.current?.destroy();
      figure.current = null;
    };
  }, [kind]);
  const sizeKey = JSON.stringify(sizes);
  useEffect(() => {
    figure.current?.set(last.current);
  }, [sizeKey, weightKg, heightCm, selected, close, dark]);

  const here = spots.find((s) => s.key === selected);
  const value = sizes[selected];
  return (
    <div className="nv-bf" data-state={state}>
      <canvas
        ref={canvas}
        role="img"
        aria-label={`${label}. Arraste para girar e toque numa parte para escolher.`}
      />
      {state === "loading" && <span className="nv-bf-wait" aria-hidden="true" />}
      {state === "off" && <p>Este aparelho não mostra o corpo em 3D. Use a lista de medidas.</p>}
      {state === "ready" && dots && !close && (
        <div className="nv-bf-dots">
          {spots.map(
            (s) =>
              s.key !== selected && (
                <button
                  key={s.key}
                  type="button"
                  hidden={!s.front}
                  data-on={sizes[s.key] != null || undefined}
                  style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%` }}
                  onClick={() => onSelect(s.key)}
                  aria-label={LABEL[s.key]}
                  title={LABEL[s.key]}
                />
              ),
          )}
        </div>
      )}
      {state === "ready" && here && tag && (
        <span
          className="nv-bf-tag"
          data-left={here.x < 0.5 || undefined}
          style={{ left: `${here.x * 100}%`, top: `${here.y * 100}%` }}
        >
          <small>{LABEL[selected]}</small>
          <b>{value != null ? `${cm(value)} cm` : "sem medida"}</b>
        </span>
      )}
      {state === "ready" && dots && (
        <div className="nv-bf-views" role="group" aria-label="Girar o corpo">
          <Rotate3d size={15} aria-hidden="true" />
          {VIEWS.map(([name, a]) => (
            <button key={name} type="button" onClick={() => figure.current?.turnTo(a)}>
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
