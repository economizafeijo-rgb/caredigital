import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { LayoutGrid, PanelRightClose, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { acreDateKey } from "@/lib/acre-time";
import { dueId, fireAlert, flushSnoozed, holdCareHub, SERVICE_OF } from "@/lib/alerts";
import { EXCESS, isOver } from "@/lib/excess";
import { PulseSheet } from "./WeightPulseSheet";
import { todayExcesses, useBodyLive, weightNow } from "./useBodyLive";
import {
  findPatientLink,
  loadQuickTimer,
  nextCare,
  openArea,
  quickTimer,
  OPEN_AREA,
  pulseOpen,
  sceneOpen,
  setQuickTimer,
  waterGoal,
  type NextCare,
  type PatientLink,
  type SceneKey,
} from "@/lib/care-now";
import { mealAnswersTask, type ReminderTask } from "@/lib/care-reminders";
import { CARE_CHANGED_EVENT, watchCareWrites } from "@/lib/care-sync";
import { cookFoodById } from "@/lib/cooking-times";
import { acreDayHour } from "@/lib/day-metrics";
import { cookAlertId, loadCookTimers } from "@/hooks/use-cook-timers";
import { DialogFrame } from "./ConfirmCard";
import { openScene } from "./SceneButton";
import { useAreaDays } from "./area-metrics";
import { useNextUps, type NextUps } from "./useNextUps";
import { Bubble, Floating, WidgetBoard, WidgetBody, WidgetLayer } from "./WidgetBoard";
import { DayIntakeDialog } from "./IntakeViews";
import { isTool, useWidgets, widgetColor, widgetOf, type WidgetKey } from "./widgets";
import { METRICS, type MetricKey } from "./area-metrics";

const SceneFull = lazy(() => import("./SceneFull").then((m) => ({ default: m.SceneFull })));

const UPS: [keyof NextUps, NextCare["service"], string][] = [
  ["med", "medicacao", "Hora da medicação"],
  ["supl", "suplementos", "Hora do suplemento"],
  ["agua", "hidratacao", "Hora de beber água"],
  ["refeicao", "alimentacao", "Hora da refeição"],
  ["exercicio", "atividade", "Hora de se mexer"],
  ["sono", "sono", "Hora de desacelerar"],
];
const LATE_MS = 10 * 60_000;

/** Tarefas programadas de hoje que ainda esperam resposta. */
async function openTasks(link: PatientLink): Promise<ReminderTask[]> {
  const db = supabase as any;
  const from = `${acreDateKey()}T00:00:00-05:00`;
  const until = new Date(Date.parse(from) + 86_400_000).toISOString();
  const own = (table: string, cols: string) =>
    db.from(table).select(cols).eq("patient_id", link.patientId).eq("owner_id", link.ownerId);
  const tasks = await own(
    "care_daily_checklist",
    "id,patient_id,title,category,scheduled_at,completed_at",
  )
    .gte("scheduled_at", new Date(from).toISOString())
    .lt("scheduled_at", until)
    .in("category", ["medicacao", "hidratacao", "refeicao", "outro"])
    .order("scheduled_at", { ascending: true })
    .limit(120);
  const open = ((tasks.data ?? []) as ReminderTask[]).filter((t) => !t.completed_at);
  if (!open.length) return [];
  const ids = open.map((t) => t.id);
  const [resolved, water, meals] = await Promise.all([
    own("care_task_resolutions", "task_id,status").in("task_id", ids).limit(120),
    own("care_hydration_responses", "task_id,response").in("task_id", ids).limit(120),
    own("care_activity_log", "happened_at")
      .eq("category", "refeicao")
      .eq("event_type", "logged")
      .gte("happened_at", new Date(from).toISOString())
      .limit(120),
  ]);
  // Sem saber o que já foi respondido, é melhor calar do que cobrar de novo.
  if (resolved.error || water.error || meals.error) return [];
  const done = new Set<string>(
    [...(resolved.data ?? []), ...(water.data ?? [])].map((r: { task_id: string }) => r.task_id),
  );
  const times = (meals.data ?? []).map((r: { happened_at: string }) => Date.parse(r.happened_at));
  return open.filter((t) => !done.has(t.id) && !mealAnswersTask(t, times));
}

/** Vigia dos horários: roda em qualquer tela e avisa uma vez por cuidado. */
function useCareWatch(link: PatientLink, waterTarget: number, revision: number) {
  const ups = useNextUps(link.patientId, link.ownerId, waterTarget, revision);
  const [tasks, setTasks] = useState<ReminderTask[]>([]);
  useEffect(() => holdCareHub(), []);
  useEffect(() => {
    let on = true;
    openTasks(link).then(
      (t) => on && setTasks(t),
      () => undefined,
    );
    return () => {
      on = false;
    };
  }, [link, revision]);

  useEffect(() => {
    const day = acreDateKey();
    const list: NextCare[] = UPS.flatMap(([key, service, title]) => {
      const up = ups?.[key];
      if (!up) return [];
      // A água é uma sugestão recalculada a cada instante: vale um aviso por copo registrado.
      const id = key === "agua" ? `hidratacao:${up.from ?? day}` : dueId(service, up.at);
      return [{ id, service, title, detail: up.detail, at: up.at }];
    });
    for (const t of tasks) {
      const at = Date.parse(t.scheduled_at);
      const service = SERVICE_OF[t.category] ?? "agenda";
      if (!Number.isFinite(at) || at < Date.now() - 60 * 60_000) continue;
      const id = dueId(service, at);
      const same = list.find((c) => c.id === id);
      if (same) continue;
      const up = UPS.find(([, s]) => s === service);
      list.push({ id, service, title: up?.[2] ?? "Hora do seu cuidado", detail: t.title, at });
    }
    nextCare.set(list.sort((a, b) => a.at - b.at));
  }, [ups, tasks]);

  useEffect(() => {
    loadQuickTimer();
    const tick = () => {
      const now = Date.now();
      flushSnoozed(now);
      for (const c of nextCare.get()) {
        const late = now - c.at;
        if (late < 0 || late > LATE_MS) continue;
        // Sem horário combinado, água não interrompe a madrugada.
        if (c.service === "hidratacao" && acreDayHour(now).hour < 7) continue;
        fireAlert(c.service === "sono" ? { ...c, at: now, action: "Ver sono" } : { ...c, at: now });
      }
      const quick = quickTimer.get();
      if (quick && quick.endsAt <= now) {
        setQuickTimer(null);
        if (now - quick.endsAt < 5 * 60_000)
          fireAlert({
            id: `timer:${quick.endsAt}`,
            service: "cozinha",
            title: "Tempo concluído",
            detail: `Seu temporizador de ${Math.round(quick.total / 60_000)} min terminou.`,
          });
      }
      for (const t of loadCookTimers(link.patientId)) {
        if (t.status !== "running" || t.endsAt > now || now - t.endsAt > 2 * 60_000) continue;
        fireAlert({
          id: cookAlertId(t.id, t.endsAt),
          service: "cozinha",
          title: "Tempo de preparo concluído",
          detail: `${cookFoodById.get(t.foodId)?.name ?? "Preparo"} está pronto.`,
        });
      }
    };
    // Com duas abas abertas, quem está à vista avisa primeiro; a escondida espera um pouco.
    let wait: number | undefined;
    const timer = window.setInterval(() => {
      if (!document.hidden) tick();
      else wait = window.setTimeout(tick, 1500);
    }, 1000);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(wait);
    };
  }, [link.patientId]);
}

/** Meta de água: a da visão geral quando ela está aberta; fora dela, a guardada no banco. */
function useWaterTarget(link: PatientLink, revision: number) {
  const goal = waterGoal.use();
  const mine = goal?.patientId === link.patientId ? goal : null;
  const known = Boolean(mine);
  useEffect(() => {
    let on = true;
    // A visão geral costuma publicar a meta logo; sem ela, consulta daqui.
    const t = window.setTimeout(
      () => {
        if (window.location.pathname.startsWith("/cliente") && known) return;
        (supabase as any).rpc("care_sync_hydration_goal", { p_patient_id: link.patientId }).then(
          (r: any) =>
            on &&
            !r.error &&
            waterGoal.set({ patientId: link.patientId, ml: Number(r.data?.target_ml) || null }),
          () => undefined,
        );
      },
      known ? 0 : 1200,
    );
    return () => {
      on = false;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link.patientId, revision]);
  return mine?.ml ?? null;
}

/** Toque em qualquer animação marcada com `data-scene` abre a cena em tela cheia. */
function useSceneTaps() {
  useEffect(() => {
    let from: { x: number; y: number; el: Element | null } | null = null;
    const find = (t: EventTarget | null) => {
      if (!(t instanceof Element)) return null;
      if (t.closest("button,a,input,select,textarea,[role=slider],.lv-hero-chart,.lv-hero-list"))
        return null;
      return t.closest("[data-scene]");
    };
    const down = (e: PointerEvent) => {
      from = e.button ? null : { x: e.clientX, y: e.clientY, el: find(e.target) };
    };
    const up = (e: PointerEvent) => {
      const el = from?.el;
      const near = from && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 8;
      from = null;
      if (!(el instanceof HTMLElement) || !near || !el.dataset.scene) return;
      openScene(el.dataset.scene as SceneKey, el.dataset.sceneDay);
    };
    const drop = () => {
      from = null;
    };
    document.addEventListener("pointerdown", down);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", drop);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", drop);
    };
  }, []);
}

/** Central do cliente em todas as telas: horários, widgets e animações em tela cheia. */
export default function CareHub({ rail }: { rail: boolean }) {
  const [link, setLink] = useState<PatientLink | null>(null);
  useEffect(() => {
    let on = true;
    findPatientLink().then(
      (l) => on && setLink(l),
      () => undefined,
    );
    return () => {
      on = false;
    };
  }, []);
  return link ? <Hub link={link} rail={rail} /> : null;
}

/** Mantém o peso estimado publicado para todas as telas e avisa quando um limite é passado. */
function useBodyWatch(link: PatientLink) {
  const { body } = useBodyLive(link.patientId, link.ownerId, 2500);
  const seen = useRef<string[] | null>(null);
  useEffect(() => {
    if (!body) return;
    const { live } = body;
    weightNow.set(
      live && {
        patientId: link.patientId,
        kg: live.kg,
        delta: live.delta,
        anchorDay: live.anchor.day,
        live,
        today: body.days[body.days.length - 1],
        at: body.at,
      },
    );
    const day = body.days[body.days.length - 1].day;
    const over = todayExcesses(body).filter(isOver);
    // Na primeira leitura só anota o que já passou: o aviso é para o que acabou de acontecer.
    const before = seen.current;
    seen.current = over.map((e) => day + e.key);
    if (!before) return;
    // Na área do cliente, o guarda da alimentação já avisa sobre sal e açúcar.
    const guarded = window.location.pathname.startsWith("/cliente");
    for (const e of over) {
      if (before.includes(day + e.key)) continue;
      const mine = e.key === "alcool" || e.key === "cafeina" || e.key === "lactose";
      if (!mine && (guarded || (e.key !== "sal" && e.key !== "acucar"))) continue;
      const info = EXCESS[e.key];
      fireAlert({
        id: `limite:${e.key}:${day}`,
        service: "limite",
        title: `${info.label} acima do limite`,
        detail: info.help,
      });
    }
  }, [body, link.patientId]);
}

function Hub({ link, rail }: { link: PatientLink; rail: boolean }) {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const bump = () => setRevision((n) => n + 1);
    const back = () => !document.hidden && bump();
    const stop = watchCareWrites();
    const t = window.setInterval(back, 3 * 60_000);
    window.addEventListener(CARE_CHANGED_EVENT, bump);
    window.addEventListener("nv-intake-changed", bump);
    document.addEventListener("visibilitychange", back);
    return () => {
      stop();
      window.clearInterval(t);
      window.removeEventListener(CARE_CHANGED_EVENT, bump);
      window.removeEventListener("nv-intake-changed", bump);
      document.removeEventListener("visibilitychange", back);
    };
  }, []);
  const waterTarget = useWaterTarget(link, revision);
  useCareWatch(link, waterTarget ?? 0, revision);
  useSceneTaps();
  useBodyWatch(link);
  const { layout, change } = useWidgets(link.patientId);
  const { days } = useAreaDays(link.patientId, link.ownerId, waterTarget, 0);
  const scene = sceneOpen.use();
  const [board, setBoard] = useState(false);
  const pulse = pulseOpen.use();
  // Ir para uma área fecha o que está por cima dela, venha o toque de onde vier.
  useEffect(() => {
    const leave = () => {
      setBoard(false);
      pulseOpen.set(false);
    };
    window.addEventListener(OPEN_AREA, leave);
    return () => {
      window.removeEventListener(OPEN_AREA, leave);
      pulseOpen.set(false);
    };
  }, []);
  const shared = {
    patientId: link.patientId,
    ownerId: link.ownerId,
    waterTarget,
    revision: 0,
    layout,
    change,
    onOpen: openArea,
  };
  const float = (id: WidgetKey, x: number, y: number) =>
    change((l) => ({ ...l, floats: { ...l.floats, [id]: { x, y, small: false } } }));

  return (
    <>
      {rail && !layout.hidden && (
        <Rail
          order={layout.order.filter((k) => !layout.floats[k])}
          days={days}
          patientId={link.patientId}
          onAll={() => setBoard(true)}
          onHide={() => change((l) => ({ ...l, hidden: true }))}
          onFloat={float}
        />
      )}
      <WidgetLayer {...shared} />
      {createPortal(
        <div className={rail && !layout.hidden ? "xl:hidden" : ""}>
          <Floating
            spot={layout.dock ?? { x: 1, y: 0.92, small: true }}
            title="Widgets"
            onMove={(x, y) => change((l) => ({ ...l, dock: { x, y, small: true } }))}
          >
            {(handle, moved) => (
              <button
                type="button"
                data-grip=""
                className="nv-wg-launch"
                aria-label="Abrir meus widgets"
                {...handle}
                onClick={() => !moved() && setBoard(true)}
              >
                <LayoutGrid size={20} aria-hidden="true" />
                <span>Widgets</span>
              </button>
            )}
          </Floating>
        </div>,
        document.body,
      )}
      {pulse && <PulseSheet over onClose={() => pulseOpen.set(false)} />}
      {/* O quadro dá lugar à tela do peso ou à cena e volta quando ela fecha. */}
      {board &&
        !pulse &&
        !scene &&
        createPortal(
          <DialogFrame aria-label="Meus widgets" z={480} onClose={() => setBoard(false)}>
            <section className="nv-wg-sheet">
              <button
                type="button"
                className="nv-wg-x"
                aria-label="Fechar widgets"
                data-focus=""
                onClick={() => setBoard(false)}
              >
                <X size={18} />
              </button>
              <WidgetBoard
                {...shared}
                onRelease={() => setBoard(false)}
                onOpen={(a) => {
                  setBoard(false);
                  openArea(a);
                }}
              />
              {layout.hidden && (
                <button
                  type="button"
                  className="nv-wg-show max-xl:!hidden"
                  onClick={() => {
                    setBoard(false);
                    change((l) => ({ ...l, hidden: false }));
                  }}
                >
                  Mostrar a barra de widgets na lateral
                </button>
              )}
            </section>
          </DialogFrame>,
          document.body,
        )}
      {scene && (
        <Suspense fallback={null}>
          <SceneFull link={link} days={days} />
        </Suspense>
      )}
    </>
  );
}

/** Barra lateral de widgets: todos à vista. Tocar abre o cartão; arrastar para fora solta na tela. */
function Rail({
  order,
  days,
  patientId,
  onAll,
  onHide,
  onFloat,
}: {
  order: WidgetKey[];
  days: ReturnType<typeof useAreaDays>["days"];
  patientId: string;
  onAll: () => void;
  onHide: () => void;
  onFloat: (id: WidgetKey, x: number, y: number) => void;
}) {
  const [peek, setPeek] = useState<{ id: WidgetKey; y: number } | null>(null);
  const [day, setDay] = useState<{ day: string; id: MetricKey } | null>(null);
  const [ghost, setGhost] = useState<{ id: WidgetKey; x: number; y: number } | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!peek) return undefined;
    const out = (e: Event) =>
      !(e.target as HTMLElement).closest?.(".nv-rail-w,.nv-rail-peek,[role=dialog]") &&
      setPeek(null);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setPeek(null);
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", out);
      document.removeEventListener("keydown", esc);
    };
  }, [peek]);
  const put = (id: WidgetKey, x: number, y: number) =>
    onFloat(
      id,
      Math.max(0, Math.min(1, (x - 100) / Math.max(1, window.innerWidth - 216))),
      Math.max(0, Math.min(1, (y - 76) / Math.max(1, window.innerHeight - 290))),
    );
  const drag = (id: WidgetKey) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      dragged.current = false;
      if (e.button) return;
      start.current = { x: e.clientX, y: e.clientY };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      const s = start.current;
      if (!s || (!ghost && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 8)) return;
      dragged.current = true;
      setPeek(null);
      setGhost({ id, x: e.clientX, y: e.clientY });
    },
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
      start.current = null;
      if (!ghost) return;
      setGhost(null);
      const edge = box.current?.getBoundingClientRect().left ?? window.innerWidth;
      if (e.clientX < edge) put(id, e.clientX, e.clientY);
    },
    onPointerCancel: () => {
      start.current = null;
      setGhost(null);
    },
  });
  const shown = peek && widgetOf(peek.id);
  return (
    <aside ref={box} aria-label="Barra de widgets" className="nv-rail-w">
      <button type="button" onClick={onAll} title="Ver todos os widgets" className="nv-rail-all">
        <LayoutGrid size={18} aria-hidden="true" />
        <span>Widgets</span>
      </button>
      <div>
        {order.map((k) => (
          <Bubble
            key={k}
            id={k}
            days={days}
            className="nv-rail-b"
            pressed={peek?.id === k}
            handle={drag(k)}
            onClick={(e) => {
              if (dragged.current) return;
              if (k === "pesovivo") {
                setPeek(null);
                pulseOpen.set(true);
                return;
              }
              const r = e.currentTarget.getBoundingClientRect();
              setPeek(
                peek?.id === k ? null : { id: k, y: Math.min(r.top, window.innerHeight - 236) },
              );
            }}
          />
        ))}
      </div>
      <button
        type="button"
        onClick={onHide}
        aria-label="Recolher barra de widgets"
        title="Recolher barra"
        className="nv-rail-hide"
      >
        <PanelRightClose size={17} />
      </button>
      {peek &&
        shown &&
        createPortal(
          <div className="nv-rail-peek" style={{ top: peek.y }}>
            <div className="nv-wg" style={{ "--wc": widgetColor(peek.id) } as CSSProperties}>
              <header>
                <h3 className="pl-2">{shown.title}</h3>
                <button
                  type="button"
                  className="!w-auto px-2 text-xs font-semibold"
                  onClick={() => {
                    put(peek.id, window.innerWidth - 230, peek.y + 20);
                    setPeek(null);
                  }}
                >
                  Soltar na tela
                </button>
                <button type="button" aria-label="Fechar widget" onClick={() => setPeek(null)}>
                  <X size={15} />
                </button>
              </header>
              <WidgetBody
                id={peek.id}
                patientId={patientId}
                days={days}
                onOpen={(a) => {
                  setPeek(null);
                  openArea(a);
                }}
                onDay={(d) => !isTool(peek.id) && setDay({ day: d, id: peek.id as MetricKey })}
              />
            </div>
          </div>,
          document.body,
        )}
      {ghost &&
        createPortal(
          <div
            aria-hidden="true"
            className="nv-rail-ghost"
            style={
              {
                transform: `translate(${ghost.x - 100}px, ${ghost.y - 20}px)`,
                "--wc": widgetColor(ghost.id),
              } as CSSProperties
            }
          >
            {widgetOf(ghost.id).title}
          </div>,
          document.body,
        )}
      {day && days && (
        <DayIntakeDialog
          days={days}
          start={day.day}
          focus={METRICS[day.id].focus}
          onClose={() => setDay(null)}
        />
      )}
    </aside>
  );
}
