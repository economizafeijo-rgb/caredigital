import { useEffect, useMemo, useRef } from "react";
import { Check, ChevronLeft, Clock3, Minus, X } from "lucide-react";
import {
  acreDay,
  type HistoryEntry,
  type HistoryGroup,
  type HistoryStatus,
} from "@/lib/care-history";
import { shortFood } from "@/lib/day-plate";
import { foodPhoto } from "@/lib/food-photo";
import { parseFoodText, sumNutrients } from "@/lib/food-parser";
import { FoodPhoto } from "./FoodPhoto";
import { MacroList, MacroStrip } from "./RecipeViews";
import { LOOK, statusLabel, typeIcon } from "./history-look";

const DAYS = 30;
const DAY_MS = 86_400_000;
const nf = (v: number) => Math.round(v).toLocaleString("pt-BR");
const noon = (key: string) => new Date(`${key}T12:00:00-05:00`);
const format = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Rio_Branco", ...options });
  return (at: string | Date) => f.format(new Date(at));
};
const weekday = format({ weekday: "short" });
const long = format({ weekday: "long", day: "numeric", month: "long" });
const hour = format({ hour: "2-digit", minute: "2-digit" });
/** "2026-12-24" → "Quinta-feira, 24 de dezembro" */
export const longDay = (key: string) => {
  const text = long(noon(key));
  return text.charAt(0).toUpperCase() + text.slice(1);
};
const GROUPS: HistoryGroup[] = ["liquidos", "refeicoes", "cuidados", "ajustes"];

/** Calendário dos últimos 30 dias: a barra de cada dia mostra quanto e de que tipo foi registrado. */
export function DayStrip({
  items,
  group,
  day,
  onDay,
}: {
  items: HistoryEntry[];
  group: "todos" | HistoryGroup;
  day: string | null;
  onDay: (key: string) => void;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const days = useMemo(() => {
    const now = Date.now();
    const list = Array.from({ length: DAYS }, (_, i) => ({
      key: acreDay(new Date(now - (DAYS - 1 - i) * DAY_MS).toISOString()),
      counts: { liquidos: 0, refeicoes: 0, cuidados: 0, ajustes: 0 },
    }));
    const byKey = new Map(list.map((d) => [d.key, d]));
    for (const item of items) {
      const d = byKey.get(acreDay(item.occurredAt));
      if (d) d.counts[item.group] += 1;
    }
    return list;
  }, [items]);
  const show = group === "todos" ? GROUPS : [group];
  const sum = (d: (typeof days)[number]) => show.reduce((a, g) => a + d.counts[g], 0);
  const max = Math.max(1, ...days.map(sum));
  // O dia escolhido fica à vista sem mexer na rolagem da página.
  const placed = useRef(false);
  useEffect(() => {
    const box = rail.current;
    const cell = box?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? box?.lastElementChild;
    if (!box || !cell) return;
    const at = cell.getBoundingClientRect().left - box.getBoundingClientRect().left;
    box.scrollTo?.({
      left: box.scrollLeft + at - box.clientWidth / 2 + 24,
      behavior: placed.current ? "smooth" : "auto",
    });
    placed.current = items.length > 0;
  }, [day, items.length]);
  return (
    <div ref={rail} role="group" aria-label="Escolher o dia" className="nv-hist-days">
      {days.map((d, i) => {
        const total = sum(d);
        return (
          <button
            key={d.key}
            type="button"
            aria-pressed={d.key === day}
            aria-label={`${longDay(d.key)}: ${total} ${total === 1 ? "registro" : "registros"}`}
            onClick={() => onDay(d.key)}
          >
            <small>{i === DAYS - 1 ? "Hoje" : weekday(noon(d.key)).replace(".", "")}</small>
            <b>{d.key.slice(8)}</b>
            <span aria-hidden="true" style={{ width: `${total ? 30 + (total / max) * 70 : 0}%` }}>
              {show.map(
                (g) =>
                  d.counts[g] > 0 && (
                    <i key={g} style={{ flexGrow: d.counts[g], background: LOOK[g].color }} />
                  ),
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Nome do que foi consumido, sem a quantidade. */
const consumed = (entry: HistoryEntry) =>
  entry.record?.kind === "beverage" && entry.record.value
    ? entry.record.value
    : entry.title.split(" · ")[0];
/** Foto do próprio alimento ou bebida do registro, quando existe. */
function photoOf(entry: HistoryEntry): string | null {
  if (entry.group === "liquidos")
    return entry.subtype === "meta_diaria"
      ? foodPhoto("Água")
      : (foodPhoto(consumed(entry)) ?? foodPhoto(entry.title.split(" · ")[0]));
  if (entry.group !== "refeicoes") return null;
  const food = entry.description ? parseFoodText(entry.description)[0] : undefined;
  return food ? foodPhoto(food.name) : null;
}

export function EntryPhoto({ entry, className = "" }: { entry: HistoryEntry; className?: string }) {
  const src = photoOf(entry);
  const Icon = typeIcon(entry);
  return src ? (
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      className={`shrink-0 rounded-xl object-cover ${className}`}
    />
  ) : (
    <span
      className={`grid shrink-0 place-items-center rounded-xl ${className}`}
      style={{
        background: `color-mix(in oklab, ${LOOK[entry.group].color} 18%, var(--card))`,
        color: `color-mix(in oklab, ${LOOK[entry.group].color} 70%, var(--foreground))`,
      }}
    >
      <Icon size={20} aria-hidden="true" />
    </span>
  );
}

const GOOD = new Set<HistoryStatus>(["confirmado", "registrado", "meta_atingida"]);
const BAD = new Set<HistoryStatus>([
  "nao_confirmado",
  "nao_bebi",
  "meta_nao_atingida",
  "nao_cumprido",
]);
export function StatusIcon({ status }: { status: HistoryStatus }) {
  const Icon = GOOD.has(status) ? Check : BAD.has(status) ? X : Minus;
  return (
    <span
      title={statusLabel[status]}
      className={`grid size-6 shrink-0 place-items-center rounded-full ${GOOD.has(status) ? "bg-emerald-500/18 text-emerald-700 dark:text-emerald-300" : BAD.has(status) ? "bg-amber-500/20 text-amber-800 dark:text-amber-300" : "bg-muted text-muted-foreground"}`}
    >
      <Icon size={14} strokeWidth={3} aria-hidden="true" />
      <span className="sr-only">{statusLabel[status]}</span>
    </span>
  );
}

/** Capa do detalhe: a foto do que foi consumido, com nome, data e situação. */
export function EntryCover({ entry, onBack }: { entry: HistoryEntry; onBack: () => void }) {
  return (
    <div className="nv-hist-cover nv-dark">
      <img src={photoOf(entry) ?? LOOK[entry.group].img} alt="" />
      <button
        type="button"
        onClick={onBack}
        aria-label="Voltar à lista"
        className="absolute left-3 top-3 z-10 grid size-11 place-items-center rounded-full bg-black/55 text-white lg:hidden"
      >
        <ChevronLeft size={20} aria-hidden="true" />
      </button>
      <div>
        <h3 className="break-words font-display text-2xl font-extrabold leading-tight">
          {entry.title}
        </h3>
        <p className="mt-1 text-[13px] text-white/85">
          {longDay(acreDay(entry.occurredAt))}, {hour(entry.occurredAt)}
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-[13px] font-semibold">
          <StatusIcon status={entry.status} /> {statusLabel[entry.status]}
        </p>
      </div>
    </div>
  );
}

/** Diferença entre o previsto e o feito, em palavras. */
function delay(entry: HistoryEntry) {
  if (!entry.scheduledAt || !GOOD.has(entry.status)) return "";
  const min = Math.round((Date.parse(entry.occurredAt) - Date.parse(entry.scheduledAt)) / 60000);
  if (Math.abs(min) < 5) return "no horário";
  const abs = Math.abs(min);
  const text =
    abs < 60 ? `${abs} min` : `${Math.floor(abs / 60)} h ${abs % 60 ? `${abs % 60} min` : ""}`;
  return `${text.trim()} ${min > 0 ? "depois" : "antes"}`;
}

/** O que o registro representou: alimentos e nutrientes da refeição, ou a parte da bebida no dia. */
export function EntryFacts({
  entry,
  day,
  onPick,
}: {
  entry: HistoryEntry;
  /** Todos os registros do mesmo dia. */
  day: HistoryEntry[];
  onPick: (entry: HistoryEntry) => void;
}) {
  const foods = useMemo(
    () =>
      entry.group === "refeicoes" && entry.description
        ? parseFoodText(entry.description)
        : entry.group === "liquidos" && entry.amountMl
          ? parseFoodText(consumed(entry), entry.amountMl)
          : [],
    [entry],
  );
  const n = sumNutrients(foods.map((f) => f.nutrients));
  const drinks = day
    .filter(
      (x) => x.group === "liquidos" && (x.amountMl ?? 0) > 0 && GOOD.has(x.status) && x.record,
    )
    .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));
  const totalMl = drinks.reduce((a, x) => a + x.amountMl!, 0);
  const inDay = drinks.some((x) => x.id === entry.id);
  const late = delay(entry);
  return (
    <div className="nv-fade-in grid gap-4" key={entry.id}>
      {entry.scheduledAt && (
        <p className="flex items-center gap-2 text-[13px]">
          <Clock3 size={16} aria-hidden="true" className="text-muted-foreground" />
          Previsto para {hour(entry.scheduledAt)}
          {late && <b>{late}</b>}
        </p>
      )}
      {inDay && (
        <div>
          <p className="text-[13px]">
            <b>{Math.round((entry.amountMl! / totalMl) * 100)}%</b> dos {nf(totalMl)} ml bebidos no
            dia. Toque numa parte para ver a bebida.
          </p>
          <div className="mt-2 flex h-11 gap-1">
            {drinks.map((x) => (
              <button
                key={x.id}
                type="button"
                aria-pressed={x.id === entry.id}
                aria-label={`${x.title}, ${hour(x.occurredAt)}`}
                title={`${x.title}, ${hour(x.occurredAt)}`}
                onClick={() => onPick(x)}
                className="nv-hist-sip"
                style={{ flexGrow: x.amountMl }}
              >
                <EntryPhoto entry={x} className="size-full !rounded-none" />
              </button>
            ))}
          </div>
        </div>
      )}
      {foods.length > 0 && n.kcal > 0 && (
        <div className="grid gap-2.5">
          {entry.group === "refeicoes" && (
            <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
              {foods.map((f) => (
                <li key={f.id} className="flex min-w-0 items-center gap-2.5 py-1">
                  <FoodPhoto name={f.name} className="size-10" />
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate text-[13px] font-semibold">
                      {shortFood(f.name)}
                    </span>
                    <span className="text-[13px] tabular-nums text-muted-foreground">
                      {nf(f.grams)} g, {nf(f.nutrients.kcal)} kcal
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[13px] text-muted-foreground">
            <b className="text-lg tabular-nums text-foreground">{nf(n.kcal)} kcal</b> estimadas
          </p>
          <MacroStrip n={n} className="h-2" />
          <MacroList n={n} />
        </div>
      )}
      {entry.description && !(entry.group === "refeicoes" && foods.length > 0) && (
        <p className="break-words text-sm leading-relaxed text-muted-foreground">
          {entry.description}
        </p>
      )}
      {entry.automatic && (
        <p className="text-[13px] text-muted-foreground">
          Ajuste automático da programação, não conta como consumo.
        </p>
      )}
    </div>
  );
}
