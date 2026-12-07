import { useEffect, useMemo, useRef, useState } from "react";
import { Clock, Minus, Plus, Save, Target, TriangleAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { checkIntake } from "@/lib/hydration-need";
import { acreDateKey, acreDateTimeInput, acreEndOfDay, acreStartOfDay } from "@/lib/acre-time";
import { HowItWorks, drinkHowTo } from "./HowItWorks";

const nf = (n: number) => n.toLocaleString("pt-BR");
/** Volume em que o copo da animação fica cheio (acima disso a água "transborda"). */
const GLASS_MAX = 600;
const MIN_ML = 10;
const MAX_ML = 1500;

const CUPS: { ml: number; label: string }[] = [
  { ml: 100, label: "Gole" },
  { ml: 200, label: "Copo" },
  { ml: 300, label: "Copo grande" },
  { ml: 500, label: "Garrafa" },
  { ml: 750, label: "Garrafa grande" },
];

const BACK: { min: number; label: string }[] = [
  { min: 0, label: "Agora" },
  { min: 15, label: "15 min" },
  { min: 30, label: "30 min" },
  { min: 60, label: "1 h" },
  { min: 120, label: "2 h" },
];

type Entry = { ml: number; t: number };
type Day = { entries: Entry[]; goal: number; loaded: boolean };

const asMs = (inputValue: string) => new Date(`${inputValue}:00-05:00`).getTime();

function describeAmount(ml: number) {
  if (ml <= 120) return "um gole";
  if (ml <= 260) return "cerca de 1 copo";
  if (ml <= 380) return "1 copo grande";
  if (ml <= 650) return "uma garrafinha";
  return `${(ml / 500).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} garrafas`;
}

function relative(minutes: number) {
  if (Math.abs(minutes) < 1.5) return "agora";
  if (minutes < 0) return `daqui a ${Math.round(-minutes)} min`;
  if (minutes < 60) return `há ${Math.round(minutes)} min`;
  if (minutes < 24 * 60) {
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return `há ${h} h${m ? ` ${m} min` : ""}`;
  }
  return `há ${Math.round(minutes / 1440)} dia(s)`;
}

/** Carrega o que já foi bebido hoje e a meta, só para leitura (nada é gravado aqui). */
function useToday(patientId: string): Day {
  const [day, setDay] = useState<Day>({ entries: [], goal: 0, loaded: false });
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const db = supabase as any;
        if (!db?.from) return;
        const key = acreDateKey();
        const from = acreStartOfDay(key).toISOString();
        const to = acreEndOfDay(key).toISOString();
        const [w, b, g, p] = await Promise.all([
          db
            .from("care_hydration")
            .select("amount_ml,recorded_at")
            .eq("patient_id", patientId)
            .gte("recorded_at", from)
            .lt("recorded_at", to)
            .limit(500),
          db
            .from("care_client_beverages")
            .select("amount_ml,consumed_at")
            .eq("patient_id", patientId)
            .gte("consumed_at", from)
            .lt("consumed_at", to)
            .limit(500),
          db
            .from("care_hydration_daily_goals")
            .select("target_ml")
            .eq("patient_id", patientId)
            .eq("goal_date", key)
            .maybeSingle(),
          db
            .from("care_hydration_profiles")
            .select("target_ml,fluid_restriction")
            .eq("patient_id", patientId)
            .maybeSingle(),
        ]);
        if (!live) return;
        const entries: Entry[] = [
          ...(w?.data ?? []).map(
            (r: { amount_ml: unknown; recorded_at?: string; consumed_at?: string }) => ({
              ml: Number(r.amount_ml) || 0,
              t: new Date(r.recorded_at as string).getTime(),
            }),
          ),
          ...(b?.data ?? []).map(
            (r: { amount_ml: unknown; recorded_at?: string; consumed_at?: string }) => ({
              ml: Number(r.amount_ml) || 0,
              t: new Date(r.consumed_at as string).getTime(),
            }),
          ),
        ];
        const goal =
          Number(g?.data?.target_ml) ||
          (p?.data && !p.data.fluid_restriction ? Number(p.data.target_ml) || 0 : 0);
        setDay({ entries, goal, loaded: true });
      } catch {
        if (live) setDay((d) => ({ ...d, loaded: true }));
      }
    })();
    return () => {
      live = false;
    };
  }, [patientId]);
  return day;
}

/** Copo animado: o nível acompanha o volume; dá para arrastar para cima e para baixo. */
function Glass({ ml, onChange }: { ml: number; onChange: (ml: number) => void }) {
  const ref = useRef<SVGSVGElement>(null);
  const drag = useRef(false);
  const f = Math.min(1, ml / GLASS_MAX);
  const level = 112 - f * 98; // y da superfície (112 = fundo, 14 = borda)
  const full = ml >= GLASS_MAX;
  const glass = "M18 8h64l-7 108a6 6 0 0 1-6 5.5H31a6 6 0 0 1-6-5.5z";
  const setFromPointer = (clientY: number) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const ratio = 1 - (clientY - r.top - r.height * 0.1) / (r.height * 0.8);
    const next = Math.round((Math.min(1, Math.max(0, ratio)) * GLASS_MAX) / 10) * 10;
    onChange(Math.min(MAX_ML, Math.max(MIN_ML, next)));
  };
  return (
    <svg
      ref={ref}
      viewBox="0 0 100 130"
      className="h-[132px] w-[102px] shrink-0 cursor-ns-resize touch-none select-none"
      role="img"
      aria-label={`Copo com ${ml} ml. Arraste para ajustar o volume.`}
      onPointerDown={(e) => {
        drag.current = true;
        (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
        setFromPointer(e.clientY);
      }}
      onPointerMove={(e) => drag.current && setFromPointer(e.clientY)}
      onPointerUp={() => (drag.current = false)}
      onPointerCancel={() => (drag.current = false)}
    >
      <defs>
        <clipPath id="nv-glass-clip">
          <path d={glass} />
        </clipPath>
        <linearGradient id="nv-water-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7dd3fc" />
          <stop offset="1" stopColor="#0284c7" />
        </linearGradient>
      </defs>
      <ellipse cx="50" cy="125" rx="30" ry="3.5" fill="#000" opacity=".25" />
      <g clipPath="url(#nv-glass-clip)">
        <rect x="0" y="0" width="100" height="130" fill="#0ea5e9" opacity=".08" />
        <g
          style={{
            transform: `translateY(${level}px)`,
            transition: "transform .55s cubic-bezier(.2,.8,.2,1)",
          }}
        >
          <g className="nv-wave">
            <path
              d="M-50 4q12.5-7 25 0t25 0t25 0t25 0t25 0t25 0t25 0V140H-50z"
              fill="url(#nv-water-fill)"
              opacity=".55"
            />
          </g>
          <g className="nv-wave nv-wave-slow">
            <path
              d="M-50 5q12.5 6 25 0t25 0t25 0t25 0t25 0t25 0t25 0V140H-50z"
              fill="url(#nv-water-fill)"
            />
          </g>
          <circle className="nv-bubble" cx="40" cy="70" r="2" fill="#fff" opacity=".55" />
          <circle
            className="nv-bubble nv-bubble-b"
            cx="58"
            cy="80"
            r="1.5"
            fill="#fff"
            opacity=".5"
          />
          <circle
            className="nv-bubble nv-bubble-c"
            cx="49"
            cy="90"
            r="2.4"
            fill="#fff"
            opacity=".4"
          />
        </g>
      </g>
      {/* marcas de 200 / 400 ml */}
      {[200, 400].map((m) => (
        <g key={m} opacity=".55">
          <line
            x1="76"
            x2="84"
            y1={112 - (m / GLASS_MAX) * 98}
            y2={112 - (m / GLASS_MAX) * 98}
            stroke="currentColor"
            strokeWidth="1.2"
            className="text-sky-200"
          />
        </g>
      ))}
      <path
        d={glass}
        fill="none"
        stroke={full ? "#38bdf8" : "#bae6fd"}
        strokeOpacity={full ? 1 : 0.8}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M26 16l4 90"
        stroke="#fff"
        strokeOpacity=".28"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function WaterBoard({
  patientId,
  amount,
  onAmount,
  consumedAt,
  onConsumedAt,
  error,
  saving,
  onCancel,
}: {
  patientId: string;
  amount: string;
  onAmount: (value: string) => void;
  consumedAt: string;
  onConsumedAt: (value: string) => void;
  error: string;
  saving: boolean;
  onCancel: () => void;
}) {
  const ml = Math.max(0, Number(amount) || 0);
  const day = useToday(patientId);
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const when = consumedAt ? asMs(consumedAt) : tick;
  const minutesAgo = (tick - when) / 60_000;
  const todayMl = day.entries.reduce((a, e) => a + e.ml, 0);
  const lastHourMl = useMemo(
    () =>
      day.entries
        .filter((e) => e.t <= when && e.t > when - 3_600_000)
        .reduce((a, e) => a + e.ml, 0),
    [day.entries, when],
  );
  const after = todayMl + ml;
  const goal = day.goal;
  const pctNow = goal ? Math.min(100, (todayMl / goal) * 100) : 0;
  const pctAfter = goal ? Math.min(100, (after / goal) * 100) : 0;
  const reached = goal > 0 && after >= goal;
  const check = checkIntake(ml, lastHourMl);
  const setMl = (v: number) => onAmount(String(Math.min(MAX_ML, Math.max(MIN_ML, Math.round(v)))));
  const future = minutesAgo < -1.5;
  const activeBack = BACK.find((b) =>
    b.min === 0 ? Math.abs(minutesAgo) <= 1.5 : Math.abs(minutesAgo - b.min) <= 1.5,
  );

  return (
    <div className="grid min-w-0 gap-2.5">
      {/* Volume: copo + número + ajuste */}
      <section
        aria-label="Volume"
        className="relative overflow-hidden border border-sky-500/30 bg-gradient-to-br from-sky-500/15 via-card to-card p-3"
      >
        <div className="flex items-center gap-3">
          <Glass ml={ml} onChange={setMl} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold uppercase tracking-wide text-sky-500">
                Quanto você bebeu
              </span>
              <span className="min-w-0 shrink truncate text-[11px] text-muted-foreground">
                {describeAmount(ml)}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Menos 50 ml"
                onClick={() => setMl(ml - 50)}
                className="grid size-9 shrink-0 place-items-center border border-border bg-card/80 transition hover:bg-muted active:scale-90"
              >
                <Minus size={16} />
              </button>
              <label className="flex min-w-0 flex-1 items-baseline justify-center gap-1">
                <span className="sr-only">Quantidade consumida em ml</span>
                <input
                  autoComplete="off"
                  type="number"
                  inputMode="numeric"
                  min={MIN_ML}
                  max={MAX_ML}
                  step={1}
                  required
                  value={amount}
                  onChange={(event) => onAmount(event.target.value)}
                  className="w-full min-w-0 bg-transparent text-center text-[34px] font-black leading-none tabular-nums outline-none"
                />
                <span className="text-sm font-bold text-muted-foreground">ml</span>
              </label>
              <button
                type="button"
                aria-label="Mais 50 ml"
                onClick={() => setMl(ml + 50)}
                className="grid size-9 shrink-0 place-items-center border border-border bg-card/80 transition hover:bg-muted active:scale-90"
              >
                <Plus size={16} />
              </button>
            </div>
            <input
              type="range"
              aria-label="Ajustar volume"
              min={50}
              max={1000}
              step={50}
              value={Math.min(1000, Math.max(50, ml))}
              onChange={(event) => setMl(Number(event.target.value))}
              className="nv-water-range mt-2.5 w-full"
            />
            <div className="mt-0.5 flex justify-between text-[9.5px] text-muted-foreground tabular-nums">
              <span>50</span>
              <span>250</span>
              <span>500</span>
              <span>750</span>
              <span>1000</span>
            </div>
          </div>
        </div>
        <div
          className="mt-2.5 grid grid-cols-5 gap-1"
          role="radiogroup"
          aria-label="Volumes comuns"
        >
          {CUPS.map((c) => {
            const on = ml === c.ml;
            return (
              <button
                key={c.ml}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setMl(c.ml)}
                className={
                  "flex flex-col items-center border px-0.5 py-1 leading-tight transition active:scale-95 " +
                  (on
                    ? "border-sky-400 bg-sky-500 text-white shadow-sm"
                    : "border-border/70 bg-card/70 hover:border-sky-400/60 hover:bg-sky-500/10")
                }
              >
                <strong className="text-[12px] tabular-nums">{c.ml}</strong>
                <span
                  className={
                    "w-full whitespace-normal break-words text-center text-[9px] leading-[1.1] " +
                    (on ? "text-white/85" : "text-muted-foreground")
                  }
                >
                  {c.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Meta do dia: já bebido + este registro */}
      <section aria-label="Meta do dia" className="border border-border bg-muted/20 px-3 py-2">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 font-bold">
            <Target size={13} className="text-sky-500" /> Hoje
          </span>
          {goal > 0 ? (
            <span className="tabular-nums text-muted-foreground">
              {nf(todayMl)} <strong className="text-sky-500">+ {nf(ml)}</strong> = {nf(after)} de{" "}
              {nf(goal)} ml
            </span>
          ) : (
            <span className="tabular-nums text-muted-foreground">
              {day.loaded ? `${nf(todayMl)} ml já registrados` : "carregando…"}
              {ml ? <strong className="text-sky-500"> + {nf(ml)}</strong> : null}
            </span>
          )}
        </div>
        {goal > 0 && (
          <>
            <div
              role="progressbar"
              aria-label="Progresso da meta de líquidos"
              aria-valuemin={0}
              aria-valuemax={goal}
              aria-valuenow={Math.min(after, goal)}
              className="relative mt-1.5 h-2.5 overflow-hidden bg-border/70"
            >
              <div
                className="absolute inset-y-0 left-0 bg-sky-500/45 transition-[width] duration-500"
                style={{ width: `${pctAfter}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-sky-500 to-cyan-400 transition-[width] duration-500"
                style={{ width: `${pctNow}%` }}
              />
            </div>
            <p className="mt-1 text-[10.5px] text-muted-foreground">
              {reached
                ? "Com este registro você completa a meta de líquidos de hoje."
                : `Faltam ${nf(goal - after)} ml depois deste registro (${Math.round(pctAfter)}% da meta).`}
            </p>
          </>
        )}
      </section>

      {/* Horário */}
      <section
        aria-label="Horário do consumo"
        className="border border-border/70 bg-card/80 px-3 py-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold">
            <Clock size={13} className="text-sky-500" /> Quando
            <span className="font-normal text-muted-foreground">· Acre (UTC−5)</span>
          </span>
          <span
            className={
              "text-[11px] font-semibold " + (future ? "text-amber-500" : "text-muted-foreground")
            }
          >
            {relative(minutesAgo)}
          </span>
        </div>
        <div className="mt-1.5 grid gap-1.5">
          <div className="grid grid-cols-5 gap-1" role="group" aria-label="Atalhos de horário">
            {BACK.map((b) => (
              <button
                key={b.min}
                type="button"
                aria-pressed={activeBack?.min === b.min}
                onClick={() => onConsumedAt(acreDateTimeInput(Date.now() - b.min * 60_000))}
                className={
                  "h-8 whitespace-nowrap border px-0 text-[11px] font-bold tracking-tight transition active:scale-95 " +
                  (activeBack?.min === b.min
                    ? "border-sky-400 bg-sky-500 text-white"
                    : "border-border/70 bg-card hover:bg-sky-500/10")
                }
              >
                {b.min === 0 ? "Agora" : `−${b.label}`}
              </button>
            ))}
          </div>
          <input
            autoComplete="off"
            type="datetime-local"
            required
            aria-label="Data e hora do consumo"
            title="Já vem com o horário atual. Altere só se o consumo foi em outro momento."
            value={consumedAt}
            onChange={(event) => onConsumedAt(event.target.value)}
            className="field care-intake-datetime block w-full min-w-0 max-w-full !min-h-8 !py-0 text-xs"
            style={{
              boxSizing: "border-box",
              minWidth: 0,
              maxWidth: "100%",
              width: "100%",
              WebkitAppearance: "none",
              appearance: "none",
            }}
          />
        </div>
        {lastHourMl > 0 && (
          <p className="mt-1.5 text-[10.5px] text-muted-foreground">
            Na hora anterior a este horário:{" "}
            <strong className="tabular-nums">{nf(lastHourMl)} ml</strong> (os rins eliminam cerca de
            0,8 a 1 L por hora).
          </p>
        )}
      </section>

      {check.message && (
        <p
          role="status"
          className={
            "flex gap-1.5 border p-2 text-[11px] leading-snug " +
            (check.level === "excess"
              ? "border-destructive/40 bg-destructive/5 text-destructive"
              : "border-amber-500/30 bg-amber-500/[.07]")
          }
        >
          <TriangleAlert size={14} className="mt-px shrink-0" />
          {check.message}
        </p>
      )}
      <HowItWorks>{drinkHowTo}</HowItWorks>
      {error && (
        <p
          role="alert"
          className="border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive"
        >
          {error}
        </p>
      )}
      <div
        data-intake-actions
        className="sticky bottom-0 z-10 -mx-1 grid grid-cols-[1fr_2fr] gap-2 border-t border-border bg-card px-1 pb-1 pt-2.5"
      >
        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className="border border-border bg-muted/40 px-3 py-2.5 text-xs font-semibold text-foreground transition hover:bg-muted disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving || ml < MIN_ML}
          className="inline-flex items-center justify-center gap-1.5 bg-sky-500 px-3 py-2.5 text-xs font-bold text-white shadow-md shadow-sky-900/30 transition hover:bg-sky-400 active:scale-[.98] disabled:opacity-50"
        >
          <Save size={15} />
          {saving
            ? "Salvando..."
            : activeBack?.min === 0
              ? `Registrar agora · ${nf(ml)} ml`
              : `Registrar ${nf(ml)} ml`}
        </button>
      </div>
    </div>
  );
}
