import { useId, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { CountText } from "./CountText";

const KCAL_PER_KG = 7700;
const num = (n: number, d = 0) => n.toLocaleString("pt-BR", { maximumFractionDigits: d });

/**
 * Planejador de ganho: a pessoa diz quanto quer ganhar e em quanto tempo, e o sistema calcula o
 * ritmo semanal, o excedente diário e o que comer por refeição.
 * Base: diretrizes citam excedente de 300 a 500 kcal por dia (cerca de 0,45 kg por semana) com
 * treino de força; 1 kg de tecido corporal equivale a cerca de 7.700 kcal.
 */
export function GainPlanner({
  weightKg,
  maintenanceKcal,
  proteinKg,
  fatPct,
  mode,
}: {
  weightKg: number;
  maintenanceKcal: number;
  proteinKg: [number, number];
  fatPct: number;
  mode: "massa" | "peso";
}) {
  const uid = useId().replace(/:/g, "");
  const [gain, setGain] = useState(3);
  const [weeks, setWeeks] = useState(12);
  const [hover, setHover] = useState<number | null>(null);
  const surplus = (gain * KCAL_PER_KG) / (weeks * 7);
  const minWeeks = Math.ceil((gain * KCAL_PER_KG) / (500 * 7));
  const status = surplus > 500 ? "alto" : surplus < 250 ? "lento" : "ok";
  const hasW = weightKg > 0;
  const protein = hasW ? (weightKg * (proteinKg[0] + proteinKg[1])) / 2 : 0;
  const target = maintenanceKcal > 0 ? maintenanceKcal + surplus : 0;
  const fat = target ? (target * fatPct) / 100 / 9 : 0;
  const carbs = target ? Math.max(0, (target - protein * 4 - fat * 9) / 4) : 0;
  const start = hasW ? weightKg : 0;

  const W = 480,
    H = 190,
    L = 40,
    R = 14,
    T = 26,
    B = 24;
  const x = (w: number) => L + (w / weeks) * (W - L - R);
  // A escala fica parada (15 kg) para a inclinação mostrar de verdade o ritmo escolhido.
  const y = (g: number) => H - B - (g / 15) * (H - T - B);
  const at = hover ?? weeks;
  const atGain = (gain * at) / weeks;
  const verdict = {
    ok: "Ritmo dentro do que as diretrizes citam: cerca de 300 a 500 kcal a mais por dia.",
    lento: "Ritmo conservador: tende a acumular menos gordura, mas leva mais tempo.",
    alto: `Ritmo acima do recomendado: boa parte pode virar gordura. Para ganhar ${num(gain, 1)} kg, planeje pelo menos ${minWeeks} semanas.`,
  }[status];
  const Icon = status === "alto" ? AlertTriangle : CheckCircle2;
  const rows = [
    target > 0 && ["Calorias por dia", `${num(target)} kcal`],
    hasW && ["Proteína por dia", `${num(protein)} g`],
    hasW && ["Proteína por refeição", `${num(weightKg * 0.25)} g`],
    target > 0 && hasW && ["Carboidrato por dia", `${num(carbs)} g`],
    target > 0 && hasW && ["Gordura por dia", `${num(fat)} g`],
  ].filter((r): r is [string, string] => Array.isArray(r));
  const slider = (
    label: string,
    text: string,
    value: number,
    min: number,
    max: number,
    step: number,
    set: (v: number) => void,
  ) => (
    <label className="block text-[13px] font-semibold">
      <span className="flex items-baseline justify-between">
        {label} <b className="text-lg tabular-nums">{text}</b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={text}
        onChange={(e) => set(Number(e.target.value))}
        className="nv-range mt-2 w-full !h-1.5"
        style={{ ["--nv-pct" as string]: `${((value - min) / (max - min)) * 100}%` }}
      />
    </label>
  );

  return (
    <section
      aria-label="Planejador de ganho"
      className="grid min-w-0 gap-5 rounded-2xl border border-border bg-card p-4 lg:grid-cols-[17rem_minmax(0,1fr)_15rem]"
    >
      <div className="grid min-w-0 content-start gap-5">
        <h3 className="text-lg font-bold leading-tight">
          Quanto você quer ganhar de {mode === "massa" ? "massa muscular" : "peso"}?
        </h3>
        {slider("Ganho", `${num(gain, 1)} kg`, gain, 0.5, 15, 0.5, setGain)}
        {slider("Prazo", `${weeks} semanas`, weeks, 4, 52, 1, setWeeks)}
        <p
          className={`flex gap-2 rounded-xl p-3 text-[13px] ${status === "alto" ? "bg-amber-500/10" : "bg-primary/10"}`}
        >
          <Icon
            size={16}
            className={`mt-0.5 shrink-0 ${status === "alto" ? "text-amber-500" : "text-primary"}`}
          />
          {verdict}
        </p>
      </div>
      <figure className="min-w-0">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Projeção: ${num(gain, 1)} kg em ${weeks} semanas`}
          className="w-full touch-pan-y"
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const w = (((e.clientX - box.left) / box.width) * W - L) / (W - L - R);
            setHover(Math.round(Math.min(1, Math.max(0, w)) * weeks));
          }}
          onPointerLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id={uid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--primary)" stopOpacity=".35" />
              <stop offset="1" stopColor="var(--primary)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 5, 10, 15].map((g) => (
            <g key={g}>
              <line x1={L} x2={W - R} y1={y(g)} y2={y(g)} className="stroke-foreground/10" />
              <text
                x={L - 8}
                y={y(g) + 4}
                textAnchor="end"
                className="fill-muted-foreground text-[11px]"
              >
                {hasW ? num(start + g) : `+${g}`}
              </text>
            </g>
          ))}
          <path d={`M${x(0)},${y(0)} L${x(weeks)},${y(gain)} V${y(0)}Z`} fill={`url(#${uid})`} />
          <line
            x1={x(0)}
            y1={y(0)}
            x2={x(weeks)}
            y2={y(gain)}
            stroke="var(--primary)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <line
            x1={x(at)}
            x2={x(at)}
            y1={y(atGain)}
            y2={y(0)}
            className="stroke-foreground/40"
            strokeDasharray="3 3"
          />
          <circle
            cx={x(at)}
            cy={y(atGain)}
            r="6"
            fill="var(--primary)"
            className="stroke-card"
            strokeWidth="2.5"
          />
          <text
            x={Math.min(W - R - 4, Math.max(L + 40, x(at)))}
            y={y(atGain) - 14}
            textAnchor={x(at) > W - 80 ? "end" : "middle"}
            className="fill-foreground text-[13px] font-bold"
          >
            {hasW ? `${num(start + atGain, 1)} kg` : `+${num(atGain, 1)} kg`}
          </text>
          {[0, 0.5, 1].map((f) => (
            <text
              key={f}
              x={x(weeks * f)}
              y={H - 6}
              textAnchor={f === 0 ? "start" : f === 1 ? "end" : "middle"}
              className="fill-muted-foreground text-[11px]"
            >
              {f === 0 ? "hoje" : `semana ${Math.round(weeks * f)}`}
            </text>
          ))}
        </svg>
        <figcaption className="text-[13px] text-muted-foreground">
          Ritmo médio de {num(gain / weeks, 2)} kg por semana.
          {hasW ? "" : " Informe seu peso acima para ver a projeção em kg."}
        </figcaption>
      </figure>
      <div className="min-w-0">
        <p className="font-display text-3xl font-extrabold tabular-nums">
          <CountText>{`+${num(surplus)} kcal`}</CountText>
        </p>
        <p className="text-[13px] text-muted-foreground">a mais por dia, além da manutenção</p>
        <dl className="mt-3 divide-y divide-border/70 text-[13px]">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 py-2">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="font-bold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="text-[13px] text-muted-foreground lg:col-span-3">
        {mode === "massa" &&
          "Para o ganho ser de músculo, o excedente precisa vir com treino de força regular. "}
        O campo de calorias deve ser o que mantém seu peso hoje. Cálculo aproximado (1 kg vale cerca
        de 7.700 kcal): reavalie a cada 2 a 4 semanas.
      </p>
    </section>
  );
}
