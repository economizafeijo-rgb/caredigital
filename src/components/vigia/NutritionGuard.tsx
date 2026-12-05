import { useMemo } from "react";
import { AlertTriangle, Candy, Droplet, ShieldCheck, Waves } from "lucide-react";
import {
  evaluateRisks,
  hazardsFor,
  levelColor,
  levelInk,
  levelRank,
  levelText,
  type RiskInfo,
  type RiskLevel,
} from "@/lib/nutrition-risk";
import { NutrientArt, NUTRIENT_COLOR, NUTRIENT_INK } from "./NutrientArt";
import type { DailyNutrition } from "./DailyNutritionPanel";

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
          <strong className="text-sm font-bold">Ingestão e limites de hoje</strong>
        </span>
        <span
          className={`px-2 py-0.5 text-[11px] font-bold ${worst === "near" || worst === "ok" ? "text-slate-950" : "text-white"}`}
          style={{ background: levelColor[worst] }}
        >
          {levelText[worst]}
        </span>
      </header>
      <div className="grid grid-cols-2 gap-1.5 md:grid-cols-3 xl:grid-cols-5">
        {risks.map((r) => {
          const Icon = ICONS[r.key];
          const col = levelColor[r.level];
          const nc = NUTRIENT_COLOR[ART[r.key]];
          const fill = Math.min(1.3, r.pct) / 1.3;
          return (
            <article
              key={r.key}
              title={advice(r)}
              className={`min-w-0 border border-border bg-background/40 px-2.5 py-2 ${r.level === "severe" ? "nv-due" : ""}`}
              style={{ borderLeft: `3px solid ${nc}`, ["--due" as string]: col }}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex min-w-0 items-center gap-1.5 font-semibold">
                  <Icon size={13} style={{ color: NUTRIENT_INK[ART[r.key]] }} />
                  <span className="truncate">{r.label}</span>
                </span>
                <span className="shrink-0 tabular-nums">
                  <b>{Math.round(r.value).toLocaleString("pt-BR")}</b>
                  <span className="text-muted-foreground">
                    /{Math.round(r.limit).toLocaleString("pt-BR")} {r.unit}
                  </span>
                </span>
              </div>
              <div
                className="relative mt-1.5 h-1.5 bg-black/10 dark:bg-white/10"
                role="meter"
                aria-label={`${r.label}: ${Math.round(r.pct * 100)}% do limite`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(r.pct * 100)}
              >
                <i
                  className="absolute inset-y-0 left-0 transition-[width] duration-700"
                  style={{ width: `${fill * 100}%`, background: col }}
                />
              </div>
              {reading(r, data.total.kcal) && (
                <p className="mt-1 text-[10.5px] tabular-nums text-muted-foreground">
                  {reading(r, data.total.kcal)}
                </p>
              )}
              <p className="mt-1 flex items-center justify-between text-[10.5px]">
                <b style={{ color: levelInk[r.level] }}>{levelText[r.level]}</b>
                <span className="tabular-nums text-muted-foreground">
                  {Math.round(r.pct * 100)}% do limite
                </span>
              </p>
            </article>
          );
        })}
      </div>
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
