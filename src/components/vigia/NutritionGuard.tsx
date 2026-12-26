import { ink } from "@/lib/ink";
import { PillTabs } from "./PillTabs";
import { useEffect, useMemo, useRef, useState } from "react";
import { useKept } from "@/lib/use-kept";
import { AlertTriangle, ShieldCheck, TrendingDown, TrendingUp, X } from "lucide-react";
import {
  evaluateRisks,
  hazardsFor,
  levelColor,
  levelText,
  riskDanger,
  type RiskInfo,
  type RiskLevel,
} from "@/lib/nutrition-risk";
import { shortFood } from "@/lib/day-plate";
import { FoodPhoto } from "./FoodPhoto";
import { useDailyNutrition, type DailyNutrition } from "./DailyNutritionPanel";
import { alertSoundOn, playWarning } from "./NextUpClock";
import { acreDateKey } from "@/lib/acre-time";
import { habitAdvice, summarizeHabits, type DayRisk, type HabitRow } from "@/lib/nutrition-habits";
import { emptyAlertState, pendingAlerts, type AlertState } from "@/lib/nutrition-alert-policy";

const fmt = (v: number, unit: string) => `${Math.round(v).toLocaleString("pt-BR")} ${unit}`;

export function useNutritionRisks(data: DailyNutrition): RiskInfo[] {
  return useMemo(
    () => evaluateRisks(data.entries, { kcal: data.target.kcal, fat: data.target.fat }),
    [data.entries, data.target.kcal, data.target.fat],
  );
}

const advice = (r: RiskInfo): string => {
  const top = r.culprits[0]?.name;
  if (r.level === "ok")
    return r.left > 0 ? `Ainda cabem ${fmt(r.left, r.unit)} hoje.` : "Dentro do limite.";
  const over = r.value - r.limit;
  const base =
    r.level === "near"
      ? `Faltam só ${fmt(r.left, r.unit)} para o limite.`
      : `Passou ${fmt(over, r.unit)} do limite.`;
  const tip =
    r.key === "sodium"
      ? "Evite embutidos, caldos prontos e sal extra no resto do dia; beba água."
      : r.key === "sugar"
        ? "Evite bebidas e doces até o fim do dia; prefira fruta."
        : "Prefira grelhados e cozidos nas próximas refeições.";
  return `${base}${top ? ` Maior fonte: ${top}.` : ""} ${tip}`;
};

/** Leitura profissional de cada indicador (equivalência em sal; participação nas calorias do dia). */
const reading = (r: RiskInfo, kcal: number): string | null => {
  if (r.key === "sodium")
    return `≈ ${((r.value / 1000) * 2.5).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} g de sal · OMS: até 5 g/dia`;
  if (kcal <= 0) return null;
  const share = (r.value * (r.key === "sugar" ? 4 : 9) * 100) / kcal;
  const txt = share.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  const ref =
    r.key === "sugar"
      ? "OMS: < 10%"
      : r.key === "satfat"
        ? "OMS: < 10%"
        : r.key === "transfat"
          ? "OMS: < 1%"
          : "meta do perfil";
  return `${txt}% das calorias · ${ref}`;
};

/** Escala do medidor: vai até 150% da referência, para o excesso caber no desenho. */
const GAUGE_MAX = 1.5;
const arc = (from: number, to: number, r: number) => {
  const at = (p: number) => {
    const a = Math.PI * (1 + p);
    return `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
  };
  return `M${at(from)}A${r} ${r} 0 0 1 ${at(to)}`;
};

function Gauge({ r }: { r: RiskInfo }) {
  const p = Math.min(r.pct, GAUGE_MAX) / GAUGE_MAX;
  return (
    <svg viewBox="0 0 100 56" className="mx-auto w-full max-w-[9rem]" aria-hidden="true">
      <path
        d={arc(0, 1, 42)}
        fill="none"
        stroke="currentColor"
        strokeOpacity=".12"
        strokeWidth="9"
      />
      <path
        d={arc(0, 1, 42)}
        fill="none"
        stroke={levelColor[r.level]}
        strokeWidth="9"
        pathLength={100}
        strokeDasharray={`${p * 100} 200`}
        className="nv-gauge-fill"
      />
      <path
        d={arc(1 / GAUGE_MAX - 0.006, 1 / GAUGE_MAX + 0.006, 42)}
        stroke="currentColor"
        strokeWidth="15"
        fill="none"
      />
      <text
        x="50"
        y="50"
        textAnchor="middle"
        fontSize="19"
        fontWeight="800"
        fill="currentColor"
        className="tabular-nums"
      >
        {Math.round(r.pct * 100)}%
      </text>
    </svg>
  );
}

const LevelMark = ({ level }: { level: RiskLevel }) =>
  level === "ok" ? (
    <ShieldCheck size={15} className="shrink-0" style={{ color: ink(levelColor.ok) }} />
  ) : (
    <AlertTriangle size={15} className="shrink-0" style={{ color: ink(levelColor[level]) }} />
  );

/** Limites do dia: um medidor por nutriente; o escolhido mostra os alimentos que mais pesaram. */
export function NutritionGuardPanel({ data }: { data: DailyNutrition }) {
  const risks = useNutritionRisks(data);
  const hazards = useMemo(() => hazardsFor(data.entries), [data.entries]);
  const [sel, setSel] = useState<string | null>(null);
  // Sem escolha, abre no que está mais perto (ou mais acima) do limite.
  const cur = risks.find((r) => r.key === sel) ?? risks.reduce((a, r) => (r.pct > a.pct ? r : a));
  const read = reading(cur, data.total.kcal);
  const amount = (v: number) =>
    `${v.toLocaleString("pt-BR", { maximumFractionDigits: v < 10 ? 1 : 0 })} ${cur.unit}`;
  return (
    <section aria-label="Limites de saúde do dia" className="grid min-w-0 gap-3">
      <div
        role="group"
        aria-label="Escolher nutriente"
        className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5"
      >
        {risks.map((r) => {
          const on = r.key === cur.key;
          return (
            <button
              key={r.key}
              type="button"
              aria-pressed={on}
              onClick={() => setSel(r.key)}
              className={`grid content-between gap-1 !rounded-2xl border bg-card p-3 text-center transition-colors ${on ? "border-foreground/50" : "border-border hover:border-foreground/25"}`}
            >
              <span className="text-[13px] font-bold leading-tight">{r.label}</span>
              <Gauge r={r} />
              <span className="flex items-center justify-center gap-1 text-[13px] tabular-nums text-muted-foreground">
                <LevelMark level={r.level} />
                {Math.round(r.value).toLocaleString("pt-BR")} de{" "}
                {Math.round(r.limit).toLocaleString("pt-BR")} {r.unit}
              </span>
            </button>
          );
        })}
      </div>
      <div
        key={cur.key}
        className="nv-fade-in grid min-w-0 gap-x-8 gap-y-4 rounded-2xl border border-border bg-card p-4 md:grid-cols-2"
      >
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold">
            <LevelMark level={cur.level} /> {cur.label}: {levelText[cur.level].toLowerCase()}
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed">{advice(cur)}</p>
          {read && <p className="mt-1.5 text-[13px] tabular-nums text-muted-foreground">{read}</p>}
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
            {riskDanger[cur.key]}
          </p>
        </div>
        <div>
          <h4 className="text-sm font-bold">O que mais pesou hoje</h4>
          {cur.culprits.length ? (
            <ul className="mt-1.5 grid gap-1">
              {cur.culprits.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-1">
                  <FoodPhoto name={c.name} className="size-10" />
                  <span className="min-w-0 flex-1">
                    <span className="flex justify-between gap-2 text-[13px]">
                      <span className="truncate font-semibold">{shortFood(c.name)}</span>
                      <b className="shrink-0 tabular-nums">{amount(c.amount)}</b>
                    </span>
                    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-foreground/10">
                      <i
                        className="block h-full rounded-full"
                        style={{
                          width: `${Math.min(100, (c.amount / (cur.limit || 1)) * 100)}%`,
                          background: levelColor[cur.level],
                        }}
                      />
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5 text-[13px] text-muted-foreground">
              Nada do que você registrou hoje pesa aqui.
            </p>
          )}
          {cur.culprits.length > 0 && (
            <p className="mt-1 text-xs text-muted-foreground">
              Cada barra cheia seria o limite do dia inteiro.
            </p>
          )}
        </div>
      </div>
      {hazards.length > 0 && (
        <div className="rounded-2xl border border-border bg-card p-4">
          <h4 className="text-sm font-bold">Alimentos de atenção hoje</h4>
          <ul className="mt-2 grid gap-x-8 gap-y-2.5 md:grid-cols-2">
            {hazards.map((h) => (
              <li key={h.id} className="flex gap-3 text-[13px] leading-snug">
                <FoodPhoto name={h.name} className="size-10" />
                <span>
                  <b className="block">{h.name}</b>
                  <span className="text-muted-foreground">{h.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <details className="px-1 text-xs text-muted-foreground">
        <summary style={{ cursor: "pointer" }} className="font-semibold">
          Como os limites são calculados
        </summary>
        <p className="mt-1 max-w-[80ch] leading-relaxed">
          Limites da OMS: sódio abaixo de 2.000 mg/dia, açúcar livre abaixo de 10% das calorias,
          gordura saturada abaixo de 10% e gordura trans abaixo de 1% das calorias; gordura total
          pela sua meta. Saturada e trans são estimadas pelo tipo de alimento. Açúcar livre inclui o
          açúcar adicionado, o mel, os xaropes e os sucos. Valores estimados (TACO/TBCA e rótulos) a
          partir do que você registrou; sal de mesa, açúcar de colher e molhos só entram se forem
          registrados. Limonada sem a indicação "sem açúcar" é contada como adoçada (estimativa de
          10 g a cada 200 ml). Não substitui orientação de médico ou nutricionista.
        </p>
      </details>
    </section>
  );
}

const dayKey = () => acreDateKey();

/** Aviso automático: uma vez por dia e por nutriente, quando o limite é ultrapassado, com o risco e o que fazer. */
export function NutritionGuardWatcher({
  patientId,
  ownerId,
  revision = 0,
  onOpen,
}: {
  patientId: string;
  ownerId: string;
  revision?: number;
  onOpen?: () => void;
}) {
  const data = useDailyNutrition(patientId, ownerId, revision);
  const risks = useNutritionRisks(data);
  const [shown, setShown] = useState<RiskInfo[]>([]);
  const armed = useRef(false);
  const stateKey = `nv-risk-state-${patientId}-${dayKey()}`;

  const read = (): AlertState => {
    try {
      const raw = localStorage.getItem(stateKey);
      return raw ? { ...emptyAlertState(), ...JSON.parse(raw) } : emptyAlertState();
    } catch {
      return emptyAlertState();
    }
  };
  const write = (st: AlertState) => {
    try {
      localStorage.setItem(stateKey, JSON.stringify(st));
    } catch {
      /* ok */
    }
  };

  // Atualiza ao voltar para a aba e a cada 30 s (o hook escuta "nv-intake-changed").
  useEffect(() => {
    const bump = () => window.dispatchEvent(new Event("nv-intake-changed"));
    const t = window.setInterval(() => document.visibilityState === "visible" && bump(), 30_000);
    const onVis = () => document.visibilityState === "visible" && bump();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  useEffect(() => {
    if (!data.loaded) return;
    const { fire, next } = pendingAlerts(risks, read());
    if (fire.length) {
      write(next);
      // Na primeira leitura da sessão só marca como visto: não avisa de excessos antigos.
      if (armed.current) {
        setShown((cur) => [...fire, ...cur.filter((c) => !fire.some((f) => f.key === c.key))]);
        if (alertSoundOn()) playWarning("over");
      }
    }
    armed.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [risks, data.loaded]);

  if (!shown.length) return null;
  const col = levelColor.over;
  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-[10001] w-[min(23rem,calc(100vw-2rem))]"
      role="region"
      aria-label="Aviso de limite nutricional"
    >
      <div
        role="status"
        className="nv-fade-in pointer-events-auto relative border border-white/15 bg-[#16202a] p-3 text-white shadow-2xl"
        style={{ borderLeft: `4px solid ${col}` }}
      >
        <button
          type="button"
          aria-label="Fechar aviso"
          onClick={() => setShown([])}
          className="absolute right-1.5 top-1.5 grid size-6 place-items-center text-white/60 hover:bg-white/10 hover:text-white"
        >
          <X size={14} />
        </button>
        <p
          className="flex items-center gap-2 pr-6 text-sm font-extrabold"
          style={{ color: ink(col) }}
        >
          <AlertTriangle size={16} /> Acima do limite hoje
        </p>
        <ul className="mt-1.5 grid gap-1.5 text-xs text-white/85">
          {shown.map((r) => (
            <li key={r.key}>
              <b className="tabular-nums">
                {r.label}: {fmt(r.value, r.unit)} de {fmt(r.limit, r.unit)} (
                {Math.round(r.pct * 100)}
                %)
              </b>
              <span className="block text-[11.5px] leading-snug text-white/70">
                {riskDanger[r.key]}
              </span>
              <span className="block text-[11.5px] leading-snug text-white/90">{advice(r)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-1.5 text-[11px] text-white/55">Este aviso não se repete hoje.</p>
        <div className="mt-2 flex gap-2">
          {onOpen && (
            <button
              type="button"
              onClick={() => {
                onOpen();
                setShown([]);
              }}
              className="h-7 border border-white/25 px-2.5 text-[11px] font-bold hover:bg-white/10"
            >
              Ver hábitos
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              write({ ...read(), muted: true });
              setShown([]);
            }}
            className="h-7 px-2.5 text-[11px] font-semibold text-white/70 hover:bg-white/10"
          >
            Silenciar hoje
          </button>
        </div>
      </div>
    </div>
  );
}

/** Acompanhamento ao longo dos dias: quantos dias passou do limite, média, tendência e maior fonte. */
export function NutritionHabitsCard({
  patientId,
  ownerId,
  revision = 0,
}: {
  patientId: string;
  ownerId: string;
  revision?: number;
}) {
  const [range, setRange] = useState<7 | 14 | 30>(14);
  const data = useDailyNutrition(patientId, ownerId, revision, 30);
  const today = acreDateKey();
  const rows = useMemo(() => {
    const first = acreDateKey(
      new Date(Date.parse(today + "T12:00:00-05:00") - (range - 1) * 864e5),
    );
    const groups = new Map<string, typeof data.entries>();
    for (const e of data.entries) {
      const k = acreDateKey(new Date(e.at));
      if (k < first) continue;
      groups.set(k, [...(groups.get(k) ?? []), e]);
    }
    const days: DayRisk[] = [...groups].map(([day, list]) => ({
      day,
      risks: evaluateRisks(list, { kcal: data.target.kcal, fat: data.target.fat }),
    }));
    return { days: days.length, byDay: days, first, list: summarizeHabits(days, today) };
  }, [data.entries, data.target.kcal, data.target.fat, range, today]);
  const tip = habitAdvice(rows.list);
  const slots = Array.from({ length: range }, (_, i) =>
    acreDateKey(new Date(Date.parse(rows.first + "T12:00:00-05:00") + i * 864e5)),
  );
  return (
    <section
      aria-label="Hábitos de sódio, açúcar e gordura ao longo dos dias"
      className="min-w-0 rounded-2xl border border-border bg-card p-4"
    >
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold">Hábitos ao longo dos dias</h3>
        <PillTabs
          value={range}
          onChange={setRange}
          options={[7, 14, 30].map((n) => ({ value: n as 7 | 14 | 30, label: `${n} dias` }))}
        />
      </header>
      {!data.loaded ? (
        <div className="h-48 animate-pulse rounded-xl bg-muted/50" />
      ) : rows.days < 3 ? (
        <p className="text-sm leading-relaxed text-muted-foreground">
          Registre as refeições por pelo menos 3 dias para ver a evolução de sódio, açúcar e
          gordura. Até agora: {rows.days} {rows.days === 1 ? "dia" : "dias"} com registro.
        </p>
      ) : (
        <>
          {tip && (
            <p className="mb-4 flex items-start gap-2 text-sm leading-relaxed">
              <AlertTriangle size={17} className="mt-0.5 shrink-0 text-amber-500" /> {tip}
            </p>
          )}
          <ul className="grid gap-x-8 gap-y-6 md:grid-cols-2">
            {rows.list.map((r) => (
              <HabitChart key={r.key} row={r} slots={slots} days={rows.byDay} />
            ))}
          </ul>
          <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {(["ok", "near", "over"] as const).map((l) => (
              <span key={l} className="flex items-center gap-1.5">
                <i className="size-2.5 rounded-sm" style={{ background: levelColor[l] }} />
                {l === "ok" ? "Dentro" : l === "near" ? "Perto do limite" : "Acima"}
              </span>
            ))}
            <span>A linha é o limite de cada dia.</span>
          </p>
        </>
      )}
    </section>
  );
}

/** Uma coluna por dia, na escala do limite daquele nutriente. */
function HabitChart({ row, slots, days }: { row: HabitRow; slots: string[]; days: DayRisk[] }) {
  const { value: at, peek: setAt, toggle } = useKept<number>();
  const vals = slots.map(
    (day) => days.find((d) => d.day === day)?.risks.find((r) => r.key === row.key) ?? null,
  );
  const top = Math.max(1.25, Math.min(2.5, Math.max(...vals.map((v) => v?.pct ?? 0))));
  const cur = at === null ? null : vals[at];
  const dm = (k: string) => `${k.slice(8)}/${k.slice(5, 7)}`;
  return (
    <li className="min-w-0">
      <p className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-bold">{row.label}</span>
        {row.trend && row.trend !== "estavel" && (
          <span className="flex items-center gap-1 text-[13px] text-muted-foreground">
            {row.trend === "piorando" ? (
              <TrendingUp size={15} className="text-rose-500" />
            ) : (
              <TrendingDown size={15} className="text-emerald-500" />
            )}
            {row.trend === "piorando" ? "subindo" : "caindo"}
          </span>
        )}
      </p>
      <p className="min-h-5 text-[13px] tabular-nums text-muted-foreground" aria-live="polite">
        {at === null
          ? `Média de ${Math.round(row.avgPct * 100)}% do limite, acima em ${row.daysOver} de ${row.days} dias`
          : cur
            ? `${dm(slots[at])}: ${fmt(cur.value, cur.unit)} (${Math.round(cur.pct * 100)}%)${cur.culprits[0] ? `, mais por ${shortFood(cur.culprits[0].name)}` : ""}`
            : `${dm(slots[at])}: sem registro`}
      </p>
      <div className="relative mt-2 flex h-24 items-end gap-0.5" onPointerLeave={() => setAt(null)}>
        {vals.map((v, i) => (
          <button
            key={slots[i]}
            type="button"
            aria-label={`${dm(slots[i])}: ${v ? `${Math.round(v.pct * 100)}% do limite` : "sem registro"}`}
            onPointerEnter={() => setAt(i)}
            onFocus={() => setAt(i)}
            onBlur={() => setAt(null)}
            onClick={() => toggle(i)}
            className={`flex h-full min-w-0 flex-1 items-end justify-center !rounded-md ${at === i ? "bg-foreground/10" : ""}`}
          >
            <i
              className={`w-full max-w-5 ${v ? "nv-habit-bar rounded-t" : "rounded-full bg-foreground/20"}`}
              style={
                v
                  ? {
                      height: `${Math.max(3, (Math.min(v.pct, top) / top) * 100)}%`,
                      background: levelColor[v.level === "severe" ? "over" : v.level],
                      animationDelay: `${i * 12}ms`,
                    }
                  : { height: 2, maxWidth: 6 }
              }
            />
          </button>
        ))}
        <i
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 border-t border-dashed border-foreground/60"
          style={{ bottom: `${100 / top}%` }}
        />
      </div>
      <p className="mt-1 flex justify-between text-xs tabular-nums text-muted-foreground">
        <span>{dm(slots[0])}</span>
        <span>{dm(slots[slots.length - 1])}</span>
      </p>
      {row.topSource && row.daysOver > 0 && (
        <p className="mt-1.5 flex items-center gap-2 text-[13px] text-muted-foreground">
          <FoodPhoto name={row.topSource} className="size-7 !rounded-lg" />
          Maior fonte: {shortFood(row.topSource)}
        </p>
      )}
    </li>
  );
}
