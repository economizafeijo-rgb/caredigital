import { EvoChart, EvoLegend } from "./EvoChart";
import { useMemo, useRef, useState } from "react";
import { Play } from "lucide-react";
import { useCountUp } from "@/lib/use-count-up";
import { WORKOUT_TYPES } from "./LiveWorkoutScreen";
import { TrailView, type Odometer } from "./TrailView";
import { NextUpClock } from "./NextUpClock";

type Item = {
  happened_at: string;
  details: { duration_minutes?: number; distance_km?: number | null } | null;
};
const tz = "America/Rio_Branco";
const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d);
const WEEK_GOAL = 150; // recomendação da OMS: 150 min de atividade moderada por semana

/**
 * Abertura da Atividade: o caminho em movimento, a semana dia a dia e o início do treino com GPS.
 * Trocar a modalidade troca o cenário; tocar num dia mostra o que foi feito nele.
 */
export function ActivityHero({
  items,
  name,
  type,
  onType,
  onStartGps,
  training = false,
}: {
  items: Item[];
  name: string;
  type: string;
  onType: (type: "caminhada" | "corrida" | "ciclismo") => void;
  onStartGps: () => void;
  /** Com a tela de treino aberta, o cenário daqui descansa. */
  training?: boolean;
}) {
  const still = useRef<Odometer>({ meters: 0, speed: 0 });
  const [picked, setPicked] = useState<string | null>(null);
  const days = useMemo(() => {
    const map = new Map<string, { min: number; km: number; n: number }>();
    for (const it of items) {
      const k = dayKey(new Date(it.happened_at));
      const cur = map.get(k) ?? { min: 0, km: 0, n: 0 };
      cur.min += Number(it.details?.duration_minutes) || 0;
      cur.km += Number(it.details?.distance_km) || 0;
      cur.n += 1;
      map.set(k, cur);
    }
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date(Date.now() - (13 - i) * 86_400_000);
      const k = dayKey(d);
      return {
        key: k,
        label: new Intl.DateTimeFormat("pt-BR", { timeZone: tz, weekday: "short" })
          .format(d)
          .replace(".", ""),
        date: new Intl.DateTimeFormat("pt-BR", {
          timeZone: tz,
          day: "2-digit",
          month: "2-digit",
        }).format(d),
        ...(map.get(k) ?? { min: 0, km: 0, n: 0 }),
      };
    });
  }, [items]);
  const week = days.slice(7);
  const pMin = days.slice(0, 7).reduce((a, d) => a + d.min, 0);
  const wMin = week.reduce((a, d) => a + d.min, 0);
  const wKm = week.reduce((a, d) => a + d.km, 0);
  const shown = useCountUp(wMin);
  const day = week.find((d) => d.key === picked) ?? null;
  const max = Math.max(45, ...week.map((d) => d.min));
  // Sem atividade hoje: lembrete às 17h30 (fim de tarde, mais fresco no Acre).
  const todayMin = days[days.length - 1].min;
  const moveAt = Date.parse(dayKey(new Date()) + "T17:30:00-05:00");
  const moveTarget = todayMin > 0 || Date.now() > moveAt + 3 * 3_600_000 ? null : moveAt;
  const sport = WORKOUT_TYPES.find((t) => t.value === type) ?? WORKOUT_TYPES[0];
  const km = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  return (
    <header className="nv-ac nv-dark">
      <TrailView
        type={sport.value}
        odometer={still}
        live={false}
        drift={0.8}
        marks={false}
        sleeping={training}
        focus={[0.72, 0.5]}
      />
      <div className="nv-ac-main">
        <p className="nv-ac-hi">
          {name ? `${name.split(" ")[0]}, ` : ""}
          {wMin >= WEEK_GOAL
            ? "sua meta da semana está cumprida"
            : `faltam ${WEEK_GOAL - wMin} min para a meta da semana`}
        </p>
        <p className="nv-ac-num">
          {Math.round(shown)} <small>min</small>
          <span>
            de {WEEK_GOAL} · {km(wKm)} km em 7 dias
          </span>
        </p>
        <div className="nv-ac-week" role="group" aria-label="Minutos por dia nos últimos 7 dias">
          {week.map((d) => (
            <button
              key={d.key}
              type="button"
              aria-current={picked === d.key ? "true" : undefined}
              aria-label={`${d.label}, ${d.date}: ${d.min} min`}
              onClick={() => setPicked(picked === d.key ? null : d.key)}
            >
              <b>{d.min || ""}</b>
              <i>
                <span style={{ transform: `scaleY(${d.min / max})` }} />
              </i>
              <small>{d.label}</small>
            </button>
          ))}
        </div>
        <p className="nv-ac-day" aria-live="polite">
          {day
            ? day.n
              ? `${day.date}: ${day.n} ${day.n === 1 ? "atividade" : "atividades"}, ${day.min} min${day.km ? ` e ${km(day.km)} km` : ""}.`
              : `${day.date}: nenhuma atividade registrada.`
            : pMin
              ? `Na semana anterior foram ${pMin} min. Toque num dia para ver.`
              : "Toque num dia para ver o que foi feito."}
        </p>
      </div>
      <div className="nv-ac-go">
        <div role="radiogroup" aria-label="Modalidade do treino com GPS" className="nv-ac-types">
          {WORKOUT_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={sport.value === t.value}
              onClick={() => onType(t.value)}
            >
              <t.icon size={17} aria-hidden="true" /> {t.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={onStartGps} className="nv-ac-start">
          <Play size={20} fill="currentColor" aria-hidden="true" /> Iniciar com GPS
        </button>
        <NextUpClock
          compact
          alertKey="atividade"
          title="Hora de se mexer"
          color="#a3e635"
          target={moveTarget}
          from={Date.parse(dayKey(new Date()) + "T06:00:00-05:00")}
          detail="30 min de caminhada"
          emptyText={todayMin > 0 ? `Feito hoje: ${todayMin} min` : "Amanhã tem mais"}
          actionLabel="Iniciar com GPS"
          onAction={onStartGps}
        />
      </div>
    </header>
  );
}

/** Linha dos últimos 14 dias com minutos por dia e o ritmo necessário para a meta semanal. */
export function ActivityDaysChart({ items }: { items: Item[] }) {
  const days = useMemo(() => {
    const map = new Map<string, { min: number; km: number; n: number }>();
    for (const it of items) {
      const k = dayKey(new Date(it.happened_at));
      const cur = map.get(k) ?? { min: 0, km: 0, n: 0 };
      cur.min += Number(it.details?.duration_minutes) || 0;
      cur.km += Number(it.details?.distance_km) || 0;
      cur.n++;
      map.set(k, cur);
    }
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date(Date.now() - (13 - i) * 86_400_000);
      return {
        x: i,
        date: new Intl.DateTimeFormat("pt-BR", {
          timeZone: tz,
          day: "2-digit",
          month: "2-digit",
        }).format(d),
        wd: new Intl.DateTimeFormat("pt-BR", { timeZone: tz, weekday: "short" })
          .format(d)
          .replace(".", ""),
        ...(map.get(dayKey(d)) ?? { min: 0, km: 0, n: 0 }),
      };
    });
  }, [items]);
  const daily = Math.round(WEEK_GOAL / 7);
  const week = days.slice(7).reduce((a, d) => a + d.min, 0);
  return (
    <figure className="min-w-0 shrink-0 rounded-2xl border border-border bg-card p-3 sm:p-4">
      <figcaption className="mb-1 flex flex-wrap items-start justify-between gap-2">
        <span>
          <strong className="block text-sm font-bold">Últimos 14 dias</strong>
          <span className="text-xs text-muted-foreground">
            {week} min nos últimos 7 dias · meta {WEEK_GOAL} min/semana
          </span>
        </span>
        <EvoLegend
          items={[
            { label: "Minutos por dia", color: "#0d9488", bar: true },
            { label: "Média de 3 dias", color: "#f59e0b" },
            { label: `Meta (${daily} min/dia)`, color: "#84cc16", dashed: true },
          ]}
        />
      </figcaption>
      <EvoChart
        height={200}
        persistTip
        ariaLabel={`Minutos de atividade nos últimos 14 dias; ${week} nos últimos 7`}
        xMin={-0.6}
        xMax={13.6}
        xTicks={days.filter((_, i) => (13 - i) % 2 === 0).map((d) => ({ x: d.x, label: d.date }))}
        formatX={(x) => `${days[Math.round(x)]?.wd ?? ""}, ${days[Math.round(x)]?.date ?? ""}`}
        formatY={(v) => `${Math.round(v)}`}
        yFloor={daily * 1.5}
        bars={days.map((d) => ({
          x: d.x,
          w: 1,
          parts: [{ y: d.min, color: d.x >= 7 ? "#0d9488" : "#5eead4", label: "Minutos" }],
        }))}
        series={[
          {
            id: "avg",
            label: "Média de 3 dias",
            color: "#f59e0b",
            dots: true,
            live: true,
            points: days.map((d, i) => ({
              x: d.x,
              y: Math.round(
                days.slice(Math.max(0, i - 2), i + 1).reduce((a, q) => a + q.min, 0) /
                  Math.min(3, i + 1),
              ),
            })),
          },
          {
            id: "goal",
            label: "Ritmo da meta",
            color: "#84cc16",
            points: [
              { x: -0.6, y: daily },
              { x: 13.6, y: daily },
            ],
            dashed: true,
            linear: true,
          },
        ]}
        tip={(x) => {
          const d = days[Math.round(x)];
          return d ? (
            <p className="mt-1.5 border-t border-border pt-1.5 text-muted-foreground">
              {d.n} {d.n === 1 ? "sessão" : "sessões"}
              {d.km > 0
                ? ` · ${d.km.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`
                : ""}
            </p>
          ) : null;
        }}
      />
    </figure>
  );
}
