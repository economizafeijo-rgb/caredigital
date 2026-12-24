import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Expand,
  GripVertical,
  Minus,
  PanelTopClose,
  PictureInPicture2,
  Plus,
} from "lucide-react";
import type { ClientSection } from "@/lib/client-pages";
import type { DayMetrics } from "@/lib/day-metrics";
import { METRICS, short, useAreaDays, type MetricKey } from "./area-metrics";
import { DayIntakeDialog } from "./IntakeViews";
import { MenuIcon } from "./MenuIcon";
import { RealObject } from "./objects/RealObject";
import { ToolBody, ToolRing } from "./ToolWidget";
import { useQuickWater } from "./useQuickWater";
import { openScene } from "./SceneButton";
import { deltaText, kgText, weightNow } from "./useBodyLive";
import {
  isTool,
  moveKey,
  widgetColor,
  widgetOf,
  widgetValue,
  type Spot,
  type WidgetKey,
  type WidgetLayout,
  type WidgetValue,
} from "./widgets";

export type WidgetShared = {
  patientId: string;
  ownerId: string;
  waterTarget: number | null;
  revision: number;
  layout: WidgetLayout;
  change: (edit: (l: WidgetLayout) => WidgetLayout) => void;
  onOpen: (area: ClientSection) => void;
  /** O quadro aberto por cima fecha quando um widget é solto na tela. */
  onRelease?: () => void;
};
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const EASE = "cubic-bezier(0.23, 1, 0.32, 1)";

type Body = {
  patientId: string;
  days: DayMetrics[] | null;
  onOpen: (area: ClientSection) => void;
  onDay: (day: string) => void;
};
/** O que o botão do widget faz em cada serviço, dito no próprio botão. */
const DO: Partial<Record<MetricKey, string>> = {
  calorias: "Registrar refeição",
  sodio: "Ver refeições",
  acucar: "Ver refeições",
  medicacao: "Ver doses",
  suplementos: "Ver doses",
  metas: "Ver metas",
  sono: "Registrar noite",
  atividade: "Iniciar atividade",
  peso: "Registrar peso",
  miccao: "Registrar",
  cafeina: "Registrar",
  lactose: "Registrar",
  alcool: "Registrar",
};
export function WidgetBody({ id, ...p }: Body & { id: WidgetKey }) {
  return isTool(id) ? <ToolBody id={id} /> : <MetricBody id={id} {...p} />;
}
/** Miolo do widget: objeto real, valor do dia, os últimos 7 dias tocáveis e a ação do serviço. */
function MetricBody({ id, days, onOpen, onDay, patientId }: Body & { id: MetricKey }) {
  const v: WidgetValue = widgetValue(id, days);
  const water = useQuickWater(patientId);
  const kg = weightNow.use();
  const live = id === "peso" && kg?.patientId === patientId ? kg : null;
  const w = widgetOf(id);
  const m = METRICS[id];
  const week = (days ?? []).slice(-7);
  const top = Math.max(1, ...week.map((d) => m.get(d) ?? 0));
  return (
    <>
      <div className="nv-wg-main" data-scene={id}>
        {w.object && (
          <RealObject
            kind={w.object}
            level={Math.min(1, v.ratio ?? 0)}
            color={m.color}
            text={live ? live.kg.toFixed(1) : v.objectText}
            label={`${w.title}: ${v.text}`}
            className="nv-wg-object"
            fallback={<MenuIcon name={w.art} size={48} />}
          />
        )}
        <button
          type="button"
          onClick={() => onOpen(w.area)}
          aria-label={`${w.title}: ${v.text}. Abrir área`}
        >
          <strong>{v.text}</strong>
          <small>{live ? `agora ${kgText(live.kg)} kg (${deltaText(live.delta)})` : v.sub}</small>
        </button>
      </div>
      <div className="nv-wg-week">
        {week.map((d) => {
          const n = m.get(d);
          return (
            <button
              key={d.day}
              type="button"
              disabled={!m.focus}
              onClick={() => onDay(d.day)}
              aria-label={`${short(d.day)}: ${n === null ? "sem registro" : n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}`}
              title={short(d.day)}
            >
              <i
                data-empty={n === null}
                style={{ height: `${n === null ? 8 : Math.max(12, (n / top) * 100)}%` }}
              />
            </button>
          );
        })}
      </div>
      <div className="nv-wg-do">
        {id === "agua" ? (
          [200, 300].map((ml) => (
            <button
              key={ml}
              type="button"
              disabled={water.busy}
              onClick={() => void water.add(ml)}
              aria-label={`Registrar ${ml} ml de água`}
            >
              +{ml}
            </button>
          ))
        ) : (
          <button type="button" onClick={() => onOpen(w.area)}>
            {DO[id] ?? "Abrir"} <ArrowRight size={14} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          data-icon=""
          onClick={() => openScene(id)}
          aria-label={`Ver ${w.title} em tela cheia`}
          title="Ver em tela cheia"
        >
          <Expand size={14} aria-hidden="true" />
        </button>
      </div>
    </>
  );
}

/** Quadro de widgets da visão geral: arrasta para reordenar, minimiza e solta na tela. */
export function WidgetBoard(p: WidgetShared) {
  const { layout, change, onOpen } = p;
  const { days, failed } = useAreaDays(p.patientId, p.ownerId, p.waterTarget, p.revision);
  const [day, setDay] = useState<{ day: string; id: MetricKey } | null>(null);
  const grid = useRef<HTMLUListElement>(null);
  const drag = useRef<{ id: WidgetKey; gx: number; gy: number; px: number; py: number } | null>(
    null,
  );
  const [held, setHeld] = useState<WidgetKey | null>(null);
  const spots = useRef(new Map<string, { x: number; y: number }>());

  const isMini = (k: WidgetKey) => layout.mini[k] === true;
  const shown = layout.order.filter((k) => !layout.floats[k] && !isMini(k));
  const tray = layout.order.filter((k) => !layout.floats[k] && isMini(k));
  const out = layout.order.filter((k) => layout.floats[k]);

  const follow = () => {
    const d = drag.current;
    const box = grid.current;
    const el = d && box?.querySelector<HTMLElement>(`[data-id="${d.id}"]`);
    if (!d || !box || !el) return;
    const r = box.getBoundingClientRect();
    el.style.transform = `translate(${d.px - r.left - d.gx - el.offsetLeft}px, ${d.py - r.top - d.gy - el.offsetTop}px) scale(1.03)`;
  };
  // Os vizinhos deslizam até o novo lugar em vez de pular.
  useLayoutEffect(() => {
    const next = new Map<string, { x: number; y: number }>();
    grid.current?.querySelectorAll<HTMLElement>("[data-id]").forEach((el) => {
      const id = el.dataset.id as string;
      const now = { x: el.offsetLeft, y: el.offsetTop };
      const was = spots.current.get(id);
      next.set(id, now);
      if (!was || id === drag.current?.id || (was.x === now.x && was.y === now.y) || calm()) return;
      el.animate?.(
        [{ transform: `translate(${was.x - now.x}px, ${was.y - now.y}px)` }, { transform: "none" }],
        { duration: 240, easing: EASE },
      );
    });
    spots.current = next;
    follow();
  });

  const grab = (id: WidgetKey) => (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button || (e.target as HTMLElement).closest("button:not([data-grip])")) return;
    const el = e.currentTarget.closest<HTMLElement>("[data-id]");
    if (!el) return;
    const r = el.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      id,
      gx: e.clientX - r.left,
      gy: e.clientY - r.top,
      px: e.clientX,
      py: e.clientY,
    };
    setHeld(id);
  };
  const move = (e: ReactPointerEvent) => {
    const d = drag.current;
    const box = grid.current;
    if (!d || !box) return;
    d.px = e.clientX;
    d.py = e.clientY;
    follow();
    const r = box.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const over = [...box.querySelectorAll<HTMLElement>("[data-id]")].find(
      (el) =>
        el.dataset.id !== d.id &&
        x > el.offsetLeft &&
        x < el.offsetLeft + el.offsetWidth &&
        y > el.offsetTop &&
        y < el.offsetTop + el.offsetHeight,
    );
    if (!over) return;
    const to = layout.order.indexOf(over.dataset.id as WidgetKey);
    if (to !== layout.order.indexOf(d.id)) {
      navigator.vibrate?.(6);
      change((l) => ({ ...l, order: moveKey(l.order, d.id, to) }));
    }
  };
  const drop = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    setHeld(null);
    const el = grid.current?.querySelector<HTMLElement>(`[data-id="${d.id}"]`);
    if (!el) return;
    const from = el.style.transform;
    el.style.transform = "";
    if (!calm())
      el.animate?.([{ transform: from }, { transform: "none" }], { duration: 220, easing: EASE });
  };
  const nudge = (id: WidgetKey) => (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const near = shown[shown.indexOf(id) + step];
    if (near) change((l) => ({ ...l, order: moveKey(l.order, id, l.order.indexOf(near)) }));
  };
  const setMini = (id: WidgetKey, on: boolean) =>
    change((l) => ({ ...l, mini: { ...l.mini, [id]: on } }));
  const release = (id: WidgetKey) =>
    change((l) => {
      const n = Object.keys(l.floats).length;
      // Canto direito, um abaixo do outro; no celular já nasce como bolha para não cobrir a tela.
      const small = window.innerWidth < 1024;
      const rows = small ? 5 : 2;
      const spot = {
        x: Math.max(0, 1 - Math.floor(n / rows) * 0.22),
        y: small ? 0.15 + (n % rows) * 0.17 : 0.12 + (n % rows) * 0.5,
        small,
      };
      return { ...l, floats: { ...l.floats, [id]: spot } };
    });
  const letGo = (id: WidgetKey) => {
    release(id);
    p.onRelease?.();
  };

  return (
    <section aria-label="Meus widgets" className="nv-wg-board" data-fit-list="">
      <div className="nv-wg-bar">
        <p>
          <b>Meus widgets</b>
          <span>Arraste pelo título para mudar de lugar.</span>
        </p>
        <div role="group" aria-label="Widgets minimizados" className="nv-wg-tray">
          {tray.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setMini(k, false)}
              aria-label={`Abrir widget ${widgetOf(k).title}`}
            >
              <MenuIcon name={widgetOf(k).art} size={20} />
              {widgetOf(k).title}
              <Plus size={14} aria-hidden="true" />
            </button>
          ))}
          {out.map((k) => (
            <button
              key={k}
              type="button"
              data-out=""
              onClick={() =>
                change((l) => {
                  const { [k]: _, ...floats } = l.floats;
                  return { ...l, floats };
                })
              }
              aria-label={`Trazer ${widgetOf(k).title} de volta ao quadro`}
            >
              <MenuIcon name={widgetOf(k).art} size={20} />
              {widgetOf(k).title}
              <PanelTopClose size={14} aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
      {failed && !days ? (
        <p className="p-6 text-center text-sm text-muted-foreground">
          Não foi possível ler os seus registros agora.
        </p>
      ) : (
        <ul ref={grid} className="nv-wg-grid">
          {shown.map((k) => (
            <li
              key={k}
              data-id={k}
              data-held={held === k || undefined}
              className="nv-wg"
              style={{ "--wc": widgetColor(k) } as CSSProperties}
            >
              <header
                onPointerDown={grab(k)}
                onPointerMove={move}
                onPointerUp={drop}
                onPointerCancel={drop}
              >
                <button
                  type="button"
                  data-grip=""
                  onKeyDown={nudge(k)}
                  aria-label={`Mover ${widgetOf(k).title}. Use as setas do teclado`}
                >
                  <GripVertical size={15} aria-hidden="true" />
                </button>
                <h3>{widgetOf(k).title}</h3>
                <button
                  type="button"
                  onClick={() => letGo(k)}
                  aria-label={`Soltar ${widgetOf(k).title} na tela`}
                  title="Soltar na tela"
                >
                  <PictureInPicture2 size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setMini(k, true)}
                  aria-label={`Minimizar ${widgetOf(k).title}`}
                  title="Minimizar"
                >
                  <Minus size={16} aria-hidden="true" />
                </button>
              </header>
              <WidgetBody
                id={k}
                patientId={p.patientId}
                days={days}
                onOpen={onOpen}
                onDay={(d) => !isTool(k) && setDay({ day: d, id: k })}
              />
            </li>
          ))}
          {!shown.length && (
            <li className="nv-wg-none">Tudo minimizado. Toque num nome acima para abrir.</li>
          )}
        </ul>
      )}
      {day && days && (
        <DayIntakeDialog
          days={days}
          start={day.day}
          focus={METRICS[day.id].focus}
          onClose={() => setDay(null)}
        />
      )}
    </section>
  );
}

/** Widget minimizado: anel de progresso com o valor do momento. */
export function Bubble({
  id,
  days,
  handle,
  className = "nv-wg-bubble",
  onClick,
  pressed,
}: {
  id: WidgetKey;
  days: DayMetrics[] | null;
  handle?: Record<string, unknown>;
  className?: string;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  pressed?: boolean;
}) {
  const w = widgetOf(id);
  const draw = (v: { text: string; ratio: number | null }) => (
    <button
      type="button"
      data-grip=""
      className={className}
      style={
        {
          "--wc": widgetColor(id),
          "--p": `${Math.min(1, v.ratio ?? 0) * 100}%`,
        } as CSSProperties
      }
      aria-label={`${w.title}: ${v.text}. Abrir widget`}
      aria-pressed={pressed}
      title={w.title}
      {...handle}
      onClick={onClick}
    >
      <MenuIcon name={w.art} size={24} />
      <span>{v.text === "Sem registro" ? "Sem dado" : v.text}</span>
    </button>
  );
  return isTool(id) ? <ToolRing id={id}>{draw}</ToolRing> : draw(widgetValue(id, days));
}

/** Um widget solto: segue a pessoa por todas as áreas, gruda na lateral e vira bolha ao minimizar. */
export function Floating({
  spot,
  title,
  onMove,
  children,
}: {
  spot: Spot;
  title: string;
  onMove: (x: number, y: number) => void;
  children: (handle: Record<string, unknown>, moved: () => boolean) => ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ dx: number; dy: number; moved: number; x: number; y: number } | null>(null);
  const was = useRef(false);
  const room = () => {
    const el = ref.current;
    const phone = window.innerWidth < 1024;
    const top = 64;
    return {
      top,
      left: 8,
      w: Math.max(1, window.innerWidth - (el?.offsetWidth ?? 0) - 16),
      h: Math.max(1, window.innerHeight - (el?.offsetHeight ?? 0) - top - (phone ? 92 : 12)),
    };
  };
  const place = () => {
    const el = ref.current;
    if (!el || drag.current) return;
    const r = room();
    el.style.transform = `translate(${r.left + spot.x * r.w}px, ${r.top + spot.y * r.h}px)`;
  };
  useLayoutEffect(place);
  useEffect(() => {
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  });
  const handle = {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.button || (e.target as HTMLElement).closest("button:not([data-grip])")) return;
      const r = ref.current?.getBoundingClientRect();
      if (!r) return;
      was.current = false;
      drag.current = {
        dx: e.clientX - r.left,
        dy: e.clientY - r.top,
        moved: 0,
        x: r.left,
        y: r.top,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      if (ref.current) ref.current.dataset.held = "";
    },
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d || !ref.current) return;
      const x = e.clientX - d.dx;
      const y = e.clientY - d.dy;
      d.moved += Math.abs(x - d.x) + Math.abs(y - d.y);
      d.x = x;
      d.y = y;
      ref.current.style.transform = `translate(${x}px, ${y}px)`;
    },
    onPointerUp: () => {
      const d = drag.current;
      drag.current = null;
      delete ref.current?.dataset.held;
      if (!d) return;
      was.current = d.moved > 6;
      if (!was.current) return place();
      const r = room();
      const x = Math.max(0, Math.min(1, (d.x - r.left) / r.w));
      // Perto da lateral, encosta nela.
      onMove(x < 0.12 ? 0 : x > 0.88 ? 1 : x, Math.max(0, Math.min(1, (d.y - r.top) / r.h)));
    },
    onPointerCancel: () => {
      drag.current = null;
      delete ref.current?.dataset.held;
      place();
    },
    onKeyDown: (e: KeyboardEvent) => {
      const by = {
        ArrowLeft: [-0.05, 0],
        ArrowRight: [0.05, 0],
        ArrowUp: [0, -0.05],
        ArrowDown: [0, 0.05],
      }[e.key];
      if (!by) return;
      e.preventDefault();
      onMove(Math.max(0, Math.min(1, spot.x + by[0])), Math.max(0, Math.min(1, spot.y + by[1])));
    },
  };
  return (
    <div ref={ref} role="group" aria-label={`Widget ${title}`} className="nv-wg-float">
      {children(handle, () => was.current)}
    </div>
  );
}

export function WidgetLayer(p: WidgetShared) {
  const { layout, change, onOpen } = p;
  const keys = layout.order.filter((k) => layout.floats[k]);
  const { days } = useAreaDays(p.patientId, p.ownerId, p.waterTarget, p.revision);
  const [day, setDay] = useState<{ day: string; id: MetricKey } | null>(null);
  if (!keys.length || typeof document === "undefined") return null;
  const edit = (k: WidgetKey, s: Partial<Spot> | null) =>
    change((l) => {
      const { [k]: old, ...rest } = l.floats;
      return { ...l, floats: s && old ? { ...l.floats, [k]: { ...old, ...s } } : rest };
    });
  return createPortal(
    <>
      {keys.map((k) => {
        const spot = layout.floats[k] as Spot;
        const w = widgetOf(k);
        return (
          <Floating key={k} spot={spot} title={w.title} onMove={(x, y) => edit(k, { x, y })}>
            {(handle, moved) =>
              spot.small ? (
                <Bubble
                  id={k}
                  days={days}
                  handle={handle}
                  onClick={() => !moved() && edit(k, { small: false })}
                />
              ) : (
                <div className="nv-wg" style={{ "--wc": widgetColor(k) } as CSSProperties}>
                  <header {...handle}>
                    <button
                      type="button"
                      data-grip=""
                      aria-label={`Mover ${w.title}. Use as setas do teclado`}
                    >
                      <GripVertical size={15} aria-hidden="true" />
                    </button>
                    <h3>{w.title}</h3>
                    <button
                      type="button"
                      onClick={() => edit(k, null)}
                      aria-label={`Guardar ${w.title} no quadro`}
                      title="Guardar no quadro"
                    >
                      <PanelTopClose size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => edit(k, { small: true })}
                      aria-label={`Minimizar ${w.title}`}
                      title="Minimizar"
                    >
                      <Minus size={16} aria-hidden="true" />
                    </button>
                  </header>
                  <WidgetBody
                    id={k}
                    patientId={p.patientId}
                    days={days}
                    onOpen={onOpen}
                    onDay={(d) => !isTool(k) && setDay({ day: d, id: k })}
                  />
                </div>
              )
            }
          </Floating>
        );
      })}
      {day && days && (
        <DayIntakeDialog
          days={days}
          start={day.day}
          focus={METRICS[day.id].focus}
          onClose={() => setDay(null)}
        />
      )}
    </>,
    document.body,
  );
}
