import { useMemo } from "react";
import { Coffee, Cookie, Moon, Plus, Sun, UtensilsCrossed } from "lucide-react";
import { sumNutrients, type Nutrients } from "@/lib/food-parser";
import type { DailyNutrition } from "./DailyNutritionPanel";

const tz = "America/Rio_Branco";
const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");
const hourOf = (iso: string) => {
  const p = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));
  return (
    Number(p.find((x) => x.type === "hour")?.value ?? 0) +
    Number(p.find((x) => x.type === "minute")?.value ?? 0) / 60
  );
};
const nutrientsOf = (e: DailyNutrition["entries"][number]): Nutrients =>
  e.direct ?? sumNutrients(e.foods.map((f) => f.nutrients));

const SLOTS = [
  { id: "cafe", label: "Café da manhã", icon: Coffee, from: 0, to: 10 },
  { id: "almoco", label: "Almoço", icon: UtensilsCrossed, from: 10, to: 14.5 },
  { id: "lanche", label: "Lanche", icon: Cookie, from: 14.5, to: 18 },
  { id: "jantar", label: "Jantar", icon: Moon, from: 18, to: 24 },
] as const;

/** Semicírculo de -90° a 90°; ponteiro em `ratio` (0 a 1,3). */
function Gauge({ ratio, over }: { ratio: number; over: boolean }) {
  const r = 84;
  const cx = 110;
  const cy = 108;
  const pt = (t: number, rad = r) => {
    const a = Math.PI * (1 - t);
    return [cx + rad * Math.cos(a), cy - rad * Math.sin(a)] as const;
  };
  const [x0, y0] = pt(0);
  const [x1, y1] = pt(1);
  const t = Math.max(0, Math.min(1, ratio / 1.3));
  const [nx, ny] = pt(t, r - 22);
  const [kx, ky] = pt(t, r + 14);
  return (
    <svg
      viewBox="0 0 220 124"
      width="240"
      height="135"
      style={{ width: "100%", maxWidth: 240, height: "auto", display: "block", margin: "0 auto" }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="nv-gauge" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#4fb89d" />
          <stop offset="0.55" stopColor="#a6d36a" />
          <stop offset="0.72" stopColor="#f1d64a" />
          <stop offset="0.86" stopColor="#f59e4a" />
          <stop offset="1" stopColor="#e5584f" />
        </linearGradient>
      </defs>
      <path
        d={`M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`}
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.08"
        strokeWidth="16"
        strokeLinecap="round"
      />
      <path
        d={`M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`}
        fill="none"
        stroke="url(#nv-gauge)"
        strokeWidth="12"
        strokeLinecap="round"
      />
      {Array.from({ length: 27 }, (_, i) => {
        const [ax, ay] = pt(i / 26, r - 15);
        const [bx, by] = pt(i / 26, r - (i % 5 === 0 ? 24 : 20));
        return (
          <line
            key={i}
            x1={ax}
            y1={ay}
            x2={bx}
            y2={by}
            stroke="currentColor"
            strokeOpacity="0.28"
            strokeWidth="1"
          />
        );
      })}
      <line
        x1={nx}
        y1={ny}
        x2={kx}
        y2={ky}
        stroke={over ? "#e5584f" : "currentColor"}
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Balanço calórico do dia no estilo de aplicativo de saúde: medidor, consumidas x meta e atalhos por refeição. */
export function EnergyGaugeCard({
  data,
  onRegister,
}: {
  data: DailyNutrition;
  onRegister?: () => void;
}) {
  const { total, target } = data;
  const eaten = Math.round(total.kcal);
  const goal = Math.round(target.kcal);
  const diff = goal - eaten;
  const over = diff < 0;
  const ratio = goal ? eaten / goal : 0;
  const bySlot = useMemo(
    () =>
      SLOTS.map((s) => {
        const list = data.entries.filter((e) => {
          if (e.entryType === "beverage") return false;
          const h = hourOf(e.at);
          return h >= s.from && h < s.to;
        });
        return {
          ...s,
          count: list.length,
          kcal: list.reduce((a, e) => a + nutrientsOf(e).kcal, 0),
        };
      }),
    [data.entries],
  );
  return (
    <section
      aria-label="Balanço de calorias de hoje"
      className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold">Balanço de calorias</h3>
        <span className="text-[11px] font-semibold text-muted-foreground">
          {Math.round(ratio * 100)}% da meta
        </span>
      </div>
      <div className="relative mx-auto mt-2 w-full max-w-[240px] text-foreground">
        <Gauge ratio={ratio} over={over} />
        <div className="absolute inset-x-0 bottom-0 grid justify-items-center leading-none">
          <span className="text-[11px] font-semibold text-muted-foreground">
            {over ? "Acima da meta" : "Ainda pode comer"}
          </span>
          <span
            className={`mt-0.5 text-3xl font-extrabold tabular-nums ${over ? "text-rose-500" : ""}`}
          >
            {over ? "+" : ""}
            {n0(Math.abs(diff))}
            <span className="ml-1 text-sm font-semibold text-muted-foreground">kcal</span>
          </span>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
            <UtensilsCrossed size={17} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <dt className="truncate text-[11.5px] font-semibold text-muted-foreground">
              Consumidas
            </dt>
            <dd className="text-xl font-extrabold tabular-nums leading-tight">
              {n0(eaten)} <span className="text-xs font-semibold text-muted-foreground">kcal</span>
            </dd>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-300">
            <Sun size={17} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <dt className="truncate text-[11.5px] font-semibold text-muted-foreground">
              Meta do dia
            </dt>
            <dd className="text-xl font-extrabold tabular-nums leading-tight">
              {n0(goal)} <span className="text-xs font-semibold text-muted-foreground">kcal</span>
            </dd>
          </div>
        </div>
      </dl>
      <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {bySlot.map((s) => {
          const Icon = s.icon;
          const done = s.count > 0;
          return (
            <li key={s.id} className="min-w-0">
              <button
                type="button"
                onClick={onRegister}
                className="flex h-full w-full min-w-0 flex-col items-start gap-1 rounded-xl bg-muted/60 px-3 py-2.5 text-left transition hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400"
              >
                <span className="flex w-full items-center justify-between">
                  <span
                    className={`grid size-8 place-items-center rounded-lg ${done ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300" : "bg-background text-muted-foreground"}`}
                  >
                    <Icon size={16} aria-hidden="true" />
                  </span>
                  {!done && (
                    <Plus
                      size={18}
                      className="text-emerald-600 dark:text-emerald-300"
                      aria-hidden="true"
                    />
                  )}
                </span>
                <span className="w-full truncate text-[12.5px] font-bold">{s.label}</span>
                <span className="text-[11.5px] tabular-nums text-muted-foreground">
                  {done ? `${n0(s.kcal)} kcal` : "Registrar"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
