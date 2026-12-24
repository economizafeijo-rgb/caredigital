import { useId, useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { Ingredient } from "@/lib/nutrition-catalog";
import {
  baseUnit,
  clampPortion,
  foodIsLiquid,
  MAX_PORTION,
  portionUnits,
} from "@/lib/portion-units";
import { Crockery } from "./DayPlate";
import { foodVisual } from "./FoodArt";
import { FoodPhoto } from "./FoodPhoto";

const n1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const GLASS = 400;

/** A porção em escala: a comida cresce no prato e a bebida sobe no copo. */
export function PortionPlate({ food, amount }: { food: Ingredient; amount: number }) {
  const uid = useId().replace(/:/g, "");
  if (foodIsLiquid(food)) {
    const color = foodVisual(food.name).color;
    const level = Math.min(1, amount / GLASS);
    return (
      <svg
        viewBox="-90 -112 180 224"
        role="img"
        aria-label={`Copo com ${n1(amount)} ml de ${food.name}`}
        className="mx-auto block h-full max-h-44 w-full lg:[@media(max-height:860px)]:max-h-32"
      >
        <defs>
          <clipPath id={`${uid}cup`}>
            <path d="M-56,-94 L-44,90 Q-43,98 -35,98 L35,98 Q43,98 44,90 L56,-94Z" />
          </clipPath>
          <linearGradient id={`${uid}shine`}>
            <stop offset="0" stopColor="#fff" stopOpacity=".35" />
            <stop offset=".22" stopColor="#fff" stopOpacity=".04" />
            <stop offset=".8" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity=".18" />
          </linearGradient>
        </defs>
        <ellipse cy="102" rx="52" ry="6" fill="#000" opacity=".28" />
        <g clipPath={`url(#${uid}cup)`}>
          <rect x="-70" y="-100" width="140" height="200" className="fill-foreground/5" />
          <g
            className="nv-pour"
            style={{ transform: `translateY(${(98 - level * 172).toFixed(1)}px)` }}
          >
            <path
              className="nv-wave"
              d="M-140,0 q17.5,-7 35,0 t35,0 t35,0 t35,0 t35,0 t35,0 t35,0 t35,0 V210 H-140Z"
              fill={color}
            />
          </g>
          <rect x="-70" y="-100" width="140" height="200" fill={`url(#${uid}shine)`} />
        </g>
        <path
          d="M-56,-94 L-44,90 Q-43,98 -35,98 L35,98 Q43,98 44,90 L56,-94"
          fill="none"
          className="stroke-foreground/45"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        {[100, 200, 300].map((ml) => {
          const y = 98 - (ml / GLASS) * 172;
          return (
            <g key={ml}>
              <line x1="30" x2="42" y1={y} y2={y} className="stroke-foreground/50" />
              <text x="58" y={y + 3.5} className="fill-muted-foreground text-[10px] font-semibold">
                {ml}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }
  const scale = Math.min(1, Math.max(0.2, Math.sqrt(amount / 400)));
  return (
    <div
      role="img"
      aria-label={`Prato com ${n1(amount)} g de ${food.name}`}
      className="relative mx-auto aspect-square w-full max-w-48 lg:[@media(max-height:860px)]:max-w-32"
    >
      <svg viewBox="-150 -150 300 300" className="nv-plate" aria-hidden="true">
        <Crockery uid={uid} />
      </svg>
      <div className="absolute inset-[15%] grid place-items-center">
        <div
          key={food.id}
          className="nv-serve size-full"
          style={{ ["--nv-serve" as string]: scale }}
        >
          <FoodPhoto
            name={food.name}
            className="size-full !rounded-full shadow-[0_6px_14px_rgb(28_18_6/.5)]"
          />
        </div>
      </div>
    </div>
  );
}

/** Escolha da quantidade: medida caseira, passo a passo, régua e valor digitado. */
export function PortionControls({
  food,
  amount,
  onAmount,
}: {
  food: Ingredient;
  amount: number;
  onAmount: (v: number) => void;
}) {
  const units = portionUnits(food);
  const [unitKey, setUnitKey] = useState(units[0].key);
  const [draft, setDraft] = useState<string | null>(null);
  const unit = units.find((u) => u.key === unitKey) ?? units[0];
  const base = baseUnit(food);
  const qty = amount / unit.base;
  const set = (q: number) => {
    setDraft(null);
    onAmount(clampPortion(q * unit.base));
  };
  const step =
    "grid size-10 shrink-0 place-items-center rounded-xl bg-muted transition-transform hover:brightness-110 active:scale-90";
  return (
    <div className="grid min-w-0 gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <button
          type="button"
          aria-label="Diminuir quantidade"
          onClick={() => set(Math.max(unit.step, qty - unit.step))}
          className={step}
        >
          <Minus size={16} />
        </button>
        <input
          autoComplete="off"
          inputMode="decimal"
          aria-label={`Quantidade em ${unit.label.toLowerCase()}`}
          value={draft ?? String(Math.round(qty * 10) / 10).replace(".", ",")}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={() => setDraft(null)}
          onChange={(e) => {
            setDraft(e.target.value);
            const v = Number(e.target.value.replace(",", "."));
            if (v > 0) onAmount(clampPortion(v * unit.base));
          }}
          className="h-10 w-20 !rounded-xl border border-border bg-background text-center text-lg font-bold tabular-nums"
        />
        <button
          type="button"
          aria-label="Aumentar quantidade"
          onClick={() => set(qty + unit.step)}
          className={step}
        >
          <Plus size={16} />
        </button>
        <label className="min-w-0 flex-1 basis-36">
          <span className="sr-only">Medida</span>
          <select
            value={unit.key}
            onChange={(e) => {
              const next = units.find((u) => u.key === e.target.value)!;
              setDraft(null);
              setUnitKey(next.key);
              // Medida caseira começa em número redondo; em gramas a quantidade continua a mesma.
              if (next.base > 1)
                onAmount(clampPortion(Math.max(1, Math.round(amount / next.base)) * next.base));
            }}
            className="h-10 w-full !rounded-xl border border-border bg-background px-3 text-sm font-semibold"
          >
            {units.map((u) => (
              <option key={u.key} value={u.key}>
                {u.label}
                {u.base > 1 ? ` (${u.base} ${base})` : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      <input
        type="range"
        min={5}
        max={600}
        step={5}
        value={Math.min(600, amount)}
        aria-label={`Ajustar em ${base}`}
        aria-valuetext={`${n1(amount)} ${base}`}
        onChange={(e) => {
          setDraft(null);
          onAmount(clampPortion(Number(e.target.value)));
        }}
        className="nv-range w-full !h-1.5"
        style={{ ["--nv-pct" as string]: `${(Math.min(600, amount) / 600) * 100}%` }}
      />
      {amount >= MAX_PORTION && (
        <p className="text-[13px] text-muted-foreground">
          O limite de um registro é {n1(MAX_PORTION)} {base}.
        </p>
      )}
    </div>
  );
}
