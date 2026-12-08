import { PillTabs } from "./PillTabs";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  Candy,
  Droplet,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Waves,
  X,
} from "lucide-react";
import {
  evaluateRisks,
  hazardsFor,
  levelColor,
  levelInk,
  levelRank,
  levelText,
  riskDanger,
  type RiskInfo,
  type RiskLevel,
} from "@/lib/nutrition-risk";
import { NutrientArt, NUTRIENT_COLOR, NUTRIENT_INK } from "./NutrientArt";
import { useDailyNutrition, type DailyNutrition } from "./DailyNutritionPanel";
import { alertSoundOn, playWarning } from "./NextUpClock";
import { acreDateKey } from "@/lib/acre-time";
import { habitAdvice, summarizeHabits, type DayRisk } from "@/lib/nutrition-habits";
import { emptyAlertState, pendingAlerts, type AlertState } from "@/lib/nutrition-alert-policy";

const ICONS = {
  sodium: Waves,
  sugar: Candy,
  fat: Droplet,
  satfat: Droplet,
  transfat: Droplet,
} as const;
const ART = {
  sodium: "sodium",
  sugar: "sugar",
  fat: "fat",
  satfat: "fat",
  transfat: "fat",
} as const;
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

/** Painel de limites: sódio, açúcar livre e gordura, com faixa de alerta, culpados e perigos do dia. */
export function NutritionGuardPanel({ data }: { data: DailyNutrition }) {
  const risks = useNutritionRisks(data);
  const hazards = useMemo(() => hazardsFor(data.entries), [data.entries]);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const worst = risks.reduce<RiskLevel>(
    (a, r) => (levelRank[r.level] > levelRank[a] ? r.level : a),
    "ok",
  );
  return (
    <section
      aria-label="Ingestão e limites de saúde do dia"
      className="min-w-0 border border-border bg-card p-2.5"
      style={{ ["--ca" as string]: levelColor[worst] }}
    >
      <header className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          {worst === "ok" ? (
            <ShieldCheck size={16} className="text-emerald-500" />
          ) : (
            <AlertTriangle size={16} style={{ color: levelInk[worst] }} />
          )}
          <strong className="text-sm font-bold max-sm:sr-only">Ingestão e limites de hoje</strong>
        </span>
        <span
          className={`px-2 py-0.5 text-[11px] font-bold ${worst === "near" || worst === "ok" ? "text-slate-950" : "text-white"}`}
          style={{ background: levelColor[worst] }}
        >
          {levelText[worst]}
        </span>
      </header>
      <ul className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border">
        {risks.map((r) => {
          const Icon = ICONS[r.key];
          const col = levelColor[r.level];
          const fill = Math.min(1.3, r.pct) / 1.3;
          const isOpen = openKey === r.key;
          const read = reading(r, data.total.kcal);
          return (
            <li
              key={r.key}
              className={r.level === "severe" ? "nv-due" : ""}
              style={{ ["--due" as string]: col }}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenKey(isOpen ? null : r.key)}
                className="grid w-full grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-2.5 px-3 py-2.5 text-left transition hover:bg-muted/50"
              >
                <span
                  className="grid size-7 place-items-center rounded-lg"
                  style={{
                    background: `color-mix(in srgb, ${NUTRIENT_INK[ART[r.key]]} 16%, transparent)`,
                  }}
                >
                  <Icon size={15} style={{ color: NUTRIENT_INK[ART[r.key]] }} />
                </span>
                <span className="min-w-0">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[13px] font-semibold">{r.label}</span>
                    <span className="shrink-0 text-[12.5px] tabular-nums">
                      <b>{Math.round(r.value).toLocaleString("pt-BR")}</b>
                      <span className="text-muted-foreground">
                        /{Math.round(r.limit).toLocaleString("pt-BR")} {r.unit}
                      </span>
                    </span>
                  </span>
                  <span
                    className="relative mt-1.5 block h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10"
                    role="meter"
                    aria-label={`${r.label}: ${Math.round(r.pct * 100)}% do limite`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(r.pct * 100)}
                  >
                    <i
                      className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-700"
                      style={{ width: `${fill * 100}%`, background: col }}
                    />
                  </span>
                </span>
                <span className="grid justify-items-end">
                  <b className="text-[13px] tabular-nums" style={{ color: levelInk[r.level] }}>
                    {Math.round(r.pct * 100)}%
                  </b>
                  <ChevronDown
                    size={14}
                    className={`text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`}
                  />
                </span>
              </button>
              <div
                className={`grid transition-[grid-template-rows] duration-300 ease-out ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
              >
                <div className="overflow-hidden">
                  <div className="grid gap-1 px-3 pb-3 pl-[3.25rem] text-[12px] text-muted-foreground">
                    <b style={{ color: levelInk[r.level] }}>{levelText[r.level]}</b>
                    {read && <span className="tabular-nums">{read}</span>}
                    <span>{advice(r)}</span>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {hazards.length > 0 && (
        <details className="mt-1.5 text-xs">
          <summary style={{ cursor: "pointer" }} className="font-semibold text-muted-foreground">
            Alimentos de atenção hoje ({hazards.length})
          </summary>
          <ul className="mt-1 grid gap-1">
            {hazards.map((h) => (
              <li
                key={h.id}
                className="flex gap-2 border-l-2 border-amber-500 bg-amber-500/10 px-2.5 py-1.5"
              >
                <AlertTriangle size={14} className="mt-px shrink-0 text-amber-500" />
                <span>
                  <b>{h.name}:</b> {h.text}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <details className="mt-1.5 text-[10.5px] text-muted-foreground">
        <summary style={{ cursor: "pointer" }} className="font-semibold">
          Como os limites são calculados
        </summary>
        <p className="mt-1 leading-snug">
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
        className="nv-fade-in pointer-events-auto relative border border-white/15 bg-[#12151c] p-3 text-white shadow-2xl"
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
        <p className="flex items-center gap-2 pr-6 text-sm font-extrabold" style={{ color: col }}>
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
    return { days: days.length, list: summarizeHabits(days, today) };
  }, [data.entries, data.target.kcal, data.target.fat, range, today]);
  const tip = habitAdvice(rows.list);
  return (
    <section
      aria-label="Hábitos de sódio, açúcar e gordura ao longo dos dias"
      className="min-w-0 border border-border bg-card p-2.5"
    >
      <header className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <strong className="text-sm font-bold max-sm:sr-only">Hábitos ao longo dos dias</strong>
        <PillTabs
          value={range}
          onChange={setRange}
          options={[7, 14, 30].map((n) => ({ value: n as 7 | 14 | 30, label: `${n} dias` }))}
        />
      </header>
      {!data.loaded ? (
        <p className="text-xs text-muted-foreground">Carregando…</p>
      ) : rows.days < 3 ? (
        <p className="text-xs text-muted-foreground">
          Registre as refeições por pelo menos 3 dias para ver a evolução de sódio, açúcar e
          gordura. Hoje: {rows.days} {rows.days === 1 ? "dia" : "dias"} com registro.
        </p>
      ) : (
        <>
          <ul className="grid gap-2 sm:grid-cols-2">
            {rows.list.map((r) => {
              const pct = Math.round(r.avgPct * 100);
              const bad = r.daysOver / r.days >= 0.4;
              return (
                <li key={r.key} className="border border-border p-2">
                  <p className="flex items-center justify-between text-xs font-bold">
                    {r.label}
                    {r.trend && r.trend !== "estavel" && (
                      <span
                        className={`flex items-center gap-1 text-[10.5px] ${r.trend === "piorando" ? "text-rose-500" : "text-emerald-500"}`}
                      >
                        {r.trend === "piorando" ? (
                          <TrendingUp size={12} />
                        ) : (
                          <TrendingDown size={12} />
                        )}
                        {r.trend}
                      </span>
                    )}
                  </p>
                  <div className="mt-1 h-1.5 bg-muted" aria-hidden="true">
                    <div
                      className="h-full"
                      style={{
                        width: `${Math.min(100, pct)}%`,
                        background: bad ? "var(--nv-red)" : pct >= 80 ? "#f59e0b" : "#10b981",
                      }}
                    />
                  </div>
                  <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
                    Média {pct}% do limite · acima em {r.daysOver} de {r.days} dias
                  </p>
                  {r.topSource && r.daysOver > 0 && (
                    <p className="text-[11px] text-muted-foreground">Maior fonte: {r.topSource}</p>
                  )}
                </li>
              );
            })}
          </ul>
          {tip && (
            <p className="mt-2 border-l-2 border-amber-500 bg-amber-500/10 px-2.5 py-1.5 text-xs">
              {tip}
            </p>
          )}
          {rows.list.some((r) => r.daysOver > 0) && (
            <details className="mt-1.5 text-xs">
              <summary
                style={{ cursor: "pointer" }}
                className="font-semibold text-muted-foreground"
              >
                Por que isso importa
              </summary>
              <ul className="mt-1 grid gap-1 text-muted-foreground">
                {rows.list
                  .filter((r) => r.daysOver > 0)
                  .map((r) => (
                    <li key={r.key}>
                      <b>{r.label}:</b> {riskDanger[r.key]}
                    </li>
                  ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}
