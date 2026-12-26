import { LiveIntake } from "./LiveIntake";
import { useWeightGoalVersion } from "@/lib/weight-goal";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { ConfirmActions, ConfirmCard, confirmArea, DialogFrame } from "./ConfirmCard";
import { createPortal } from "react-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  BedDouble,
  Check,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Coffee,
  CupSoda,
  Candy,
  Droplets,
  Flame,
  Info,
  Maximize2,
  Minimize2,
  Minus,
  Pill,
  Plus,
  Radio,
  RefreshCw,
  Scale,
  Sparkles,
  Toilet,
  Target,
  Trophy,
  Wheat,
  Zap,
  X,
  type LucideIcon,
  Dumbbell,
  Egg,
  Milk,
  Wine,
  QrCode as QrIcon,
} from "lucide-react";
import { CARE_CHANGED_EVENT } from "@/lib/care-sync";
import { LiveScene, type SceneKind } from "./LiveScene";
import { LiveStage, type StageKind } from "./LiveStage";
import { NextUpClock } from "./NextUpClock";
import { clientSectionHashes, type ClientSection } from "@/lib/client-pages";
import { useNextUps } from "./useNextUps";
import { findPatientLink, OPEN_AREA, type PatientLink, type SceneKey } from "@/lib/care-now";
import { METRICS } from "./area-metrics";
import { SceneBackdrop, usePhotosReady } from "./SceneBackdrop";
import { SceneButton } from "./SceneButton";
import { PulseStrip } from "./WeightPulse";
import { PulseSheet } from "./WeightPulseSheet";
import { deltaText, kgText, weightNow } from "./useBodyLive";
import { supabase } from "@/integrations/supabase/client";
import { acreAddDays, acreDateKey, ACRE_TIME_ZONE } from "@/lib/acre-time";
import {
  buildDays,
  dayLoad,
  type DayMetrics,
  type GoalMetric,
  goalsMetPct,
} from "@/lib/day-metrics";
import { SODIUM_LIMIT_MG } from "@/lib/excess";
import { loadPeriodRaw, resolveTargets, type PeriodData } from "@/lib/period-data";
import {
  enterFullscreen,
  exitFullscreen,
  fullscreenSupported,
  isFullscreen,
  isStandaloneApp,
} from "@/lib/fullscreen";
import { bmiCategory } from "@/lib/weight-journey";
import { QrShareCard } from "./QrShareCard";
import { intakesFor, sumOf, valueIn, valueText, type Focus } from "@/lib/consumed";
import { foodPhoto } from "@/lib/food-photo";
import { dayTitle, IntakeCard, IntakeStrip, PillBox } from "./IntakeViews";
import { GoalCards, LiveDetail } from "./LiveDetail";
import { RealObject, type ObjectKind } from "./objects/RealObject";

type Props = { patientId: string; ownerId: string; heightCm?: number | null; name?: string };
type MetricKey =
  | "score"
  | "agua"
  | "bebidas"
  | "miccao"
  | "cafeina"
  | "peso"
  | "imc"
  | "metapeso"
  | "sono"
  | "exercicio"
  | "semana"
  | "calorias"
  | "proteina"
  | "carbs"
  | "gordura"
  | "sodio"
  | "acucar"
  | "supl"
  | "med"
  | "lactose"
  | "alcool"
  | "streak";
type Targets = ReturnType<typeof resolveTargets>;

const REFRESH_MS = 30_000;
const SLEEP_GOAL = 8;
const EXERCISE_GOAL = 30;
const WEEK_GOAL = 150;
/** Sem uso por estes dias, o cartão sai do painel até o próximo registro. */
const USED_DAYS = 30;
const LACTOSE_REF = 18;
const ALCOHOL_REF = 20;
/** Medidas que têm registros próprios: a cena, a faixa e a lista mostram cada um deles. */
const FOCUS: Partial<Record<MetricKey, Focus>> = {
  agua: "agua",
  bebidas: "bebidas",
  miccao: "miccao",
  cafeina: "cafeina",
  calorias: "calorias",
  proteina: "proteina",
  carbs: "carbs",
  gordura: "gordura",
  sodio: "sodio",
  acucar: "acucar",
  med: "medicacao",
  supl: "suplementos",
};
/** Objeto real que ilustra cada medida na janela de detalhes. */
const OBJECT: Record<MetricKey, ObjectKind> = {
  score: "rings",
  agua: "glass",
  bebidas: "mug",
  miccao: "jar",
  cafeina: "mug",
  peso: "scale",
  imc: "mannequin",
  metapeso: "scale",
  sono: "moon",
  exercicio: "dumbbell",
  semana: "dumbbell",
  calorias: "meal",
  proteina: "eggs",
  carbs: "bread",
  gordura: "oil",
  sodio: "salt",
  acucar: "sugar",
  supl: "supplement",
  med: "pills",
  lactose: "milk",
  alcool: "wine",
  streak: "clock",
};
const GOAL_TILE: Record<GoalMetric, MetricKey> = {
  hidratacao: "agua",
  calorias: "calorias",
  proteina: "proteina",
  suplementos: "supl",
  medicacao: "med",
  sono: "sono",
};
/** Medidas em que chegar a 100% é o teto, não o objetivo. */
const LIMITS = new Set<MetricKey>(["cafeina", "lactose", "alcool", "sodio", "acucar"]);
const HOURLY = new Set<MetricKey>([
  "agua",
  "bebidas",
  "miccao",
  "cafeina",
  "calorias",
  "proteina",
  "carbs",
  "gordura",
  "sodio",
  "acucar",
]);
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const nf = (v: number, d = 0) =>
  v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const clockFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: ACRE_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});
const dateFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: ACRE_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
});

function useCountUp(value: number, ms = 900) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(a + (value - a) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return shown;
}

const tileArea: Partial<Record<MetricKey, ClientSection>> = {
  score: "hoje",
  agua: "hidratacao",
  bebidas: "hidratacao",
  miccao: "miccao",
  cafeina: "cafeina",
  peso: "peso",
  imc: "peso",
  metapeso: "peso",
  sono: "sono",
  exercicio: "atividade",
  semana: "atividade",
  calorias: "alimentacao",
  proteina: "alimentacao",
  carbs: "alimentacao",
  gordura: "alimentacao",
  sodio: "alimentacao",
  acucar: "alimentacao",
  med: "medicacao",
  supl: "suplementos",
  lactose: "lactose",
  alcool: "alcool",
  streak: "historico",
} as Partial<Record<MetricKey, ClientSection>>;
let openArea: ((area: ClientSection) => void) | null = null;
const TILE_META: Record<MetricKey, { icon: LucideIcon; title: string }> = {
  score: { icon: Target, title: "Metas do dia" },
  agua: { icon: Droplets, title: "Hidratação" },
  bebidas: { icon: CupSoda, title: "Bebidas" },
  miccao: { icon: Toilet, title: "Micção" },
  cafeina: { icon: Coffee, title: "Cafeína" },
  peso: { icon: Scale, title: "Peso" },
  imc: { icon: Zap, title: "IMC" },
  metapeso: {
    icon: Trophy,
    title: "Meta de peso",
  },
  sono: { icon: BedDouble, title: "Sono" },
  exercicio: {
    icon: Activity,
    title: "Exercício",
  },
  semana: {
    icon: Dumbbell,
    title: "Exercício na semana",
  },
  calorias: { icon: Flame, title: "Calorias" },
  proteina: { icon: Egg, title: "Proteína" },
  carbs: { icon: Wheat, title: "Carboidratos" },
  gordura: { icon: Sparkles, title: "Gorduras" },
  sodio: { icon: Sparkles, title: "Sódio" },
  acucar: { icon: Candy, title: "Açúcar" },
  med: { icon: Pill, title: "Medicação" },
  supl: { icon: Sparkles, title: "Suplementos" },
  lactose: { icon: Milk, title: "Lactose" },
  alcool: { icon: Wine, title: "Álcool" },
  streak: { icon: Flame, title: "Sequência" },
};
const TILE_ORDER: MetricKey[] = [
  "score",
  "agua",
  "calorias",
  "proteina",
  "carbs",
  "gordura",
  "sodio",
  "acucar",
  "bebidas",
  "miccao",
  "cafeina",
  "lactose",
  "alcool",
  "med",
  "supl",
  "sono",
  "exercicio",
  "semana",
  "peso",
  "imc",
  "metapeso",
  "streak",
];
/** Quantos registros o dia tem, somando todas as áreas. */
const recordsOf = (d: DayMetrics) =>
  d.foods.length +
  d.water.length +
  d.supplements.taken +
  d.medication.taken +
  (d.extras?.urine ?? 0) +
  (d.sleep ? 1 : 0) +
  (d.weightKg ? 1 : 0) +
  (d.activityMinutes > 0 ? 1 : 0);
const STAGES = new Set<string>(["run", "bike", "climb", "fire"]);
const WEEKDAY = new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" });
const isStage = (k: SceneKind | StageKind): k is StageKind => STAGES.has(k);
const SCENE: Record<MetricKey, SceneKind | StageKind> = {
  score: "rings",
  agua: "liquid",
  bebidas: "liquid",
  miccao: "liquid",
  cafeina: "liquid",
  peso: "scale",
  imc: "bmi",
  metapeso: "climb",
  sono: "sky",
  exercicio: "run",
  semana: "bike",
  calorias: "food",
  proteina: "food",
  carbs: "food",
  gordura: "food",
  sodio: "food",
  acucar: "food",
  med: "pills",
  supl: "pills",
  lactose: "liquid",
  alcool: "liquid",
  streak: "fire",
};
/** Bebidas dividem a xícara com a cafeína: no cartão, uma foto diferencia. */
const PHOTO: Partial<Record<MetricKey, string | null>> = { bebidas: foodPhoto("Laranja") };
/** Legenda curta do cartão; o texto inteiro fica na cena em destaque. */
const SHORT: Partial<Record<MetricKey, string>> = {
  score: "metas atingidas",
  bebidas: "além da água",
  miccao: "no banheiro",
  streak: "com registros",
  metapeso: "até a meta",
};
/** Ao tocar, o objeto do cartão reage: o copo balança, os comprimidos pulam. */
const react = (e: ReactMouseEvent<HTMLElement>) =>
  e.currentTarget
    .closest(".lv-tile")
    ?.querySelector("canvas")
    ?.dispatchEvent(new Event("nv-react"));
const RING_COLORS = ["#3fe0c8", "#38bdf8", "#fbbf24", "#a5b4fc", "#fb7185", "#c084fc", "#fb923c"];

const LIVE_CSS = `
.lv-body{display:grid;gap:.75rem;min-height:0;flex:1}
.lv-hero{position:relative;isolation:isolate;display:flex;flex-direction:column;overflow:hidden;min-height:34rem;border-radius:1rem;border:1px solid color-mix(in srgb,var(--color-white) 10%,transparent);background:var(--panel,#0d1420);user-select:none}
.lv-hero{--lv-chart:11rem}
.lv-hero>canvas{z-index:0;height:calc(100% - var(--lv-chart))}
.lv-hero{--lv-list:0rem;--lv-act:0rem}
.lv-hero[data-list=true]{--lv-list:3.625rem}
.lv-hero[data-act=true]{--lv-act:3.75rem}
.lv-hero>canvas{height:calc(100% - var(--lv-chart) - var(--lv-list) - var(--lv-act))}
.lv-hero{border-color:color-mix(in srgb,var(--k,transparent) 45%,transparent);transition:border-color 200ms ease}
.lv-hero>.lv-hero-object{position:absolute;z-index:1;top:6.75rem;left:50%;width:12rem;height:8.75rem;margin-left:-6rem;cursor:grab}
.lv-hero-stage{position:absolute;z-index:0;inset:0 0 var(--lv-chart)}
.lv-hero-list{position:relative;z-index:1;height:var(--lv-list);flex-shrink:0;padding:0 .75rem .625rem}
.lv-hero-mid{position:absolute;z-index:2;inset:auto .75rem calc(var(--lv-chart) + var(--lv-list) + var(--lv-act) + .5rem);display:grid;justify-items:center}
.lv-hero-mid>.nv-in-card{width:100%;max-width:32rem}
.lv-hero-goals{position:absolute;z-index:2;inset:8.25rem .75rem calc(var(--lv-chart) + .5rem);overflow-y:auto;scrollbar-width:none}
.lv-hero-empty{position:absolute;z-index:1;inset:6.5rem 1rem calc(var(--lv-chart) + var(--lv-list));display:grid;place-items:center;text-align:center;font-size:.875rem;color:color-mix(in srgb,var(--color-white) 70%,transparent)}
.lv-days{display:flex;flex-shrink:0;align-items:center;gap:.125rem}
.lv-days>button{display:grid;height:1.75rem;min-width:1.75rem;place-items:center;border-radius:.5rem;font-size:.75rem;font-weight:700}
.lv-days>button:disabled{opacity:.3}
.lv-days>span{min-width:3rem;text-align:center;font-size:.8125rem;font-weight:700;font-variant-numeric:tabular-nums}
.lv-chart-body .recharts-surface{cursor:pointer}
.lv-hero-top{position:relative;z-index:1;display:flex;flex:1;align-items:flex-start;justify-content:space-between;gap:.75rem;padding:1rem 1.125rem;pointer-events:none;text-shadow:0 1px 10px var(--shade,rgb(0 0 0/.45))}
.lv-hero-act{position:relative;z-index:1;padding:0 .75rem .75rem}
.lv-hero-chart{position:relative;z-index:1;display:flex;height:var(--lv-chart);flex-shrink:0;flex-direction:column;padding:.625rem .875rem .5rem;background:var(--panel,#0b111b);border-top:1px solid color-mix(in srgb,var(--color-white) 10%,transparent)}
.lv-tiles{display:grid;min-height:0;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem}
.lv-tiles>li{min-width:0}
.lv-tile{position:relative;display:flex;height:100%;min-height:8rem;flex-direction:column;justify-content:space-between;overflow:hidden;border-radius:1rem;border:1px solid color-mix(in srgb,var(--k) 26%,transparent);background:radial-gradient(120% 130% at 100% 0,color-mix(in srgb,var(--k) 24%,transparent),transparent 62%),var(--panel,#111827);transition:border-color 160ms ease,transform 160ms cubic-bezier(.23,1,.32,1)}
.lv-tile-main{display:flex;min-width:0;flex:1;flex-direction:column;justify-content:center;gap:.125rem;padding:.5rem 36% .25rem .75rem;text-align:left}
.lv-tile-main::before{position:absolute;inset:0;content:""}
.lv-tile-main>*{position:relative;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lv-tile-main>b{font-size:.8125rem;font-weight:600;color:color-mix(in srgb,var(--color-white) 82%,transparent)}
.lv-tile-main>strong{font-size:1.25rem;font-weight:800;line-height:1.15;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.lv-tile-main>small{font-size:.75rem;color:color-mix(in srgb,var(--color-white) 70%,transparent)}
.lv-art{position:absolute;right:.375rem;top:.375rem;bottom:1.875rem;width:34%;pointer-events:none;transition:transform 260ms cubic-bezier(.23,1,.32,1)}
.lv-art{display:grid;place-items:center}
.lv-photo{width:min(100%,4rem);aspect-ratio:1;border-radius:50%;object-fit:cover;border:2px solid color-mix(in srgb,var(--k) 70%,transparent)}
.lv-tile:active{transform:scale(.98)}
.lv-tile[data-on=true]{border-color:var(--k);box-shadow:inset 0 0 0 1px var(--k)}
.lv-tile[data-idle=true]{border-style:dashed;opacity:.72}
.lv-spark{position:relative;display:flex;height:1.625rem;flex-shrink:0;gap:.1875rem;padding:0 .75rem .5rem}
.lv-spark>button{position:relative;display:flex;min-width:0;flex:1;align-items:flex-end}
.lv-spark>button::before{position:absolute;inset:-.375rem -.09375rem -.5rem;content:""}
.lv-spark i{width:100%;height:100%;border-radius:3px;background:var(--k);opacity:.42;transform-origin:bottom;transition:transform 600ms cubic-bezier(.23,1,.32,1),opacity 160ms ease}
.lv-spark>button[data-on=true] i{opacity:1}
.lv-idle{grid-column:1/-1}
.lv-idle>button{width:100%;min-height:2.5rem;overflow:hidden;padding:.25rem .875rem;border-radius:.875rem;border:1px dashed color-mix(in srgb,var(--color-white) 22%,transparent);font-size:.8125rem;font-weight:600;text-overflow:ellipsis;white-space:nowrap;color:color-mix(in srgb,var(--color-white) 78%,transparent)}
.lv-pulse{position:relative;display:flex;align-items:center;gap:.5rem 1.25rem;min-height:4rem;padding:.25rem 1rem;border-radius:1rem;border:1px solid color-mix(in srgb,var(--pc) 45%,var(--border));background:linear-gradient(90deg,color-mix(in srgb,var(--pc) 22%,var(--card)),var(--card) 60%);--pc:#14b8a6;color:var(--foreground);text-align:left}
.lv-pulse[data-state=ganhando]{--pc:#f59e0b}
.lv-pulse[data-state=perdendo]{--pc:#0ea5e9}
.lv-pulse .nv-pw-scale{width:4.75rem;flex-shrink:0}
.lv-pulse .nv-pw-3d{width:6.25rem;height:4.25rem;margin-block:-.125rem;flex-shrink:0;pointer-events:none}
.lv-pulse small{display:block;font-size:.75rem;line-height:1.2;color:var(--muted-foreground)}
.lv-pulse-kg strong{font-size:1.375rem;font-weight:800;line-height:1.1;white-space:nowrap;font-variant-numeric:tabular-nums}
.lv-pulse-fact b{font-size:.9375rem;white-space:nowrap;font-variant-numeric:tabular-nums}
.lv-pulse-new{margin-left:auto;max-width:16rem;overflow:hidden;padding:.25rem .625rem;border-radius:1rem;background:#f59e0b;color:#111827;font-size:.75rem;font-weight:700;text-overflow:ellipsis;white-space:nowrap}
.lv-pulse-go{margin-left:auto;flex-shrink:0;opacity:.7}
.lv-pulse-new+.lv-pulse-go{margin-left:0}
@media (max-width:760px){.lv-pulse{gap:.625rem;padding-inline:.625rem}.lv-pulse-fact,.lv-pulse-new{display:none}}
.lv-ups{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,11.5rem),1fr));gap:.5rem}
@media (hover:hover) and (pointer:fine){.lv-tile:hover{border-color:var(--k)}.lv-tile:hover .lv-art{transform:scale(1.08)}.lv-spark>button:hover i{opacity:1}}
@media (max-width:1023px){.lv-hero[data-object]{min-height:41rem}}
@media (max-width:1023px){.lv-hero:has(.lv-hero-goals){min-height:38rem}.lv-hero-goals{top:9rem}}
@media (min-width:640px){.lv-tiles{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (min-width:1024px){
.lv-body{grid-template-columns:minmax(0,1.12fr) minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto}
.lv-body>.lv-hero{grid-row:2}
.lv-body>.lv-tiles{grid-row:2}
.lv-body>.lv-ups{grid-row:3}
.lv-hero{min-height:0;--lv-chart:clamp(8rem,24vh,15rem)}
.lv-hero>.lv-hero-object{top:.25rem;left:58%;width:13rem;height:7.75rem}
.lv-hero[data-roomy]>.lv-hero-object{height:12rem}
.lv-tiles{grid-auto-rows:minmax(6.75rem,1fr);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
.lv-tile{min-height:0}
.lv-idle{align-self:end}
.lv-ups,.lv-pulse{grid-column:1/-1}
}
@keyframes lv-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes lv-swap{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes lv-tick{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.lv-in{animation:lv-in .3s cubic-bezier(.23,1,.32,1) both;animation-delay:calc(var(--i,0)*30ms)}
.lv-swap,.lv-hero-object{animation:lv-swap .22s cubic-bezier(.23,1,.32,1)}
.lv-tick{transform-origin:left;animation:lv-tick 30s linear both}
@media (prefers-reduced-motion:reduce){.lv-in,.lv-tick,.lv-swap,.lv-hero-object{animation:none}}
`;

function HeaderBtn({
  icon: Icon,
  label,
  onClick,
  spin = false,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  spin?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="inline-flex h-10 items-center gap-2 rounded-xl bg-white/[.07] px-3 text-sm font-semibold ring-1 ring-white/15 transition hover:bg-white/15 active:scale-[.97]"
    >
      <Icon size={18} className={spin ? "animate-spin" : ""} />
      <span className="hidden xl:inline">{label}</span>
    </button>
  );
}

function ConfirmSheet({
  title,
  lines,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
}: {
  title: string;
  lines: string[];
  confirmLabel: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <DialogFrame
      role="alertdialog"
      z={520}
      aria-label={title}
      onClose={busy ? undefined : onCancel}
    >
      <ConfirmCard
        title={title}
        lines={lines}
        area={confirmArea(`${title} ${lines.join(" ")}`)}
        onClose={busy ? undefined : onCancel}
        footer={
          <ConfirmActions
            label={confirmLabel}
            busy={busy}
            onCancel={onCancel}
            onConfirm={onConfirm}
          />
        }
      />
    </DialogFrame>
  );
}

export function LiveModeButton({
  iconOnlyOnMobile = false,
  className = "",
  ...props
}: Props & { iconOnlyOnMobile?: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          void enterFullscreen();
          setOpen(true);
        }}
        title="Abrir o painel ao vivo em tela cheia"
        aria-label="Abrir painel ao vivo em tela cheia"
        className={`${liveButtonClass} ${className}`}
      >
        <Radio size={15} className="animate-pulse" />{" "}
        <span className={iconOnlyOnMobile ? "hidden sm:inline" : ""}>Ao vivo</span>{" "}
        <Maximize2 size={14} className={iconOnlyOnMobile ? "hidden sm:block" : ""} />
      </button>
      {open && <LiveDashboard {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function LiveDashboard({
  patientId,
  ownerId,
  heightCm,
  name,
  onClose,
}: Props & { onClose: () => void }) {
  const [clockKey] = useState(0);
  openArea = (area) => {
    onClose();
    window.location.hash = clientSectionHashes[area];
  };
  const root = useRef<HTMLDivElement>(null);
  const [pulse, setPulse] = useState(false);
  const [data, setData] = useState<{
    days: DayMetrics[];
    weights: { day: string; kg: number }[];
    waterTarget: number | null;
    targets: Targets;
    at: number;
  } | null>(null);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<MetricKey>("agua");
  const [showIdle, setShowIdle] = useState(false);
  const [detail, setDetail] = useState<MetricKey | null>(null);
  const detailRef = useRef<MetricKey | null>(null);
  detailRef.current = detail;
  const [view, setView] = useState<"dias" | "hora">("dias");
  /** Data tocada no gráfico; null acompanha o dia de hoje. */
  const [picked, setPicked] = useState<string | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const [item, setItem] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [full, setFull] = useState(isFullscreen());
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState(false);
  const qrRef = useRef(qr);
  qrRef.current = qr;
  const [loading, setLoading] = useState(false);
  const [weightInput, setWeightInput] = useState("");
  const [customOpen, setCustomOpen] = useState(false);
  const [customMl, setCustomMl] = useState("");
  const [pending, setPending] = useState<
    { type: "water"; ml: number } | { type: "weight"; kg: number } | null
  >(null);
  const [hint, setHint] = useState(() => !fullscreenSupported() && !isStandaloneApp());

  const goalVersion = useWeightGoalVersion();
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const today = acreDateKey();
      const from = acreAddDays(today, -59);
      const [period, profile]: [PeriodData, any] = await Promise.all([
        loadPeriodRaw(patientId, ownerId, from, today),
        (supabase as any)
          .from("care_hydration_profiles")
          .select("target_ml")
          .eq("patient_id", patientId)
          .maybeSingle()
          .then(
            (r: any) => r,
            () => null,
          ),
      ]);
      const waterTarget = Number(profile?.data?.target_ml) || null;
      const targets = resolveTargets(period.prefs, waterTarget);
      const days = buildDays(period.raw, from, today, {
        targets,
        nowMs: Date.now(),
      });
      const weights = [...period.raw.weights].sort((a, b) => a.day.localeCompare(b.day));
      setData({ days, weights, waterTarget, targets, at: Date.now() });
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [patientId, ownerId, goalVersion]);

  useEffect(() => {
    void load();
    const t = window.setInterval(() => {
      if (!document.hidden) void load();
    }, REFRESH_MS);
    const now = () => void load();
    window.addEventListener(CARE_CHANGED_EVENT, now);
    window.addEventListener("focus", now);
    return () => {
      window.clearInterval(t);
      window.removeEventListener(CARE_CHANGED_EVENT, now);
      window.removeEventListener("focus", now);
    };
  }, [load]);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  // onClose e pending ficam em refs para a tela cheia não ser desfeita quando o pai ou o painel de confirmação re-renderiza.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const pendingRef = useRef(pending);
  pendingRef.current = pending;
  useEffect(() => {
    const sync = () => setFull(isFullscreen());
    const leave = () => closeRef.current();
    const onKey = (e: KeyboardEvent) => {
      // A animação em tela cheia está por cima: Esc fecha só ela.
      if (document.querySelector("[data-scene-full]")) return;
      if (e.key === "Escape" && qrRef.current) {
        setQr(false);
        return;
      }
      if (e.key === "Escape" && detailRef.current) {
        setDetail(null);
        return;
      }
      if (e.key === "Escape" && document.querySelector(".nv-sheet-up")) return;
      if (e.key === "Escape" && !isFullscreen() && !pendingRef.current) closeRef.current();
    };
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_AREA, leave);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_AREA, leave);
      document.body.style.overflow = prev;
      void exitFullscreen();
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  const all = data?.days ?? [];
  const lastDay = all.at(-1) ?? null;
  const at = picked ? all.findIndex((d) => d.day === picked) : all.length - 1;
  const today = all[at] ?? lastDay;
  const isToday = today === lastDay;
  // O gráfico mostra 14 dias; ao voltar mais no tempo, a janela anda junto.
  const windowEnd = Math.max(14, at < all.length - 14 ? at + 1 : all.length);
  const days = useMemo(
    () => (data?.days ?? []).slice(Math.max(0, windowEnd - 14), windowEnd),
    [data, windowEnd],
  );
  const pickDay = (day: string) => {
    setPicked(day === lastDay?.day ? null : day);
    setHour(null);
    setItem(null);
  };
  usePhotosReady();
  const choose = (k: MetricKey) => {
    setSelected(k);
    setHour(null);
    setItem(null);
    if (!HOURLY.has(k)) setView("dias");
  };
  const weights = useMemo(
    () => (data?.weights ?? []).filter((w) => !picked || w.day <= picked),
    [data, picked],
  );
  const targets = data?.targets ?? null;
  const goalOf = (m: string) => today?.goals.find((g) => g.metric === m);
  const waterTarget = goalOf("hidratacao")?.target || data?.waterTarget || 0;
  const todayWater =
    lastDay?.goals.find((g) => g.metric === "hidratacao")?.target || data?.waterTarget || 0;
  const kcalTarget = goalOf("calorias")?.target || 0;
  const proteinTarget = goalOf("proteina")?.target || 0;
  const carbsTarget = targets?.carbs ?? 0;
  const fatTarget = targets?.fat ?? 0;
  const lastWeight = weights.at(-1) ?? null;
  const prevWeight = weights.at(-2) ?? null;
  const firstWeight = data?.weights[0] ?? null;
  const h = Number(heightCm) || 0;
  const bmi = lastWeight && h > 0 ? lastWeight.kg / Math.pow(h / 100, 2) : null;
  const cat = bmi ? bmiCategory(bmi) : null;
  const targetKg = targets?.targetWeightKg ?? null;
  const goalPct =
    lastWeight && firstWeight && targetKg && firstWeight.kg !== targetKg
      ? ((firstWeight.kg - lastWeight.kg) / (firstWeight.kg - targetKg)) * 100
      : lastWeight && targetKg && lastWeight.kg === targetKg
        ? 100
        : 0;
  const toGo = lastWeight && targetKg ? lastWeight.kg - targetKg : null;
  const sleep = isToday
    ? ([...all]
        .slice(-14)
        .reverse()
        .find((d) => d.sleep)?.sleep ?? null)
    : (today?.sleep ?? null);
  const week = all.slice(Math.max(0, at - 6), at + 1);
  const sleepNights = week.filter((d) => d.sleep);
  const sleepAvg = sleepNights.length
    ? sleepNights.reduce((s, d) => s + (d.sleep?.hours ?? 0), 0) / sleepNights.length
    : null;
  const weekMin = week.reduce((s, d) => s + d.activityMinutes, 0);
  const weekKm = week.reduce((s, d) => s + d.activityKm, 0);
  const streak = useMemo(() => {
    const list = (data?.days ?? []).slice(0, at + 1).reverse();
    let i = list[0]?.hasData ? 0 : 1;
    let n = 0;
    while (i < list.length && list[i].hasData) {
      n += 1;
      i += 1;
    }
    return n;
  }, [data, at]);
  const waterPct = waterTarget && today ? (today.waterMl / waterTarget) * 100 : 0;
  const waterShown = useCountUp(today?.waterMl ?? 0);
  const nextUps = useNextUps(patientId, ownerId, todayWater, (data?.at ?? 0) + clockKey);
  const goalCount = {
    met: today?.goals.filter((g) => g.status === "atingida").length ?? 0,
    missed: today?.goals.filter((g) => g.status === "nao_atingida").length ?? 0,
    pending: today?.goals.filter((g) => g.status === "em_andamento").length ?? 0,
  };

  const goalTotal = today?.goals.filter((g) => g.target > 0).length ?? 0;

  // REGRA: toda gravação do modo ao vivo (inserir, alterar ou remover) só acontece aqui, depois de o usuário tocar em "Confirmar" na folha de confirmação.
  async function runPending() {
    if (!pending || busy) return;
    setBusy(true);
    if (pending.type === "water") {
      const { error: err } = await (supabase as any).rpc("care_log_unscheduled_intake", {
        p_patient_id: patientId,
        p_kind: "agua",
        p_description: "Água",
        p_amount_ml: pending.ml,
        p_request_id: crypto.randomUUID(),
      });
      setBusy(false);
      if (err) {
        setPending(null);
        setToast("Não foi possível registrar a água agora.");
        return;
      }
      setPending(null);
      setCustomOpen(false);
      setCustomMl("");
      setToast(`+${pending.ml} ml de água registrados`);
      void load();
    } else {
      const day = acreDateKey();
      const auth = await supabase.auth.getUser();
      const { error: err } = await (supabase as any).from("care_body_measurements").insert({
        patient_id: patientId,
        owner_id: ownerId,
        recorded_by: auth.data.user?.id,
        recorded_on: day,
        weight_kg: pending.kg,
        height_cm: h,
      });
      setBusy(false);
      if (err) {
        setPending(null);
        setToast("Não foi possível registrar o peso agora.");
        return;
      }
      setPending(null);
      setWeightInput("");
      setToast(`Peso de ${nf(pending.kg, 1)} kg registrado`);
      void load();
    }
  }
  function askWater(ml: number) {
    if (!Number.isInteger(ml) || ml < 10 || ml > 1500) {
      setToast("Informe um volume entre 10 e 1.500 ml.");
      return;
    }
    setPending({ type: "water", ml });
  }
  function askWeight() {
    const kg = Number(weightInput.replace(",", "."));
    if (!Number.isFinite(kg) || kg < 20 || kg > 350) {
      setToast("Informe um peso entre 20 e 350 kg.");
      return;
    }
    if (!h) {
      setToast("Informe sua altura na área Peso para registrar.");
      return;
    }
    if (data?.weights.some((w) => w.day === acreDateKey())) {
      setToast("Já existe peso hoje. Edite na área Peso.");
      return;
    }
    setPending({ type: "weight", kg });
  }
  const stepWeight = (d: number) => {
    const base = Number((weightInput || String(lastWeight?.kg ?? 70)).replace(",", "."));
    const next = Math.round((base + d) * 10) / 10;
    setWeightInput(String(next).replace(".", ","));
  };
  async function toggleFull() {
    if (isFullscreen()) await exitFullscreen();
    else {
      const ok = await enterFullscreen();
      if (!ok) setHint(true);
    }
  }

  const hourly = view === "hora" && HOURLY.has(selected);
  const series = useMemo(() => {
    const of = (get: (d: DayMetrics) => number | null) =>
      days.map((d) => ({ label: ddmm(d.day), day: d.day, v: get(d) }));
    const w30 = (data?.weights ?? []).slice(-30);
    const focus = FOCUS[selected];
    return {
      hora: Array.from({ length: 24 }, (_, i) => ({
        label: `${i}h`,
        hour: i,
        v:
          today && focus
            ? Math.round(
                intakesFor(today, focus, i).reduce((t, x) => t + valueIn(focus, x), 0) * 10,
              ) / 10
            : 0,
      })),
      agua: of((d) => d.waterMl),
      bebidas: of((d) => sumOf(d, "bebidas")),
      miccao: of((d) => d.extras?.urine ?? 0),
      cafeina: of((d) => d.extras?.caffeineMg ?? 0),
      lactose: of((d) => d.extras?.lactoseG ?? 0),
      alcool: of((d) => d.extras?.alcoholG ?? 0),
      sono: of((d) => (d.sleep ? Math.round(d.sleep.hours * 10) / 10 : null)),
      exercicio: of((d) => d.activityMinutes),
      calorias: of((d) => Math.round(d.kcal)),
      proteina: of((d) => Math.round(d.protein)),
      carbs: of((d) => Math.round(d.carbs)),
      gordura: of((d) => Math.round(d.fat)),
      sodio: of((d) => Math.round(dayLoad(d).sodiumMg)),
      acucar: of((d) => Math.round(dayLoad(d).sugarG)),
      supl: of((d) => d.supplements.taken),
      med: of((d) => d.medication.taken),
      score: of((d) => goalsMetPct(d)),
      streak: of(recordsOf),
      peso: w30.map((w) => ({ label: ddmm(w.day), day: w.day, v: w.kg })),
      imc:
        h > 0
          ? w30.map((w) => ({
              label: ddmm(w.day),
              day: w.day,
              v: Math.round((w.kg / Math.pow(h / 100, 2)) * 10) / 10,
            }))
          : [],
    };
  }, [data, days, today, selected, h]);

  const CHART: Record<
    MetricKey,
    {
      title: string;
      unit: string;
      color: string;
      goal?: number;
      kind: "bar" | "area";
      src: keyof typeof series;
    }
  > = {
    score: {
      title: "Metas atingidas por dia",
      unit: "%",
      color: "#34d399",
      goal: 100,
      kind: "bar",
      src: "score",
    },
    agua: {
      title: "Líquidos por dia",
      unit: "ml",
      color: "#38bdf8",
      goal: waterTarget || undefined,
      kind: "bar",
      src: "agua",
    },
    bebidas: {
      title: "Bebidas por dia, sem contar água",
      unit: "ml",
      color: "#f59e5b",
      kind: "bar",
      src: "bebidas",
    },
    miccao: {
      title: "Idas ao banheiro por dia",
      unit: "",
      color: "#facc15",
      kind: "bar",
      src: "miccao",
    },
    cafeina: {
      title: "Cafeína por dia",
      unit: "mg",
      color: "#d6a06a",
      kind: "bar",
      src: "cafeina",
    },
    lactose: {
      title: "Lactose por dia",
      unit: "g",
      color: "#93c5fd",
      kind: "bar",
      src: "lactose",
    },
    alcool: {
      title: "Álcool por dia",
      unit: "g",
      color: "#f87171",
      kind: "bar",
      src: "alcool",
    },
    peso: {
      title: "Peso (últimas medidas)",
      unit: "kg",
      color: "#e879f9",
      goal: targetKg ?? undefined,
      kind: "area",
      src: "peso",
    },
    imc: { title: "IMC (últimas medidas)", unit: "", color: "#34d399", kind: "area", src: "imc" },
    metapeso: {
      title: "Caminho até a meta de peso",
      unit: "kg",
      color: "#f472b6",
      goal: targetKg ?? undefined,
      kind: "area",
      src: "peso",
    },
    sono: {
      title: "Horas de sono",
      unit: "h",
      color: "#818cf8",
      goal: SLEEP_GOAL,
      kind: "bar",
      src: "sono",
    },
    exercicio: {
      title: "Minutos de exercício",
      unit: "min",
      color: "#fb923c",
      goal: EXERCISE_GOAL,
      kind: "bar",
      src: "exercicio",
    },
    semana: {
      title: "Exercício por dia (meta semanal de 150 min)",
      unit: "min",
      color: "#f97316",
      goal: Math.round(WEEK_GOAL / 7),
      kind: "bar",
      src: "exercicio",
    },
    calorias: {
      title: "Calorias por dia",
      unit: "kcal",
      color: "#fbbf24",
      goal: kcalTarget || undefined,
      kind: "bar",
      src: "calorias",
    },
    proteina: {
      title: "Proteína por dia",
      unit: "g",
      color: "#4ade80",
      goal: proteinTarget || undefined,
      kind: "bar",
      src: "proteina",
    },
    carbs: {
      title: "Carboidratos por dia",
      unit: "g",
      color: "#fcd34d",
      goal: carbsTarget || undefined,
      kind: "bar",
      src: "carbs",
    },
    gordura: {
      title: "Gorduras por dia",
      unit: "g",
      color: "#fb923c",
      goal: fatTarget || undefined,
      kind: "bar",
      src: "gordura",
    },
    sodio: {
      title: "Sódio por dia (estimado)",
      unit: "mg",
      color: "#7dd3fc",
      kind: "bar",
      src: "sodio",
    },
    acucar: {
      title: "Açúcar por dia (estimado)",
      unit: "g",
      color: "#f9a8d4",
      kind: "bar",
      src: "acucar",
    },
    supl: {
      title: "Suplementos tomados por dia",
      unit: "",
      color: "#c084fc",
      kind: "bar",
      src: "supl",
    },
    med: {
      title: "Medicações tomadas por dia",
      unit: "",
      color: "#fb7185",
      kind: "bar",
      src: "med",
    },
    streak: {
      title: "Registros feitos por dia",
      unit: "",
      color: "#fbbf24",
      kind: "bar",
      src: "streak",
    },
  };
  const dayChart = CHART[selected];
  const chart = hourly
    ? {
        ...dayChart,
        title: `${TILE_META[selected].title} hora a hora`,
        goal: undefined,
        src: "hora" as const,
      }
    : dayChart;
  const chartData = series[chart.src] as {
    label: string;
    v: number | null;
    day?: string;
    hour?: number;
  }[];
  // Tocar em qualquer ponto da coluna escolhe a data (ou a hora).
  const pickPoint = (e: { activeTooltipIndex?: number } | null) => {
    const p = chartData[e?.activeTooltipIndex ?? -1];
    if (!p) return;
    if (p.day) pickDay(p.day);
    else if (p.hour !== undefined) {
      setHour(hour === p.hour ? null : p.hour);
      setItem(null);
    }
  };
  const lit = (p: (typeof chartData)[number]) =>
    p.hour !== undefined ? hour === null || hour === p.hour : isToday || p.day === today?.day;
  const tip = {
    background: "var(--panel, #0f172a)",
    border: "1px solid color-mix(in srgb, var(--color-white) 20%, transparent)",
    borderRadius: 12,
    color: "var(--color-white)",
  } as const;
  const tipText = {
    itemStyle: { color: "var(--color-white)" },
    labelStyle: { color: "color-mix(in srgb, var(--color-white) 75%, transparent)" },
  } as const;

  const chartEl = (
    <ResponsiveContainer width="100%" height="100%">
      {chart.kind === "bar" ? (
        <BarChart
          data={chartData}
          margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
          onClick={pickPoint}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke="color-mix(in srgb, var(--color-white) 10%, transparent)"
          />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "color-mix(in srgb, var(--color-white) 60%, transparent)" }}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={{ fontSize: 10, fill: "color-mix(in srgb, var(--color-white) 60%, transparent)" }}
            width={44}
            allowDecimals={chart.unit === "h"}
            domain={[0, (max: number) => Math.ceil(Math.max(max, chart.goal ?? 0))]}
          />
          <Tooltip
            cursor={{ fill: "color-mix(in srgb, var(--color-white) 8%, transparent)" }}
            contentStyle={tip}
            {...tipText}
            formatter={(v: number) => [
              `${nf(v, chart.unit === "h" ? 1 : 0)} ${chart.unit}`.trim(),
              "",
            ]}
            separator=""
          />
          {chart.goal ? (
            <ReferenceLine
              y={chart.goal}
              stroke="#34d399"
              strokeDasharray="5 4"
              label={{
                value: "Meta",
                fill: "#34d399",
                fontSize: 11,
                position: "insideTopRight",
              }}
            />
          ) : null}
          <Bar dataKey="v" radius={[8, 8, 0, 0]} maxBarSize={36} animationDuration={800}>
            {chartData.map((d, i) => (
              <Cell
                key={i}
                fillOpacity={lit(d) ? 1 : 0.35}
                fill={chart.goal && d.v != null && d.v >= chart.goal ? "#34d399" : chart.color}
              />
            ))}
          </Bar>
        </BarChart>
      ) : (
        <AreaChart
          data={chartData}
          margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
          onClick={pickPoint}
        >
          <defs>
            <linearGradient id="liveArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={chart.color} stopOpacity={0.55} />
              <stop offset="100%" stopColor={chart.color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke="color-mix(in srgb, var(--color-white) 10%, transparent)"
          />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "color-mix(in srgb, var(--color-white) 60%, transparent)" }}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={{ fontSize: 10, fill: "color-mix(in srgb, var(--color-white) 60%, transparent)" }}
            width={44}
            domain={["auto", "auto"]}
          />
          <Tooltip
            contentStyle={tip}
            {...tipText}
            formatter={(v: number) => [`${nf(v, 1)} ${chart.unit}`.trim(), ""]}
            separator=""
          />
          {chart.goal ? (
            <ReferenceLine
              y={chart.goal}
              stroke="#34d399"
              strokeDasharray="5 4"
              label={{
                value: "Meta",
                fill: "#34d399",
                fontSize: 11,
                position: "insideTopRight",
              }}
            />
          ) : null}
          <Area
            type="monotone"
            dataKey="v"
            stroke={chart.color}
            strokeWidth={3}
            fill="url(#liveArea)"
            dot={{ r: 3, fill: chart.color }}
            activeDot={{ r: 7 }}
            animationDuration={900}
          />
        </AreaChart>
      )}
    </ResponsiveContainer>
  );

  const kgNow = weightNow.use();
  const dayFood = today ? dayLoad(today) : { sodiumMg: 0, sugarG: 0, satFatG: 0 };
  // OMS: açúcares livres até 10% das calorias do dia.
  const sugarLimit = Math.max(25, Math.round(((kcalTarget || 2000) * 0.1) / 4));
  type Fact = { label: string; value: string };
  const describe = (k: MetricKey) => {
    const meta = TILE_META[k];
    const cfg = CHART[k];
    const rows = (series[cfg.src] as { label: string; v: number | null }[]) ?? [];
    const vals = rows.map((r) => r.v).filter((v): v is number => v != null);
    const dec =
      cfg.unit === "h" || cfg.unit === "kg" || k === "imc" || k === "lactose" || k === "alcool"
        ? 1
        : 0;
    const fmt = (v: number | null | undefined) =>
      v == null ? "—" : `${nf(v, dec)}${cfg.unit ? ` ${cfg.unit}` : ""}`;
    const goal = cfg.goal ?? null;
    const hit = goal ? vals.filter((v) => v >= goal).length : null;
    let value = "—";
    let sub = "";
    let accent: string | undefined;
    const facts: Fact[] = [];
    const t = today;
    switch (k) {
      case "score":
        value = goalTotal ? `${goalCount.met} de ${goalTotal}` : "—";
        sub = goalTotal
          ? `${goalCount.met === 1 ? "meta atingida" : "metas atingidas"}, ${goalCount.pending} em andamento${goalCount.missed ? `, ${goalCount.missed} abaixo` : ""}`
          : "Complete o perfil para calcular as suas metas";
        break;
      case "agua":
        value = `${nf(t?.waterMl ?? 0)} ml`;
        sub = waterTarget
          ? `${Math.round(waterPct)}% de ${nf(waterTarget)} ml`
          : "Defina a meta de hidratação na área de água";
        if (waterTarget)
          facts.push({
            label: "Falta para a meta",
            value: `${nf(Math.max(0, waterTarget - (t?.waterMl ?? 0)))} ml`,
          });
        break;
      case "bebidas": {
        const n = t ? intakesFor(t, "bebidas").length : 0;
        value = `${nf(t ? sumOf(t, "bebidas") : 0)} ml`;
        sub = n
          ? `em ${n} ${n === 1 ? "bebida" : "bebidas"}, sem contar água`
          : "Nenhuma além da água";
        break;
      }
      case "miccao": {
        const n = t?.extras?.urine ?? 0;
        value = `${n} ${n === 1 ? "vez" : "vezes"}`;
        sub = n ? "idas ao banheiro registradas" : "Nenhuma ida registrada";
        break;
      }
      case "cafeina":
        value = `${nf(t?.extras?.caffeineMg ?? 0)} mg`;
        sub = "limite de referência: 400 mg por dia";
        break;
      case "lactose":
        value = `${nf(t?.extras?.lactoseG ?? 0, 1)} g`;
        sub = `referência: ${LACTOSE_REF} g por dia`;
        break;
      case "alcool":
        value = `${nf(t?.extras?.alcoholG ?? 0, 1)} g`;
        sub = `limite de referência: ${ALCOHOL_REF} g por dia`;
        break;
      case "peso":
        value = lastWeight ? `${nf(lastWeight.kg, 1)} kg` : "—";
        sub = lastWeight
          ? prevWeight
            ? `${nf(lastWeight.kg - prevWeight.kg, 1)} kg desde a medida anterior`
            : "Primeira medida registrada"
          : "Nenhum peso registrado";
        if (kgNow?.patientId === patientId)
          facts.push({
            label: "Estimativa agora",
            value: `${kgText(kgNow.kg)} kg (${deltaText(kgNow.delta)})`,
          });
        if (firstWeight && lastWeight)
          facts.push({
            label: "Desde a primeira medida",
            value: `${nf(lastWeight.kg - firstWeight.kg, 1)} kg`,
          });
        break;
      case "imc":
        value = bmi ? nf(bmi, 1) : "—";
        sub = cat?.label ?? (h ? "Sem peso registrado" : "Informe sua altura");
        accent = cat?.color;
        if (h) facts.push({ label: "Altura", value: `${nf(h)} cm` });
        break;
      case "metapeso":
        value = toGo != null ? `${nf(Math.abs(toGo), 1)} kg` : "—";
        sub = targetKg
          ? toGo != null && toGo <= 0
            ? `Meta de ${nf(targetKg, 1)} kg alcançada`
            : `para chegar a ${nf(targetKg, 1)} kg`
          : "Defina a meta de peso";
        facts.push({
          label: "Progresso",
          value: `${Math.round(Math.max(0, Math.min(100, goalPct)))}%`,
        });
        if (firstWeight)
          facts.push({ label: "Peso inicial", value: `${nf(firstWeight.kg, 1)} kg` });
        break;
      case "sono":
        value = sleep ? `${nf(sleep.hours, 1)} h` : "—";
        sub = sleep
          ? isToday
            ? "na última noite registrada"
            : "nessa noite"
          : "Sem noite registrada";
        if (sleepAvg != null)
          facts.push({ label: "Média de 7 noites", value: `${nf(sleepAvg, 1)} h` });
        break;
      case "exercicio":
        value = `${nf(t?.activityMinutes ?? 0)} min`;
        sub = `meta diária de ${EXERCISE_GOAL} min`;
        if (t && t.activityKm > 0)
          facts.push({ label: "Distância no dia", value: `${nf(t.activityKm, 1)} km` });
        break;
      case "semana":
        value = `${nf(weekMin)} min`;
        sub = `de ${WEEK_GOAL} min na semana`;
        facts.push({
          label: "Falta para a meta",
          value: `${nf(Math.max(0, WEEK_GOAL - weekMin))} min`,
        });
        if (weekKm > 0) facts.push({ label: "Distância na semana", value: `${nf(weekKm, 1)} km` });
        break;
      case "calorias":
        value = `${nf(t?.kcal ?? 0)} kcal`;
        sub = kcalTarget ? `meta de ${nf(kcalTarget)} kcal` : "Sem meta definida";
        break;
      case "proteina":
        value = `${nf(t?.protein ?? 0)} g`;
        sub = proteinTarget ? `meta de ${nf(proteinTarget)} g` : "Sem meta definida";
        break;
      case "carbs":
        value = `${nf(t?.carbs ?? 0)} g`;
        sub = carbsTarget ? `meta de ${nf(carbsTarget)} g` : "Sem meta definida";
        break;
      case "gordura":
        value = `${nf(t?.fat ?? 0)} g`;
        sub = fatTarget ? `meta de ${nf(fatTarget)} g` : "Sem meta definida";
        break;
      case "sodio":
        value = `${nf(dayFood.sodiumMg)} mg`;
        sub = `limite de ${nf(SODIUM_LIMIT_MG)} mg por dia, cerca de 5 g de sal`;
        break;
      case "acucar":
        value = `${nf(dayFood.sugarG)} g`;
        sub = `limite de ${nf(sugarLimit)} g por dia`;
        break;
      case "supl":
        value = `${t?.supplements.taken ?? 0}/${t?.supplements.planned ?? 0}`;
        sub =
          t?.supplements.planned || t?.supplements.taken
            ? "doses de suplementos tomadas"
            : "Nenhuma dose prevista";
        break;
      case "med":
        value = `${t?.medication.taken ?? 0}/${t?.medication.planned ?? 0}`;
        sub =
          t?.medication.planned || t?.medication.taken
            ? "doses de medicação tomadas"
            : "Nenhuma dose prevista";
        break;
      case "streak":
        value = `${streak} ${streak === 1 ? "dia" : "dias"}`;
        sub = "em sequência, com registros todos os dias";
        break;
    }
    // Dia sem registro não entra na média: contaria como zero e esconderia o que foi feito.
    const known = (rows as { label: string; v: number | null }[]).filter((r) => r.v);
    const top = known.reduce<(typeof known)[number] | null>(
      (a, r) => (!a || (r.v ?? 0) > (a.v ?? 0) ? r : a),
      null,
    );
    const mean = known.length ? known.reduce((t, r) => t + (r.v ?? 0), 0) / known.length : null;
    const body = cfg.kind === "area";
    const stats: Fact[] =
      k === "streak"
        ? []
        : [
            ...facts,
            { label: body ? "Média das medidas" : "Média por dia com registro", value: fmt(mean) },
            ...(top && !body
              ? [{ label: "Maior registro", value: `${fmt(top.v)} em ${top.label}` }]
              : []),
            ...(body
              ? [{ label: "Medidas no período", value: `${known.length}` }]
              : [{ label: "Dias com registro", value: `${known.length} de ${rows.length}` }]),
            ...(hit != null && !body
              ? [{ label: "Dias na meta", value: `${hit} de ${rows.length}` }]
              : []),
          ];
    return { meta, cfg, value, sub, accent, stats, rows, fmt, goal };
  };
  const heroScene = SCENE[selected];
  const wideHero = window.innerWidth >= 1024;
  const detailView = detail && data ? describe(detail) : null;
  /** Quanto da meta já foi cumprido (0 a 1); null quando a medida não tem meta ou registro. */
  const part = (now: number, goal: number) => (goal > 0 ? now / goal : null);
  const progress: Record<MetricKey, number | null> = {
    bebidas: null,
    miccao: null,
    cafeina: (today?.extras?.caffeineMg ?? 0) / 400,
    lactose: (today?.extras?.lactoseG ?? 0) / LACTOSE_REF,
    alcool: (today?.extras?.alcoholG ?? 0) / ALCOHOL_REF,
    score: part(goalCount.met, goalTotal),
    agua: part(today?.waterMl ?? 0, waterTarget),
    peso: null,
    imc: null,
    metapeso: targetKg && lastWeight ? Math.max(0, goalPct) / 100 : null,
    sono: sleep ? sleep.hours / SLEEP_GOAL : null,
    exercicio: part(today?.activityMinutes ?? 0, EXERCISE_GOAL),
    semana: part(weekMin, WEEK_GOAL),
    calorias: part(today?.kcal ?? 0, kcalTarget),
    proteina: part(today?.protein ?? 0, proteinTarget),
    carbs: part(today?.carbs ?? 0, carbsTarget),
    gordura: part(today?.fat ?? 0, fatTarget),
    sodio: dayFood.sodiumMg / SODIUM_LIMIT_MG,
    acucar: dayFood.sugarG / sugarLimit,
    supl: part(today?.supplements.taken ?? 0, today?.supplements.planned ?? 0),
    med: part(today?.medication.taken ?? 0, today?.medication.planned ?? 0),
    streak: streak / 14,
  };
  // Serviço sem nenhum registro ou dose prevista no período não ocupa lugar no painel.
  const some = (get: (d: DayMetrics) => number | null | undefined) =>
    all.slice(-USED_DAYS).some((d) => (get(d) ?? 0) > 0);
  const used: Record<MetricKey, boolean> = {
    score: true,
    agua: some((d) => d.waterMl),
    bebidas: some((d) => sumOf(d, "bebidas")),
    miccao: some((d) => d.extras?.urine),
    cafeina: some((d) => d.extras?.caffeineMg),
    lactose: some((d) => d.extras?.lactoseG),
    alcool: some((d) => d.extras?.alcoholG),
    calorias: some((d) => d.kcal),
    proteina: some((d) => d.protein),
    carbs: some((d) => d.carbs),
    gordura: some((d) => d.fat),
    sodio: some((d) => dayLoad(d).sodiumMg),
    acucar: some((d) => dayLoad(d).sugarG),
    med: some((d) => d.medication.planned + d.medication.taken),
    supl: some((d) => d.supplements.planned + d.supplements.taken),
    sono: some((d) => d.sleep?.hours),
    exercicio: some((d) => d.activityMinutes),
    semana: some((d) => d.activityMinutes),
    peso: Boolean(lastWeight),
    imc: Boolean(bmi),
    metapeso: Boolean(lastWeight && targetKg),
    streak: streak > 0,
  };
  const idle = TILE_ORDER.filter((k) => !used[k]);
  const tiles = TILE_ORDER.filter((k) => used[k] || showIdle);
  // A cena recebe só registros reais do dia (ou da hora) escolhido.
  const focus = FOCUS[selected];
  const records = today && focus ? intakesFor(today, focus, hourly ? hour : null) : [];
  const opened = records.find((x) => x.id === item) ?? null;
  const doses = selected === "med" || selected === "supl";
  const MACRO_INK = { protein: "#fb7185", carbs: "#fbbf24", fat: "#a5b4fc" };
  const inkOf = (x: (typeof records)[number]) => {
    if (selected !== "calorias") return CHART[selected].color;
    // Borda pelo macronutriente que mais dá energia ao alimento.
    const kcal = { protein: x.protein * 4, carbs: x.carbs * 4, fat: x.fat * 9 };
    const top = (Object.keys(kcal) as (keyof typeof kcal)[]).sort((a, b) => kcal[b] - kcal[a])[0];
    return MACRO_INK[top];
  };
  const sceneItems =
    selected === "score"
      ? (today?.goals ?? [])
          .filter((g) => g.target > 0)
          .map((g, i) => ({
            label: g.label,
            value: g.pct,
            color: RING_COLORS[i % RING_COLORS.length],
          }))
      : [...records]
          .sort((a, b) => (focus ? valueIn(focus, b) - valueIn(focus, a) : 0))
          .slice(0, 24)
          .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
          .map((x) => ({
            id: x.id,
            label: x.name,
            value: focus ? valueIn(focus, x) : 0,
            note: focus ? valueText(focus, x) : undefined,
            color: inkOf(x),
            text:
              x.kind === "miccao"
                ? valueText("miccao", x).replace(" ml", "")
                : SCENE[selected] === "liquid" && x.kind === "bebida" && !foodPhoto(x.name)
                  ? nf(x.amount ?? x.caffeineMg ?? 0)
                  : undefined,
          }));
  const openGoal = (metric: GoalMetric) => {
    const k = GOAL_TILE[metric];
    setSelected(k);
    setItem(null);
    setHour(null);
    setView("dias");
    setDetail(k);
  };
  // Qual meta anda bem e qual pede atenção, contando só dias avaliados.
  const goalRank = (() => {
    const by = new Map<string, { met: number; all: number }>();
    for (const d of days)
      for (const g of d.goals) {
        if (g.status !== "atingida" && g.status !== "nao_atingida") continue;
        const x = by.get(g.label) ?? { met: 0, all: 0 };
        x.all += 1;
        if (g.status === "atingida") x.met += 1;
        by.set(g.label, x);
      }
    return [...by].sort((a, b) => b[1].met / b[1].all - a[1].met / a[1].all);
  })();
  const rankText = (r: (typeof goalRank)[number]) => `${r[0]}, ${r[1].met} de ${r[1].all} dias`;
  const goalFacts: Fact[] = goalRank.length
    ? [
        { label: "Mais cumprida", value: rankText(goalRank[0]) },
        ...(goalRank.length > 1
          ? [{ label: "Pede atenção", value: rankText(goalRank[goalRank.length - 1]) }]
          : []),
      ]
    : [];
  const hero = describe(selected);
  const HeroIcon = hero.meta.icon;
  const sceneValue =
    progress[selected] ??
    (selected === "miccao" || selected === "bebidas" ? Math.min(0.75, records.length / 8) : null) ??
    (selected === "peso" || selected === "imc"
      ? bmi
        ? Math.max(0.03, Math.min(1, (bmi - 15) / 25))
        : null
      : null);

  const ups = [
    nextUps?.agua && {
      key: "agua",
      alertKey: "ao-vivo-agua",
      title: "Próximo copo",
      color: "#38bdf8",
      up: nextUps.agua,
      actionLabel: "Bebi 250 ml",
      onAction: () => askWater(250),
    },
    nextUps?.refeicao && {
      key: "refeicao",
      alertKey: "ao-vivo-refeicao",
      title: "Próxima refeição",
      color: "#fdba74",
      up: nextUps.refeicao,
    },
    nextUps?.med && {
      key: "med",
      alertKey: "ao-vivo-medicacao",
      title: "Próxima dose",
      color: "#fb7185",
      up: nextUps.med,
    },
    nextUps?.supl && {
      key: "supl",
      alertKey: "ao-vivo-suplemento",
      title: "Próximo suplemento",
      color: "#c084fc",
      up: nextUps.supl,
    },
    nextUps?.exercicio && {
      key: "exercicio",
      alertKey: "ao-vivo-atividade",
      title: "Hora de se mexer",
      color: "#fdba74",
      up: nextUps.exercicio,
    },
    nextUps?.sono && {
      key: "sono",
      alertKey: "ao-vivo-sono",
      title: "Hora de desacelerar",
      color: "#a5b4fc",
      up: nextUps.sono,
    },
  ].filter(Boolean) as {
    key: string;
    alertKey: string;
    title: string;
    color: string;
    up: { at: number; from: number | null; detail: string };
    actionLabel?: string;
    onAction?: () => void;
  }[];

  const ui = (
    <div
      ref={root}
      className="nv-dark nv-flip nv-live-full fixed inset-0 z-[500] !max-h-none overflow-y-auto overscroll-contain bg-[var(--panel-2,#0a0e16)] text-white [scrollbar-width:thin] lg:overflow-hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      role="dialog"
      aria-modal="true"
      aria-label="Painel ao vivo"
    >
      <style>{LIVE_CSS}</style>
      <div className="relative mx-auto flex min-h-full max-w-[1720px] flex-col gap-3 p-3 pt-0 sm:px-4 lg:h-full lg:min-h-0">
        <header
          className="sticky top-0 z-20 -mx-3 flex shrink-0 flex-wrap items-center gap-2 border-b border-white/10 bg-[var(--panel-2,#0a0e16)] px-3 pb-2 sm:-mx-4 sm:gap-3 sm:px-4"
          style={{ paddingTop: "calc(env(safe-area-inset-top) + 0.5rem)" }}
        >
          {data && (
            <span
              key={data.at}
              aria-hidden="true"
              className="lv-tick absolute inset-x-0 bottom-[-1px] h-px bg-primary"
            />
          )}
          <span className="inline-flex items-center gap-2 rounded-full bg-primary/15 px-3 py-1.5 text-xs font-bold text-primary ring-1 ring-primary/40">
            <span className="relative flex size-2.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-75 motion-reduce:animate-none" />
              <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
            </span>{" "}
            Ao vivo
          </span>
          <span className="flex-1 sm:hidden" />
          <div className="order-last min-w-0 basis-full sm:order-none sm:flex-1 sm:basis-auto">
            <p className="truncate text-xs text-white/60 first-letter:uppercase">
              {dateFmt.format(now)}
              {name ? ` · ${name.split(" ")[0]}` : ""}
            </p>
            <p className="font-mono text-2xl font-extrabold tabular-nums leading-none sm:text-3xl">
              {clockFmt.format(now)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <HeaderBtn
              icon={RefreshCw}
              label="Atualizar"
              onClick={() => void load()}
              spin={loading}
            />
            <HeaderBtn icon={QrIcon} label="QR Code" onClick={() => setQr(true)} />
            <HeaderBtn
              icon={full ? Minimize2 : Maximize2}
              label={full ? "Sair da tela cheia" : "Tela cheia"}
              onClick={() => void toggleFull()}
            />
            <HeaderBtn icon={X} label="Fechar" onClick={onClose} />
          </div>
        </header>
        {hint && (
          <p className="flex items-start gap-2 rounded-2xl bg-white/10 p-3 text-xs text-white/80 ring-1 ring-white/15">
            <Info size={16} className="mt-0.5 shrink-0 text-cyan-300" />
            <span className="flex-1">
              Este navegador não libera a tela cheia. No iPhone, toque em Compartilhar e em{" "}
              <strong>Adicionar à Tela de Início</strong>; abrindo pelo ícone, o NextVita ocupa a
              tela toda, sem barra do navegador.
            </span>
            <button
              type="button"
              onClick={() => setHint(false)}
              className="rounded-lg bg-white/15 px-2.5 py-1 font-bold"
            >
              Entendi
            </button>
          </p>
        )}

        {!data ? (
          <p role="status" className="grid flex-1 place-items-center text-sm text-white/70">
            {error
              ? "Não foi possível carregar os dados agora. Toque em atualizar."
              : "Carregando seus dados…"}
          </p>
        ) : (
          <>
            <div className="lv-body">
              <PulseStrip onOpen={() => setPulse(true)} />
              <section
                aria-label={`Em destaque: ${hero.meta.title}`}
                className="lv-hero"
                data-photo={isStage(heroScene) || heroScene === "sky" || undefined}
                data-act={isToday && (selected === "peso" || selected === "agua")}
                data-scene={FULL[selected]}
                data-scene-day={isToday ? undefined : today?.day}
                data-list={records.length > 0}
                data-object={heroScene === "food" || undefined}
                data-roomy={sceneItems.length <= 5 || undefined}
                style={{ ["--k" as string]: hero.cfg.color }}
              >
                {!isStage(heroScene) && heroScene !== "sky" && (
                  <SceneBackdrop scene={FULL[selected]} />
                )}
                {heroScene === "food" && (
                  <RealObject
                    key={selected}
                    kind={OBJECT[selected]}
                    level={Math.max(0.04, Math.min(1, progress[selected] ?? 0))}
                    color={hero.cfg.color}
                    at={0.35}
                    label={`${hero.meta.title}: ${hero.value}. Arraste para girar.`}
                    className="lv-hero-object"
                  />
                )}
                {isStage(heroScene) && (
                  <div className="lv-hero-stage">
                    <LiveStage
                      key={selected}
                      kind={heroScene}
                      label={`${hero.meta.title}: ${hero.value}, ${hero.sub}`}
                      color={hero.cfg.color}
                      pct={progress[selected]}
                      done={selected === "semana" ? weekMin : (today?.activityMinutes ?? 0)}
                      goal={
                        selected === "metapeso"
                          ? targetKg || null
                          : selected === "semana"
                            ? WEEK_GOAL
                            : EXERCISE_GOAL
                      }
                      km={selected === "semana" ? weekKm : (today?.activityKm ?? 0)}
                      start={firstWeight?.kg ?? null}
                      now={lastWeight?.kg ?? null}
                      days={
                        selected === "semana"
                          ? week.map((d) => ({
                              day: d.day,
                              label: WEEKDAY.format(new Date(`${d.day}T12:00:00Z`)).slice(0, 3),
                              v: d.activityMinutes,
                            }))
                          : days.map((d) => ({
                              day: d.day,
                              label: ddmm(d.day),
                              v: d.hasData ? 1 : 0,
                            }))
                      }
                      active={today?.day}
                      onDay={pickDay}
                    />
                  </div>
                )}
                {!doses && selected !== "score" && !isStage(heroScene) && (
                  <LiveScene
                    kind={heroScene}
                    value={sceneValue}
                    color={hero.cfg.color}
                    items={sceneItems}
                    active={item}
                    onPick={(id) => setItem(id === item ? null : id)}
                    strict
                    head={
                      heroScene !== "food"
                        ? 126
                        : wideHero
                          ? sceneItems.length <= 5
                            ? 196
                            : 132
                          : 258
                    }
                    goalLine={selected === "agua"}
                    label={`Animação de ${hero.meta.title.toLowerCase()}: ${hero.value}`}
                  />
                )}
                {selected === "score" && today && (
                  <div className="lv-hero-goals">
                    <GoalCards goals={today.goals} onPick={openGoal} />
                  </div>
                )}
                {doses && today && (
                  <div className="lv-hero-mid !z-[1]">
                    <PillBox
                      days={all}
                      kind={selected === "med" ? "medication" : "supplements"}
                      color={hero.cfg.color}
                      active={today.day}
                      onPick={pickDay}
                    />
                  </div>
                )}
                {opened && (
                  <div className="lv-hero-mid">
                    <IntakeCard x={opened} onClose={() => setItem(null)} />
                  </div>
                )}
                {focus && !doses && !records.length && (
                  <p className="lv-hero-empty">
                    {hour !== null && hourly
                      ? `Nada registrado às ${hour}h.`
                      : `Nada registrado ${isToday ? "hoje" : `em ${ddmm(today?.day ?? "")}`}.`}
                  </p>
                )}
                <div className="lv-hero-top">
                  <div key={selected} className="lv-swap min-w-0">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-white/85">
                      <HeroIcon size={17} aria-hidden="true" className="shrink-0" />{" "}
                      {hero.meta.title}
                      {!isToday && today ? ` · ${dayTitle(today.day)}` : ""}
                    </h2>
                    <p className="mt-1.5 text-4xl font-extrabold leading-none tracking-tight tabular-nums sm:text-5xl">
                      {selected === "agua" ? `${nf(Math.round(waterShown))} ml` : hero.value}
                    </p>
                    <p className="mt-2 max-w-[34ch] text-sm font-medium text-white/80">
                      {hero.sub}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setView("dias");
                        setDetail(selected);
                      }}
                      className="pointer-events-auto inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-slate-950/55 pl-3 pr-2 text-[13px] font-semibold ring-1 ring-white/15 backdrop-blur-sm transition hover:bg-slate-950/80"
                    >
                      Ver detalhes <ChevronRight size={15} aria-hidden="true" />
                    </button>
                    <SceneButton
                      scene={FULL[selected]}
                      day={isToday ? undefined : today?.day}
                      className="pointer-events-auto"
                    />
                    {!isToday && (
                      <button
                        type="button"
                        onClick={() => pickDay(lastDay?.day ?? "")}
                        className="pointer-events-auto h-9 rounded-xl bg-primary px-3 text-[13px] font-bold text-primary-foreground"
                      >
                        Voltar para hoje
                      </button>
                    )}
                  </div>
                </div>

                {selected === "agua" && isToday && (
                  <div className="lv-hero-act">
                    {customOpen ? (
                      <div className="flex gap-2">
                        <input
                          autoComplete="off"
                          autoFocus
                          value={customMl}
                          onChange={(e) => setCustomMl(e.target.value.replace(/\D/g, ""))}
                          inputMode="numeric"
                          placeholder="ml"
                          aria-label="Quantidade de água em ml"
                          className="h-11 min-w-0 flex-1 rounded-xl bg-slate-950/70 px-3 text-base text-white outline-none ring-1 ring-white/20 placeholder:text-white/50 focus:ring-white/60"
                        />
                        <button
                          type="button"
                          disabled={!customMl}
                          onClick={() => askWater(Number(customMl))}
                          className="h-11 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground disabled:opacity-40"
                        >
                          Registrar
                        </button>
                        <button
                          type="button"
                          onClick={() => setCustomOpen(false)}
                          aria-label="Cancelar outro valor"
                          className="h-11 rounded-xl bg-white/10 text-sm font-bold ring-1 ring-white/15 backdrop-blur-sm transition hover:bg-white/20 active:scale-[.97] grid w-11 place-items-center"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-4 gap-2">
                        {[150, 250, 500].map((ml) => (
                          <button
                            key={ml}
                            type="button"
                            disabled={busy}
                            onClick={() => askWater(ml)}
                            aria-label={`Registrar ${ml} ml de água`}
                            className="h-11 rounded-xl bg-white/10 text-sm font-bold ring-1 ring-white/15 backdrop-blur-sm transition hover:bg-white/20 active:scale-[.97] disabled:opacity-50"
                          >
                            +{ml} ml
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setCustomOpen(true)}
                          aria-label="Outro valor"
                          className="h-11 rounded-xl bg-white/10 text-sm font-bold ring-1 ring-white/15 backdrop-blur-sm transition hover:bg-white/20 active:scale-[.97]"
                        >
                          Outro
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {selected === "peso" && isToday && (
                  <div className="lv-hero-act flex gap-2">
                    <button
                      type="button"
                      onClick={() => stepWeight(-0.1)}
                      aria-label="Diminuir 0,1 kg"
                      className="h-11 rounded-xl bg-white/10 text-sm font-bold ring-1 ring-white/15 backdrop-blur-sm transition hover:bg-white/20 active:scale-[.97] grid w-11 shrink-0 place-items-center"
                    >
                      <Minus size={15} />
                    </button>
                    <input
                      autoComplete="off"
                      value={weightInput}
                      onChange={(e) => setWeightInput(e.target.value)}
                      inputMode="decimal"
                      placeholder="kg hoje"
                      aria-label="Peso de hoje em kg"
                      className="h-11 w-24 min-w-0 rounded-xl bg-slate-950/70 px-2 text-center text-base font-bold text-white outline-none ring-1 ring-white/20 placeholder:text-sm placeholder:font-normal placeholder:text-white/50 focus:ring-white/60"
                    />
                    <button
                      type="button"
                      onClick={() => stepWeight(0.1)}
                      aria-label="Aumentar 0,1 kg"
                      className="h-11 rounded-xl bg-white/10 text-sm font-bold ring-1 ring-white/15 backdrop-blur-sm transition hover:bg-white/20 active:scale-[.97] grid w-11 shrink-0 place-items-center"
                    >
                      <Plus size={15} />
                    </button>
                    <button
                      type="button"
                      disabled={busy || !weightInput}
                      onClick={askWeight}
                      aria-label="Registrar peso de hoje"
                      className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-bold text-primary-foreground transition active:scale-[.98] disabled:opacity-50"
                    >
                      <Check size={15} /> Registrar
                    </button>
                  </div>
                )}

                {focus && records.length > 0 && (
                  <div className="lv-hero-list">
                    <IntakeStrip
                      list={records}
                      focus={focus}
                      active={item}
                      onPick={(id) => setItem(id === item ? null : id)}
                    />
                  </div>
                )}

                <div className="lv-hero-chart">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <h3 className="truncate text-[13px] font-semibold text-white/85">
                      {chart.title}
                    </h3>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="lv-days" role="group" aria-label="Dia mostrado">
                        <button
                          type="button"
                          aria-label="Dia anterior"
                          disabled={at <= 0}
                          onClick={() => pickDay(all[at - 1].day)}
                        >
                          <ChevronLeft size={16} aria-hidden="true" />
                        </button>
                        <span aria-live="polite">
                          {isToday ? "Hoje" : today ? ddmm(today.day) : ""}
                        </span>
                        <button
                          type="button"
                          aria-label="Dia seguinte"
                          disabled={isToday}
                          onClick={() => pickDay(all[at + 1].day)}
                        >
                          <ChevronRight size={16} aria-hidden="true" />
                        </button>
                      </div>
                      {HOURLY.has(selected) && (
                        <div
                          role="group"
                          aria-label="Período do gráfico"
                          className="inline-flex shrink-0 rounded-lg bg-white/10 p-0.5 text-xs font-semibold"
                        >
                          {(["dias", "hora"] as const).map((v) => (
                            <button
                              key={v}
                              type="button"
                              onClick={() => {
                                setView(v);
                                setHour(null);
                              }}
                              aria-pressed={view === v}
                              className={`h-7 rounded-md px-2.5 transition-colors ${view === v ? "bg-white text-slate-900" : "text-white/75"}`}
                            >
                              {v === "dias" ? "14 dias" : "Horas"}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="lv-chart-body min-h-0 flex-1">
                    {chartData.some((d) => d.v) ? (
                      chartEl
                    ) : (
                      <p className="grid h-full place-items-center text-center text-sm text-white/65">
                        {hourly
                          ? "Nada registrado neste dia."
                          : "O gráfico começa no seu primeiro registro."}
                      </p>
                    )}
                  </div>
                </div>
              </section>

              <ul className="lv-tiles">
                {tiles.map((k, i) => {
                  const v = describe(k);
                  const p = progress[k];
                  const last = (
                    v.rows as { label: string; v: number | null; day?: string }[]
                  ).slice(-7);
                  const top = Math.max(...last.map((x) => x.v ?? 0), 0.001);
                  // Peso e IMC mudam pouco: a coluna parte perto da menor medida.
                  const low =
                    v.cfg.kind === "area" ? Math.min(...last.map((x) => x.v ?? top)) * 0.985 : 0;
                  const go = () => {
                    choose(k);
                    // No celular a cena fica acima dos cartões: leva a pessoa até ela.
                    // Depois do redesenho: antes dele, o navegador cancela a rolagem.
                    if (window.innerWidth < 1024)
                      window.setTimeout(
                        () =>
                          root.current
                            ?.querySelector(".lv-hero")
                            ?.scrollIntoView?.({ block: "start", behavior: "smooth" }),
                        80,
                      );
                  };
                  return (
                    <li key={k} className="lv-in" style={{ ["--i" as string]: i }}>
                      <div
                        className="lv-tile"
                        data-on={selected === k}
                        data-idle={!used[k]}
                        style={{ ["--k" as string]: v.cfg.color }}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            go();
                            react(e);
                          }}
                          aria-pressed={selected === k}
                          aria-label={`${v.meta.title}: ${v.value}. ${v.sub}`}
                          className="lv-tile-main"
                        >
                          <b>{v.meta.title}</b>
                          <strong>{v.value === "—" ? "Sem registro" : v.value}</strong>
                          <small>
                            {!used[k]
                              ? "Toque para começar"
                              : p !== null && !SHORT[k]
                                ? `${Math.round(p * 100)}% ${LIMITS.has(k) ? "da referência" : "da meta"}`
                                : v.value === "—"
                                  ? v.sub
                                  : (SHORT[k] ?? v.sub)}
                          </small>
                        </button>
                        <span className="lv-art" aria-hidden="true">
                          {PHOTO[k] ? (
                            <img
                              src={PHOTO[k] as string}
                              alt=""
                              loading="lazy"
                              className="lv-photo"
                            />
                          ) : (
                            <RealObject
                              kind={OBJECT[k]}
                              level={
                                k === "miccao" && today
                                  ? METRICS.miccao.fill!(today)
                                  : Math.max(0.08, Math.min(1, p ?? 0.6))
                              }
                              color={v.cfg.color}
                              text={k === "peso" && lastWeight ? nf(lastWeight.kg, 1) : undefined}
                              label=""
                              className="size-full"
                            />
                          )}
                        </span>
                        {used[k] && (
                          <div className="lv-spark" role="group" aria-label="Últimos registros">
                            {last.map((x, n) => (
                              <button
                                key={n}
                                type="button"
                                disabled={!x.day}
                                data-on={
                                  v.cfg.kind === "area"
                                    ? n === last.length - 1
                                    : x.day === today?.day
                                }
                                title={`${x.label}: ${x.v ? v.fmt(x.v) : "sem registro"}`}
                                aria-label={`${x.label}: ${x.v ? v.fmt(x.v) : "sem registro"}`}
                                onClick={() => {
                                  go();
                                  if (x.day) pickDay(x.day);
                                }}
                              >
                                <i
                                  style={{
                                    transform: `scaleY(${x.v ? Math.max(0.12, (x.v - low) / (top - low || 1)) : 0.05})`,
                                  }}
                                />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
                {idle.length > 0 && (
                  <li className="lv-idle">
                    <button
                      type="button"
                      aria-expanded={showIdle}
                      onClick={() => setShowIdle(!showIdle)}
                    >
                      {showIdle
                        ? "Ocultar serviços sem uso"
                        : `Mostrar ${idle.length} sem uso: ${idle.map((k) => TILE_META[k].title).join(", ")}`}
                    </button>
                  </li>
                )}
              </ul>

              {ups.length > 0 && (
                <div role="group" aria-label="Agora e a seguir" className="lv-ups">
                  {ups.map((u) => (
                    <NextUpClock
                      key={u.key}
                      compact
                      alertKey={u.alertKey}
                      title={u.title}
                      color={u.color}
                      target={u.up.at}
                      from={u.up.from}
                      detail={u.up.detail}
                      actionLabel={u.actionLabel}
                      onAction={u.onAction}
                    />
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
      {pulse && <PulseSheet over onClose={() => setPulse(false)} />}
      {qr && (
        <div
          className="fixed inset-0 z-[505] grid place-items-center overflow-y-auto bg-slate-950/80 p-4"
          onClick={() => setQr(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="QR Code do NextVita"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl"
          >
            <QrShareCard variant="live" dark />
            <button
              type="button"
              onClick={() => setQr(false)}
              className="mx-auto mt-3 block h-11 rounded-xl bg-white/10 px-5 text-sm font-semibold ring-1 ring-white/15 hover:bg-white/20"
            >
              Voltar ao painel
            </button>
          </div>
        </div>
      )}
      {detailView && detail && today && (
        <LiveDetail
          title={detailView.meta.title}
          icon={detailView.meta.icon}
          color={detailView.cfg.color}
          value={detailView.value}
          sub={detailView.sub}
          pct={progress[detail] === null ? null : (progress[detail] ?? 0) * 100}
          facts={detail === "score" ? goalFacts : detailView.stats}
          art={
            SCENE[detail] === "food" && records.length ? (
              <LiveScene
                kind="food"
                value={sceneValue}
                color={detailView.cfg.color}
                items={sceneItems}
                active={item}
                onPick={setItem}
                strict
                head={0}
                label={`Alimentos de ${dayTitle(today.day)}`}
              />
            ) : (
              <RealObject
                key={detail}
                kind={OBJECT[detail]}
                level={
                  detail === "miccao"
                    ? METRICS.miccao.fill!(today)
                    : Math.min(1, Math.max(0, sceneValue ?? 0))
                }
                color={detailView.cfg.color}
                text={
                  detail === "peso" && lastWeight
                    ? nf(lastWeight.kg, 1)
                    : detail === "metapeso" && targetKg
                      ? nf(targetKg, 1)
                      : undefined
                }
                label={`${detailView.meta.title}: ${detailView.value}`}
                className="size-full"
              />
            )
          }
          days={all}
          day={today}
          onDay={pickDay}
          goals={detail === "score" ? today.goals : undefined}
          onGoal={openGoal}
          chart={{
            rows: detailView.rows,
            goal: detailView.goal,
            line: detailView.cfg.kind === "area",
            color: detailView.cfg.color,
            fmt: detailView.fmt,
            label: detailView.cfg.title,
          }}
          records={records}
          focus={focus}
          mark={item}
          listTitle={`${doses ? "Doses" : detail === "miccao" ? "Idas ao banheiro" : "O que foi consumido"} ${isToday ? "hoje" : `em ${ddmm(today.day)}`}`}
          onClose={() => setDetail(null)}
          onOpen={
            tileArea[detail] ? () => openArea?.(tileArea[detail] as ClientSection) : undefined
          }
        />
      )}
      {toast && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-6 z-[510] mx-auto w-fit max-w-[90vw] rounded-2xl bg-white px-5 py-3 text-sm font-bold text-slate-900 shadow-2xl"
        >
          {toast}
        </div>
      )}
      {pending && (
        <ConfirmSheet
          busy={busy}
          onCancel={() => !busy && setPending(null)}
          onConfirm={() => void runPending()}
          title={
            pending.type === "water" ? "Confirmar registro de água?" : "Confirmar registro de peso?"
          }
          lines={
            pending.type === "water"
              ? [`Registrar ${pending.ml} ml de água agora.`, "Horário do Acre (UTC−5)."]
              : [
                  `Registrar ${nf(pending.kg, 1)} kg para hoje.`,
                  "Registros de peso salvos ficam protegidos contra alterações acidentais.",
                ]
          }
          confirmLabel="Confirmar registro"
        />
      )}
    </div>
  );
  return typeof document === "undefined" ? null : createPortal(ui, document.body);
}

/** Cada medida do painel e a cena que ela abre em tela cheia. */
const FULL: Record<MetricKey, SceneKey> = {
  score: "metas",
  agua: "agua",
  bebidas: "bebidas",
  miccao: "miccao",
  cafeina: "cafeina",
  peso: "peso",
  imc: "medidas",
  metapeso: "peso",
  sono: "sono",
  exercicio: "atividade",
  semana: "atividade",
  calorias: "calorias",
  proteina: "proteina",
  carbs: "carbo",
  gordura: "gordura",
  sodio: "sodio",
  acucar: "acucar",
  supl: "suplementos",
  med: "medicacao",
  lactose: "lactose",
  alcool: "alcool",
  streak: "metas",
};

const liveButtonClass =
  "inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#10151f] px-3 text-xs font-bold text-white ring-1 ring-white/25 transition hover:bg-[#1c2433] [&>svg:first-child]:text-[#3fe0c8]";

type Link = PatientLink;
/** Botão "Ao vivo" para qualquer tela do cliente: aparece sempre e procura o prontuário da conta ao abrir. */
export function LiveModeLauncher({
  iconOnlyOnMobile = false,
  className = "",
}: {
  iconOnlyOnMobile?: boolean;
  className?: string;
}) {
  const [link, setLink] = useState<Link | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let active = true;
    void findPatientLink().then(
      (l) => {
        if (active && l) setLink(l);
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!msg) return;
    const t = window.setTimeout(() => setMsg(""), 3500);
    return () => window.clearTimeout(t);
  }, [msg]);
  async function openLive() {
    void enterFullscreen(); // precisa acontecer direto do toque, antes de qualquer espera
    if (link) {
      setOpen(true);
      return;
    }
    setBusy(true);
    try {
      const found = await findPatientLink();
      if (found) {
        setLink(found);
        setOpen(true);
      } else {
        void exitFullscreen();
        setMsg("Não encontramos o seu prontuário. Entre novamente e tente de novo.");
      }
    } catch {
      void exitFullscreen();
      setMsg("Não foi possível abrir o painel ao vivo agora.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        onClick={() => void openLive()}
        disabled={busy}
        title="Painel ao vivo em tela cheia"
        aria-label="Abrir painel ao vivo em tela cheia"
        className={`${liveButtonClass} disabled:opacity-60 ${className}`}
      >
        <Radio size={15} className="animate-pulse" />{" "}
        <span className={iconOnlyOnMobile ? "hidden sm:inline" : ""}>Ao vivo</span>{" "}
        <Maximize2 size={14} className={iconOnlyOnMobile ? "hidden sm:block" : ""} />
      </button>
      {open && link && (
        <LiveDashboard
          patientId={link.patientId}
          ownerId={link.ownerId}
          heightCm={link.heightCm}
          name={link.name}
          onClose={() => setOpen(false)}
        />
      )}
      {msg &&
        createPortal(
          <div
            role="alert"
            className="fixed inset-x-0 bottom-6 z-[600] mx-auto w-fit max-w-[90vw] rounded-2xl bg-slate-900 px-5 py-3 text-sm font-bold text-white shadow-2xl"
          >
            {msg}
          </div>,
          document.body,
        )}
    </>
  );
}
