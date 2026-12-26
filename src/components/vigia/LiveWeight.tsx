import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { Droplets, Flame, ListChecks, Scale, Wheat, Wine } from "lucide-react";
import { acreTimeLabel } from "@/lib/acre-time";
import type { BodyLive, LivePoint, Parts } from "@/lib/body-live";
import { openArea } from "@/lib/care-now";
import { smoothPath } from "@/lib/chart";
import { useCountUp } from "@/lib/use-count-up";
import { short, weekday } from "./area-metrics";
import { DayIntakeDialog } from "./IntakeViews";
import { PulseHero } from "./PulseHero";
import { RealObject } from "./objects/RealObject";
import { deltaText, kgText, type BodyLiveData } from "./useBodyLive";

const LINE = "#14b8a6";
const UP = "#f59e0b";
const DOWN = "#38bdf8";
const nf = (v: number) => Math.round(v).toLocaleString("pt-BR");
const signed = (kg: number) =>
  `${kg >= 0 ? "+" : "−"}${kgText(Math.abs(kg), Math.abs(kg) < 0.095 ? 2 : 1)} kg`;

const CAUSES: { key: keyof Parts; label: string; icon: typeof Flame; why: string }[] = [
  {
    key: "energy",
    label: "Calorias",
    icon: Flame,
    why: "O que você comeu menos o que o corpo gastou. É a parte que vira ou deixa de ser gordura.",
  },
  {
    key: "salt",
    label: "Sal",
    icon: Droplets,
    why: "Água presa por causa de mais sal que o seu costume. Sai sozinha em 1 a 3 dias.",
  },
  {
    key: "carbs",
    label: "Carboidrato",
    icon: Wheat,
    why: "Reserva de energia guardada com água. Varia rápido e não é gordura.",
  },
  {
    key: "alcohol",
    label: "Álcool",
    icon: Wine,
    why: "O álcool faz perder água: a balança baixa no dia e volta no dia seguinte.",
  },
];
const STAGE: Record<BodyLive["stage"], [string, string]> = {
  comecando: [
    "Começando",
    "Ainda uso a média de pessoas com o seu perfil. A cada peso que você registrar, comparo com o que eu esperava e me corrijo.",
  ],
  aprendendo: [
    "Aprendendo com você",
    "Já ajustei as contas com as suas pesagens. Mais alguns registros deixam a estimativa mais firme.",
  ],
  ajustado: [
    "Ajustado a você",
    "As contas já seguem o seu corpo, e não a média. Continuo me corrigindo a cada pesagem.",
  ],
};

const TABS = [
  ["grafico", "Gráfico vivo"],
  ["motivos", "O que mexeu"],
  ["aprende", "Como aprende"],
] as const;
type Tab = (typeof TABS)[number][0];
const VIEWS = [
  ["agora", "Ganho ou perda"],
  ["corpo", "Seu corpo"],
  ["balanca", "Na balança agora"],
] as const;
type View = (typeof VIEWS)[number][0];

/** Peso estimado agora, o gráfico vivo e o que o sistema já aprendeu. */
export function LiveWeight({
  body,
  onRegister,
}: {
  body: BodyLiveData | null;
  onRegister?: () => void;
}) {
  const [view, setView] = useState<View>("agora");
  const [day, setDay] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("grafico");
  const live = body?.live ?? null;
  const kg = live ? (view === "balanca" ? live.scaleKg : live.kg) : 0;
  const shown = useCountUp(kg);
  const register = onRegister ?? (() => openArea("peso"));

  if (!body) return <div className="nv-lw h-80 animate-pulse" aria-busy="true" />;
  if (!live)
    return (
      <section className="nv-lw nv-lw-empty" aria-label="Peso ao vivo">
        <Scale size={30} aria-hidden="true" />
        <h3>Falta um ponto de partida</h3>
        <p>
          Registre o seu peso de hoje. A partir dele, cada refeição, bebida, ida ao banheiro e
          atividade passa a mover a estimativa.
        </p>
        <button type="button" className="nv-lw-main" onClick={register}>
          Registrar meu peso
        </button>
      </section>
    );

  const old = live.anchorDays;
  const since =
    old === 0 ? "a pesagem de hoje" : old === 1 ? "a pesagem de ontem" : short(live.anchor.day);
  const say =
    live.trend === "estavel"
      ? `Praticamente igual desde ${since}`
      : `${live.trend === "subiu" ? "Subiu" : "Baixou"} cerca de ${kgText(Math.abs(live.delta))} kg desde ${since}`;
  const water = live.parts.salt + live.parts.carbs + live.parts.alcohol;
  return (
    <section className="nv-lw" aria-label="Peso ao vivo" data-fit-list="">
      <div className="nv-lw-seg" data-wide="" role="group" aria-label="O que mostrar">
        {VIEWS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)}>
            {label}
          </button>
        ))}
      </div>
      {view === "agora" ? (
        <PulseHero />
      ) : (
        <div className="nv-lw-now">
          <div className="nv-lw-scale" data-scene="peso">
            <RealObject
              kind="scale"
              level={0.6}
              color={LINE}
              text={kg.toFixed(1)}
              label={`Balança com o peso estimado de ${kgText(kg)} kg. Toque para ver em tela cheia.`}
            />
          </div>
          <div className="nv-lw-read">
            <p className="nv-lw-kg" aria-live="polite">
              <strong>{kgText(shown)}</strong> kg
            </p>
            {view === "corpo" ? (
              <p className="nv-lw-say" data-trend={live.trend}>
                {say}
              </p>
            ) : (
              <Inside live={live} />
            )}
            <p className="nv-lw-note">
              {view === "corpo"
                ? `Entre ${kgText(live.lo)} e ${kgText(live.hi)} kg · estimado às ${acreTimeLabel(body.at)}`
                : "Com o que você comeu e bebeu hoje ainda dentro do corpo"}
            </p>
            <button type="button" className="nv-lw-main" onClick={register}>
              Atualizar peso real
            </button>
          </div>
        </div>
      )}

      <div className="nv-lw-seg" data-wide="" role="group" aria-label="Detalhes do peso ao vivo">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>
      <div className="nv-lw-tab">
        {tab === "grafico" && (
          <Chart
            live={live}
            today={body.days[body.days.length - 1].day}
            at={body.at}
            onDay={setDay}
          />
        )}
        {tab === "motivos" && (
          <div className="nv-lw-why">
            <h4>O que mexeu desde {since}</h4>
            <ul>
              {CAUSES.filter((c) => Math.abs(live.parts[c.key]) >= 0.005 || c.key === "energy").map(
                (c) => (
                  <Cause key={c.key} cause={c} kg={live.parts[c.key]} parts={live.parts} />
                ),
              )}
            </ul>
            <p className="nv-lw-note">Toque em um item para entender o motivo.</p>
            {water > 0.25 && (
              <p className="nv-lw-tip">
                {kgText(water)} kg da estimativa é água passageira, não gordura.
              </p>
            )}
            {old >= 10 && (
              <p className="nv-lw-tip">
                Faz {old} dias que você não se pesa. Um novo registro deixa a estimativa mais certa.
              </p>
            )}
          </div>
        )}
        {tab === "aprende" && <Learning live={live} />}
      </div>
      {day && (
        <DayIntakeDialog days={body.days.slice(-60)} start={day} onClose={() => setDay(null)} />
      )}
    </section>
  );
}

function Inside({ live }: { live: BodyLive }) {
  const { food, drinks, urine, sweat, breath } = live.inside;
  const rows = [
    ["Comida", food],
    ["Bebidas", drinks],
    ["Urina", -urine],
    ["Suor e respiração", -(sweat + breath)],
  ] as const;
  return (
    <dl className="nv-lw-inside">
      {rows.map(([label, kg]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{signed(kg)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Barra que cresce para a direita quando sobe o peso e para a esquerda quando baixa. */
function Cause({ cause, kg, parts }: { cause: (typeof CAUSES)[number]; kg: number; parts: Parts }) {
  const [open, setOpen] = useState(false);
  const top = Math.max(0.2, ...Object.values(parts).map(Math.abs));
  const color = kg >= 0 ? UP : DOWN;
  const Icon = cause.icon;
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon size={16} aria-hidden="true" />
        <span>{cause.label}</span>
        <i aria-hidden="true">
          <b
            style={{
              background: color,
              width: `${(Math.abs(kg) / top) * 50}%`,
              [kg >= 0 ? "left" : "right"]: "50%",
            }}
          />
        </i>
        <strong>{signed(kg)}</strong>
      </button>
      {open && <p>{cause.why}</p>}
    </li>
  );
}

function Learning({ live }: { live: BodyLive }) {
  const [title, text] = STAGE[live.stage];
  const last = live.checks.slice(-8);
  const worst = Math.max(0.3, ...last.map((c) => Math.abs(c.error)));
  const fix = live.learned.burnKcal;
  // Só fala do gasto da pessoa quando ela registrou o bastante para isso significar algo.
  const sure = live.checks.length >= 2 && live.loggedDays >= 7;
  const usual = live.usualKcal;
  return (
    <div className="nv-lw-learn">
      <h4>{title}</h4>
      <p>{text}</p>
      {last.length > 0 && (
        <>
          <ol className="nv-lw-checks" aria-label="Previsto e real em cada pesagem">
            {last.map((c) => (
              <li key={c.day}>
                <span aria-hidden="true">
                  <i style={{ height: `${Math.max(6, (Math.abs(c.error) / worst) * 100)}%` }} />
                </span>
                <b>{kgText(Math.abs(c.error))}</b>
                <small>{short(c.day)}</small>
                <span className="sr-only">
                  Previsto {kgText(c.expected)} kg, real {kgText(c.real)} kg
                </span>
              </li>
            ))}
          </ol>
          <p className="nv-lw-note">
            Quantos quilos a estimativa errou em cada pesagem. Quanto menor a barra, melhor.
          </p>
        </>
      )}
      <dl className="nv-lw-facts">
        <div>
          <dt>Seu gasto por dia</dt>
          <dd>{nf(live.burnPerDay)} kcal</dd>
          <small>
            {sure && Math.abs(fix) >= 40
              ? `${nf(Math.abs(fix))} kcal ${fix > 0 ? "acima" : "abaixo"} do que o perfil sugeria`
              : "calculado pelo seu perfil"}
          </small>
        </div>
        <div>
          <dt>Você costuma comer</dt>
          <dd>{usual === null ? "Sem dados" : `${nf(usual)} kcal`}</dd>
          <small>
            {usual === null
              ? "faltam dias completos"
              : `média de ${live.loggedDays} dias completos`}
          </small>
        </div>
        <div>
          <dt>Nesse ritmo</dt>
          <dd>{live.weekly === null ? "Sem dados" : deltaText(live.weekly)}</dd>
          <small>por semana, sem contar água</small>
        </div>
      </dl>
      <p className="nv-lw-note">
        É uma estimativa educativa, não um exame. Para comparar bem, pese-se de manhã, em jejum e
        com roupa leve. Inchaço forte ou perda rápida sem motivo pedem avaliação médica.
      </p>
    </div>
  );
}

const RANGES = [14, 30, 90] as const;
const H = 208;
const PAD = { l: 42, r: 18, t: 16, b: 26 };

/** Gráfico vivo: linha refeita com o que foi aprendido, pesagens reais, faixa de dúvida e o agora. */
function Chart({
  live,
  today,
  at,
  onDay,
}: {
  live: BodyLive;
  today: string;
  at: number;
  onDay: (day: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [range, setRange] = useState<(typeof RANGES)[number]>(30);
  const [past, setPast] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const id = useId();
  useEffect(() => {
    if (!box.current || typeof ResizeObserver === "undefined") return undefined;
    const o = new ResizeObserver(([e]) => setW(Math.max(260, e.contentRect.width)));
    o.observe(box.current);
    return () => o.disconnect();
  }, []);
  const g = useMemo(() => {
    const list = live.points.slice(-range);
    const part = (((at - 5 * 3_600_000) % 86_400_000) + 86_400_000) % 86_400_000;
    const span = Math.max(1, list.length - 1 + part / 86_400_000);
    const all = [
      ...list.flatMap((p) => [p.lo, p.hi]),
      live.lo,
      live.hi,
      ...(past ? list.flatMap((p) => (p.before === null ? [] : [p.before])) : []),
    ];
    let lo = Math.min(...all);
    let hi = Math.max(...all);
    const room = Math.max(0.3, (hi - lo) * 0.1);
    lo -= room;
    hi += room;
    const x = (i: number) => PAD.l + (i / span) * (w - PAD.l - PAD.r);
    const y = (kg: number) => PAD.t + ((hi - kg) / (hi - lo)) * (H - PAD.t - PAD.b);
    const now = { x: x(span), y: y(live.kg) };
    const from = list.findIndex((p) => p.day === live.anchor.day);
    const xy = list.map((p, i) => ({ x: x(i), y: y(p.kg) }));
    const step = [0.2, 0.5, 1, 2, 5, 10].find((s) => (hi - lo) / s <= 5) ?? 20;
    const ticks: number[] = [];
    for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t);
    const band = [
      ...list.map((p, i) => `${x(i)},${y(p.hi)}`),
      `${now.x},${y(live.hi)}`,
      `${now.x},${y(live.lo)}`,
      ...list.map((p, i) => `${x(i)},${y(p.lo)}`).reverse(),
    ].join(" ");
    // Uma linha antiga por intervalo: cada previsão partia da pesagem anterior.
    const older: string[] = [];
    let run: string[] = [];
    list.forEach((p, i) => {
      if (p.before !== null) run.push(`${x(i)},${y(p.before)}`);
      if (p.real !== null) {
        if (run.length > 1) older.push(run.join(" "));
        run = [`${x(i)},${y(p.real)}`];
      }
    });
    return {
      list,
      x,
      y,
      now,
      ticks,
      step,
      band,
      older,
      solid: from > 0 ? smoothPath(xy.slice(0, from + 1)) : "",
      dash: smoothPath([...xy.slice(Math.max(0, from)), now]),
      every: Math.max(1, Math.ceil(list.length / Math.max(3, Math.floor(w / 76)))),
    };
  }, [live, range, past, w, at]);

  const last = g.list.length - 1;
  const pick = (px: number) => {
    const i = Math.round(((px - PAD.l) / Math.max(1, g.x(last) - PAD.l)) * last);
    setSel(Math.max(0, Math.min(last, i)));
  };
  const s = sel === null ? null : (g.list[Math.min(sel, last)] ?? null);
  const effect = s ? live.effects.find((e) => e.day === s.day) : null;
  return (
    <div className="nv-lw-chart">
      <div className="nv-lw-bar">
        <h4>Peso dia a dia</h4>
        <div className="nv-lw-seg" role="group" aria-label="Período do gráfico">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={range === r}
              onClick={() => {
                setSel(null);
                setRange(r);
              }}
            >
              {r} dias
            </button>
          ))}
        </div>
      </div>
      <div
        ref={box}
        className="nv-lw-plot"
        role="slider"
        tabIndex={0}
        aria-label="Peso por dia. Use as setas para percorrer."
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={sel ?? last}
        aria-valuetext={s ? pointText(s) : `Agora: ${kgText(live.kg)} kg estimados`}
        onKeyDown={(e) => {
          const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
          if (!by) return;
          e.preventDefault();
          setSel((v) => Math.max(0, Math.min(last, (v ?? last + (by < 0 ? 1 : 0)) + by)));
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pick(e.clientX - e.currentTarget.getBoundingClientRect().left);
        }}
        onPointerMove={(e) =>
          (e.buttons || e.pointerType === "mouse") &&
          pick(e.clientX - e.currentTarget.getBoundingClientRect().left)
        }
      >
        <svg width={w} height={H} aria-hidden="true" style={{ "--lc": LINE } as CSSProperties}>
          <defs>
            <clipPath id={`${id}c`}>
              <rect className="nv-lw-wipe" x="0" y="0" width={w} height={H} />
            </clipPath>
          </defs>
          {g.ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.l} x2={w - PAD.r} y1={g.y(t)} y2={g.y(t)} className="nv-lw-grid" />
              <text x={PAD.l - 8} y={g.y(t) + 4} textAnchor="end">
                {kgText(t, g.step < 1 ? 1 : 0)}
              </text>
            </g>
          ))}
          {g.list.map((p, i) =>
            (last - i) % g.every === 0 && (i > 0 || last < 3) ? (
              <text key={p.day} x={g.x(i)} y={H - 6} textAnchor="middle">
                {p.day === today ? "hoje" : short(p.day)}
              </text>
            ) : null,
          )}
          <g key={range} clipPath={`url(#${id}c)`}>
            <polygon points={g.band} className="nv-lw-band" />
            {past &&
              g.older.map((pts) => <polyline key={pts} points={pts} className="nv-lw-older" />)}
            {g.solid && <path d={g.solid} className="nv-lw-line" />}
            <path d={g.dash} className="nv-lw-line" data-guess="" />
            {g.list.map(
              (p, i) =>
                p.real !== null && (
                  <circle key={p.day} cx={g.x(i)} cy={g.y(p.real)} r="4.5" className="nv-lw-real" />
                ),
            )}
          </g>
          {s && (
            <g>
              <line
                x1={g.x(sel as number)}
                x2={g.x(sel as number)}
                y1={PAD.t}
                y2={H - PAD.b}
                className="nv-lw-cross"
              />
              <circle cx={g.x(sel as number)} cy={g.y(s.kg)} r="6" className="nv-lw-pick" />
            </g>
          )}
          <g className="nv-lw-dot" style={{ transform: `translate(${g.now.x}px, ${g.now.y}px)` }}>
            <circle r="6" className="nv-lw-ping" />
            <circle r="6" />
          </g>
        </svg>
      </div>
      <div className="nv-lw-legend">
        <span data-k="real">Pesagem real</span>
        <span data-k="line">Estimativa refeita</span>
        <span data-k="guess">Desde a última pesagem</span>
        {live.checks.length > 0 && (
          <button type="button" aria-pressed={past} onClick={() => setPast(!past)}>
            Como eu previa antes
          </button>
        )}
      </div>
      <div className="nv-lw-day" aria-live="polite">
        {s && effect ? (
          <>
            <p>
              <b>
                {s.day === today ? "Hoje" : `${weekday(s.day)}, ${short(s.day)}`}: {pointText(s)}
              </b>
              <span>
                {effect.logged
                  ? `Comeu ${nf(effect.kcal)} kcal e gastou cerca de ${nf(effect.burn)} kcal. ${effectText(effect)}`
                  : "Poucos registros neste dia: usei a sua média para não tratar como jejum."}
              </span>
            </p>
            <button type="button" onClick={() => onDay(s.day)}>
              <ListChecks size={16} aria-hidden="true" /> Ver registros
            </button>
          </>
        ) : (
          <p>
            <span>Toque ou arraste sobre o gráfico para ver o que mexeu no peso em cada dia.</span>
          </p>
        )}
      </div>
    </div>
  );
}
const pointText = (p: LivePoint) =>
  p.real !== null
    ? `${kgText(p.real)} kg na balança${p.before === null ? "" : ` (eu previa ${kgText(p.before)})`}`
    : `${kgText(p.kg)} kg estimados`;
function effectText(e: Parts) {
  const [key, kg] = (Object.entries(e) as [keyof Parts, number][])
    .filter(([k]) => ["salt", "carbs", "alcohol"].includes(k))
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
  if (Math.abs(kg) < 0.08) return "Pouca mudança de água no corpo.";
  const name = CAUSES.find((c) => c.key === key)?.label.toLowerCase();
  return `${kg > 0 ? "Segurou" : "Soltou"} cerca de ${kgText(Math.abs(kg))} kg de água (${name}).`;
}
