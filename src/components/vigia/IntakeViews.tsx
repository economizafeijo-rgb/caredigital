import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Droplet, Pill, Toilet, X } from "lucide-react";
import type { DayMetrics } from "@/lib/day-metrics";
import {
  amountText,
  clockOf,
  intakesFor,
  valueIn,
  valueText,
  type Focus,
  type Intake,
} from "@/lib/consumed";
import { foodPhoto } from "@/lib/food-photo";
import { createPortal } from "react-dom";
import { DialogFrame } from "./ConfirmCard";
import { FoodPhoto } from "./FoodPhoto";

const nf = (v: number, d = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: d });
export const dayTitle = (day: string) =>
  new Date(`${day}T12:00:00Z`)
    .toLocaleDateString("pt-BR", {
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
      timeZone: "UTC",
    })
    .replace(/^./, (c) => c.toUpperCase());
const shortDay = (day: string) => `${day.slice(8)}/${day.slice(5, 7)}`;

/** Foto do que foi consumido; água, micção e dose têm ícone próprio. */
export function IntakeArt({ x, className = "size-10" }: { x: Intake; className?: string }) {
  const Icon =
    x.kind === "miccao"
      ? Toilet
      : x.kind === "dose"
        ? Pill
        : x.kind === "bebida" && !foodPhoto(x.name)
          ? Droplet
          : null;
  if (!Icon) return <FoodPhoto name={x.name} className={className} />;
  return (
    <span className={`nv-in-icon ${className}`} data-kind={x.kind} aria-hidden="true">
      <Icon size={18} />
    </span>
  );
}

const MACROS = [
  ["kcal", "Calorias", "kcal", 0],
  ["protein", "Proteína", "g", 1],
  ["carbs", "Carboidrato", "g", 1],
  ["fat", "Gordura", "g", 1],
] as const;

/** Os nutrientes de um registro (ou a soma de vários). */
export function MacroRow({
  of,
}: {
  of: { kcal: number; protein: number; carbs: number; fat: number };
}) {
  return (
    <dl className="nv-in-macros">
      {MACROS.map(([k, label, unit, d]) => (
        <div key={k}>
          <dt>{label}</dt>
          <dd>
            {nf(of[k], d)} {unit}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Faixa deslizante com cada registro do dia. */
export function IntakeStrip({
  list,
  focus,
  active,
  onPick,
}: {
  list: Intake[];
  focus: Focus;
  active: string | null;
  onPick: (id: string) => void;
}) {
  return (
    <ul className="nv-in-strip" aria-label="Registros do dia">
      {list.map((x) => (
        <li key={x.id}>
          <button type="button" aria-pressed={active === x.id} onClick={() => onPick(x.id)}>
            <IntakeArt x={x} className="size-9" />
            <span>
              <b>{x.name}</b>
              <small>{valueText(focus, x)}</small>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Ficha de um registro, aberta sobre a cena. */
export function IntakeCard({ x, onClose }: { x: Intake; onClose: () => void }) {
  return (
    <div className="nv-in-card" role="group" aria-label={`Detalhes de ${x.name}`}>
      <IntakeArt x={x} className="size-16" />
      <div className="min-w-0 flex-1">
        <p className="font-bold leading-tight">{x.name}</p>
        <p className="text-xs opacity-75">
          {[
            clockOf(x.at),
            amountText(x),
            x.note,
            x.caffeineMg && `${nf(x.caffeineMg)} mg de cafeína`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {(x.kind === "alimento" || x.kcal > 0) && <MacroRow of={x} />}
      </div>
      <button type="button" onClick={onClose} aria-label="Fechar detalhes do registro">
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

/** Lista do dia: cada linha abre os nutrientes daquele registro. `mark` é o registro escolhido na cena. */
export function IntakeList({
  list,
  focus,
  mark = null,
}: {
  list: Intake[];
  focus: Focus;
  mark?: string | null;
}) {
  const [open, setOpen] = useState<string | null>(mark);
  const marked = useRef<HTMLLIElement>(null);
  useEffect(() => {
    // O registro escolhido já aparece aberto e à vista, mesmo no fim de uma lista longa.
    setOpen(mark);
    marked.current?.scrollIntoView?.({ block: "center" });
  }, [mark]);
  const most = Math.max(...list.map((x) => valueIn(focus, x)), 0.001);
  return (
    <ul className="nv-in-list">
      {list.map((x) => {
        const more = x.kind === "alimento" || x.kcal > 0;
        const row = (
          <>
            <IntakeArt x={x} />
            <span className="min-w-0 flex-1">
              <b>
                {x.name}
                {x.id === mark && <em>Você tocou neste</em>}
              </b>
              <small>{[clockOf(x.at), amountText(x), x.note].filter(Boolean).join(" · ")}</small>
              {x.kind !== "dose" && x.kind !== "miccao" && (
                <i style={{ transform: `scaleX(${valueIn(focus, x) / most})` }} />
              )}
            </span>
            <strong>{x.kind === "miccao" && !x.amount ? "" : valueText(focus, x)}</strong>
          </>
        );
        return (
          <li
            key={x.id}
            ref={x.id === mark ? marked : undefined}
            aria-current={x.id === mark || undefined}
          >
            {more ? (
              <button
                type="button"
                aria-expanded={open === x.id}
                onClick={() => setOpen(open === x.id ? null : x.id)}
              >
                {row}
                <ChevronDown size={16} aria-hidden="true" className="nv-in-chevron" />
              </button>
            ) : (
              <div>{row}</div>
            )}
            {open === x.id && <MacroRow of={x} />}
          </li>
        );
      })}
    </ul>
  );
}

const FOCI: [Focus, string][] = [
  ["tudo", "Tudo"],
  ["calorias", "Alimentos"],
  ["bebidas", "Bebidas"],
  ["agua", "Líquidos"],
  ["miccao", "Micção"],
  ["medicacao", "Medicação"],
  ["suplementos", "Suplementos"],
];
const NAMES: Partial<Record<Focus, string>> = {
  proteina: "Proteína",
  carbs: "Carboidrato",
  gordura: "Gordura",
  cafeina: "Cafeína",
  sodio: "Sódio",
  acucar: "Açúcar",
  saturada: "Gordura saturada",
  alcool: "Álcool",
  lactose: "Lactose",
};

/** Tudo o que foi registrado numa data, com setas para andar entre os dias. */
export function DayIntakeDialog({
  days,
  start,
  focus: first = "tudo",
  mark,
  onClose,
}: {
  days: DayMetrics[];
  start: string;
  focus?: Focus;
  /** Registro tocado na animação: abre marcado. */
  mark?: string;
  onClose: () => void;
}) {
  const [day, setDay] = useState(start);
  const [focus, setFocus] = useState<Focus>(first);
  const at = Math.max(
    0,
    days.findIndex((d) => d.day === day),
  );
  const d = days[at];
  const tabs = useMemo(() => {
    const own = FOCI.filter(([f]) => f === "tudo" || f === focus || intakesFor(d, f).length);
    return NAMES[focus] ? [[focus, NAMES[focus]] as [Focus, string], ...own] : own;
  }, [d, focus]);
  const list = intakesFor(d, focus);
  const step = (n: number) => days[at + n] && setDay(days[at + n].day);
  return createPortal(
    <DialogFrame aria-label={`Registros de ${dayTitle(d.day)}`} z={560} onClose={onClose}>
      <section className="nv-day-dlg">
        <header>
          <button type="button" aria-label="Dia anterior" disabled={!at} onClick={() => step(-1)}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <h2>{dayTitle(d.day)}</h2>
          <button
            type="button"
            aria-label="Dia seguinte"
            disabled={at === days.length - 1}
            onClick={() => step(1)}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Fechar" data-focus="" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <MacroRow of={d} />
        <div role="group" aria-label="Tipo de registro" className="nv-day-tabs">
          {tabs.map(([f, label]) => (
            <button key={f} type="button" aria-pressed={f === focus} onClick={() => setFocus(f)}>
              {label}
            </button>
          ))}
        </div>
        <div className="nv-day-body" key={`${d.day}${focus}`}>
          {list.length ? (
            <IntakeList list={list} focus={focus} mark={mark} />
          ) : (
            <p className="nv-day-empty">Nada registrado em {shortDay(d.day)}.</p>
          )}
        </div>
      </section>
    </DialogFrame>,
    document.body,
  );
}

/**
 * Organizador semanal: um compartimento por dia. Cápsula cheia é dose tomada, contorno é dose que
 * faltou, e a tampa do dia escolhido fica aberta.
 */
export function PillBox({
  days,
  kind,
  color,
  active,
  onPick,
}: {
  days: DayMetrics[];
  kind: "medication" | "supplements";
  color: string;
  active: string;
  onPick: (day: string) => void;
}) {
  const end = Math.max(
    7,
    days.findIndex((d) => d.day === active) + 1 > days.length - 7
      ? days.length
      : days.findIndex((d) => d.day === active) + 4,
  );
  return (
    <div className="nv-pillbox" style={{ "--pc": color } as CSSProperties}>
      {days.slice(end - 7, end).map((d) => {
        const { taken, planned } = d[kind];
        const cells = Math.max(taken, planned);
        const on = d.day === active;
        const week = new Date(`${d.day}T12:00:00Z`)
          .toLocaleDateString("pt-BR", { weekday: "short", timeZone: "UTC" })
          .slice(0, 3);
        const said = cells ? `${taken} de ${cells} doses tomadas` : "nenhuma dose prevista";
        return (
          <button
            key={d.day}
            type="button"
            aria-pressed={on}
            aria-label={`${dayTitle(d.day)}: ${said}`}
            onClick={() => onPick(d.day)}
            data-full={cells > 0 && taken >= planned}
          >
            <span className="nv-pill-well" aria-hidden="true">
              {Array.from({ length: Math.min(6, cells) }, (_, i) => (
                <i
                  key={i}
                  data-taken={i < taken}
                  data-round={i % 2 === 1}
                  style={{
                    rotate: `${[-24, 12, 38, -8, 20, -40][i]}deg`,
                    animationDelay: `${i * 70}ms`,
                  }}
                />
              ))}
            </span>
            <span className="nv-pill-lid" aria-hidden="true">
              <b>{week}</b>
            </span>
            <small aria-hidden="true">
              {shortDay(d.day)}
              <em>{cells ? `${taken}/${cells}` : "sem dose"}</em>
            </small>
          </button>
        );
      })}
    </div>
  );
}
