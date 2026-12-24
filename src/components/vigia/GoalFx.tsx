import { playService } from "@/lib/alerts";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AlertTriangle, ClipboardList, Sparkles, X } from "lucide-react";
import { goalValue, GOAL_INFO, longDay, type GoalMetric, type GoalResult } from "@/lib/day-metrics";

export type FxItem = {
  id: string;
  kind: "hit" | "miss";
  metric: GoalMetric;
  title: string;
  subtitle: string;
  detail: string;
  actual: number;
  target: number;
  pct: number;
  unit: string;
  day: string;
};

type Push = (item: Omit<FxItem, "id">) => void;
const FxContext = createContext<{ push: Push } | null>(null);

/** Usável sem provedor (testes, páginas públicas): nesse caso não faz nada. */
export function useGoalFx(): { push: Push } {
  return useContext(FxContext) ?? { push: () => undefined };
}

/** Monta o texto do cartão a partir do resultado da meta. */
export function goalFxItem(
  goal: GoalResult,
  kind: "hit" | "miss",
  day: string,
): Omit<FxItem, "id"> {
  const info = GOAL_INFO[goal.metric];
  const missing = Math.max(0, goal.target - goal.actual);
  const hit = kind === "hit";
  return {
    kind,
    metric: goal.metric,
    day,
    actual: goal.actual,
    target: goal.target,
    pct: goal.pct,
    unit: goal.unit,
    title: hit
      ? `${info.noun[0].toUpperCase()}${info.noun.slice(1)} atingida!`
      : `${info.noun[0].toUpperCase()}${info.noun.slice(1)} não atingida`,
    subtitle: goalValue(goal),
    detail: hit
      ? "Excelente constância. Seu progresso foi guardado no histórico."
      : goal.metric === "calorias"
        ? `Fora da faixa de ${goal.pct}% da meta em ${longDay(day)}.`
        : goal.metric === "sono"
          ? `Faltaram ${Math.max(0, Number((goal.target - goal.actual).toFixed(1)))} h para a meta em ${longDay(day)}.`
          : `Faltaram ${missing.toLocaleString("pt-BR")} ${goal.unit} em ${longDay(day)}.`,
  };
}

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function useCountUp(value: number, ms = 1200) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (prefersReducedMotion()) {
      setShown(value);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / ms);
      setShown(Math.round(value * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, ms]);
  return shown;
}

/** Aviso discreto de meta: enche até o percentual atingido; na meta cumprida desenha o "check" e solta partículas. */
export function GoalCelebration({
  item,
  onClose,
  onOpenHistory,
}: {
  item: FxItem;
  onClose: () => void;
  onOpenHistory?: () => void;
}) {
  const hit = item.kind === "hit";
  const count = useCountUp(
    item.metric === "sono" ? Math.round(item.actual * 10) : Math.round(item.actual),
  );
  const shownCount =
    item.metric === "sono"
      ? (count / 10).toLocaleString("pt-BR", { minimumFractionDigits: 1 })
      : count.toLocaleString("pt-BR");
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const timer = window.setTimeout(() => closeRef.current(), hit ? 4500 : 7000);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [hit, item.id]);

  const accent = hit ? "#10b981" : "#f59e0b";
  const Icon = hit ? Sparkles : AlertTriangle;

  return (
    <div
      role="status"
      aria-live="polite"
      className="nv-fx-card pointer-events-auto relative w-full max-w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-border bg-card shadow-lg"
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-1"
        style={{ background: accent }}
      />
      <div className="flex items-start gap-3 py-2.5 pl-4 pr-2">
        <span
          aria-hidden="true"
          className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg"
          style={{ background: `${accent}22`, color: accent }}
        >
          <Icon size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight">{item.title}</p>
          <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
            <b className="text-foreground">{shownCount}</b>{" "}
            {item.metric === "sono" ? "h" : item.unit} / {item.target.toLocaleString("pt-BR")}
            {!hit && <> · {item.pct}% da meta</>}
          </p>
          <p className="mt-1 text-xs leading-snug text-muted-foreground max-sm:hidden">
            {item.detail}
          </p>
          {!hit && (
            <p className="mt-1.5 flex items-center justify-between gap-2 text-[11px] max-sm:hidden text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <ClipboardList size={12} aria-hidden="true" /> Observação registrada no seu
                histórico
              </span>
              {onOpenHistory && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenHistory();
                    onClose();
                  }}
                  className="shrink-0 rounded-md border border-border px-2 py-0.5 font-semibold text-foreground hover:bg-muted"
                >
                  Ver
                </button>
              )}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar aviso"
          className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
}

/** Fila de avisos: mostra um por vez, no topo da tela, sem bloquear o que o usuário está fazendo. */
export function GoalFxProvider({
  children,
  onOpenHistory,
}: {
  children: ReactNode;
  onOpenHistory?: () => void;
}) {
  const [queue, setQueue] = useState<FxItem[]>([]);
  const counter = useRef(0);
  const push = useCallback<Push>((item) => {
    if (item.kind === "hit") playService("meta");
    setQueue((current) => {
      const key = `${item.kind}-${item.metric}-${item.day}`;
      if (
        current.length >= 4 ||
        current.some((entry) => `${entry.kind}-${entry.metric}-${entry.day}` === key)
      )
        return current;
      counter.current += 1;
      return [...current, { ...item, id: `${key}-${counter.current}` }];
    });
  }, []);
  const value = useMemo(() => ({ push }), [push]);
  const current = queue[0];
  return (
    <FxContext.Provider value={value}>
      {children}
      {current && (
        <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4.75rem)] z-[700] flex justify-center px-3 sm:top-20 sm:justify-end sm:pr-5">
          <GoalCelebration
            key={current.id}
            item={current}
            onOpenHistory={onOpenHistory}
            onClose={() => setQueue((list) => list.slice(1))}
          />
        </div>
      )}
    </FxContext.Provider>
  );
}
