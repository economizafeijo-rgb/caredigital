import { useMemo, useState } from "react";
import { Droplets, GlassWater, Info, Timer } from "lucide-react";
import { acreAddDays, acreDateKey, acreTimeLabel } from "@/lib/acre-time";
import {
  MEDICAL_NOTE,
  VOLUME_LABEL,
  type Insight,
  type UrinationLog,
  type pacingPlan,
} from "@/lib/urination";
import { byHour, gapText, hourAt, nextTrip, toTrips } from "@/lib/urine-diary";

const C = 120;
const polar = (h: number, r: number) => {
  const a = (h / 24) * 2 * Math.PI - Math.PI / 2;
  return [C + r * Math.cos(a), C + r * Math.sin(a)] as const;
};
const sector = (h0: number, h1: number, r0: number, r1: number) => {
  const [ax, ay] = polar(h0, r1);
  const [bx, by] = polar(h1, r1);
  const [cx, cy] = polar(h1, r0);
  const [dx, dy] = polar(h0, r0);
  const big = h1 - h0 > 12 ? 1 : 0;
  return `M${ax},${ay}A${r1},${r1} 0 ${big} 1 ${bx},${by}L${cx},${cy}A${r0},${r0} 0 ${big} 0 ${dx},${dy}Z`;
};
const DAYS = 14;

/** Relógio de 24 horas com o ritmo dos últimos 14 dias, a próxima ida provável e os copos do dia. */
export function UrineRhythm({
  logs,
  insight,
  plan,
  onNew,
}: {
  logs: UrinationLog[];
  insight: Insight;
  plan: ReturnType<typeof pacingPlan>;
  onNew: () => void;
}) {
  const today = acreDateKey();
  const now = Date.now();
  const trips = useMemo(() => {
    const from = acreAddDays(today, 1 - DAYS);
    return toTrips(logs).filter((t) => t.day >= from);
  }, [logs, today]);
  const hours = useMemo(() => byHour(trips), [trips]);
  const max = Math.max(1, ...hours.map((h) => h.n));
  const peak = hours.reduce((a, h) => (h.n > a.n ? h : a), hours[0]);
  const [picked, setPicked] = useState<number | null>(null);
  const [cup, setCup] = useState<number | null>(null);
  const sel = hours[picked ?? peak.hour];
  const dots = trips.filter((t) => t.day === today);
  const next = nextTrip(trips, now);
  const nowH = hourAt(now);
  const cups = plan
    ? Array.from(
        { length: Math.min(plan.cups, 12) },
        (_, i) => now + (i + 1) * plan.everyMin * 60_000,
      )
    : [];
  const cupAt = cup !== null ? cups[cup] : undefined;

  return (
    <section className="nv-rhythm" aria-label="Ritmo da micção">
      <div className="nv-rhythm-dial">
        <svg viewBox="-14 -6 268 252" role="group" aria-label="Horários das idas em 14 dias">
          <path d={sector(22, 30, 46, 108)} className="nv-rhythm-night" />
          <circle cx={C} cy={C} r={108} className="nv-rhythm-ring" />
          <circle cx={C} cy={C} r={77} className="nv-rhythm-ring" />
          {hours.map((h) => (
            <g
              key={h.hour}
              role="button"
              tabIndex={0}
              aria-pressed={sel.hour === h.hour}
              aria-label={`${h.hour}h: ${h.n} idas`}
              onClick={() => setPicked(h.hour)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                setPicked(h.hour);
              }}
              className="nv-rhythm-hour"
              data-on={sel.hour === h.hour}
            >
              <path d={sector(h.hour, h.hour + 1, 46, 108)} className="nv-rhythm-hit" />
              <path
                d={sector(h.hour + 0.07, h.hour + 0.93, 48, 49 + (h.n / max) * 58)}
                className="nv-rhythm-petal"
                data-empty={!h.n}
              />
            </g>
          ))}
          {dots.map((t) => {
            const [x, y] = polar(hourAt(t.t), 108);
            return <circle key={t.id} cx={x} cy={y} r={4.5} className="nv-rhythm-dot" />;
          })}
          <line
            x1={polar(nowH, 48)[0]}
            y1={polar(nowH, 48)[1]}
            x2={polar(nowH, 111)[0]}
            y2={polar(nowH, 111)[1]}
            className="nv-rhythm-now"
          />
          {[0, 6, 12, 18].map((h) => {
            const [x, y] = polar(h, 116);
            return (
              <text
                key={h}
                x={x}
                y={y + (h === 0 ? 1 : h === 12 ? 5 : 3)}
                textAnchor={h === 6 ? "start" : h === 18 ? "end" : "middle"}
              >
                {h}h
              </text>
            );
          })}
          <text x={C} y={C - 13} textAnchor="middle" className="nv-rhythm-cap">
            {sel.hour}h às {(sel.hour + 1) % 24}h
          </text>
          <text x={C} y={C + 9} textAnchor="middle" className="nv-rhythm-big">
            {sel.n} {sel.n === 1 ? "ida" : "idas"}
          </text>
          <text x={C} y={C + 23} textAnchor="middle" className="nv-rhythm-cap">
            {sel.avgMl ? `média ${sel.avgMl} ml` : sel.n ? "sem ml" : "nenhuma"}
          </text>
        </svg>
        <p>
          <span>
            <i data-k="petal" /> idas em {DAYS} dias
          </span>
          <span>
            <i data-k="dot" /> hoje
          </span>
          <span>
            <i data-k="night" /> noite
          </span>
          <span>
            <i data-k="now" /> agora
          </span>
        </p>
      </div>

      <div className="nv-rhythm-side">
        <article data-tone={insight.tone}>
          <h3>
            <Droplets size={15} aria-hidden="true" /> {insight.title}
          </h3>
          <p>{insight.text}</p>
        </article>

        <article>
          <h3>
            <Timer size={15} aria-hidden="true" /> Próxima ida provável
            {next && (
              <b>{next.late ? "a qualquer momento" : `perto das ${acreTimeLabel(next.at)}`}</b>
            )}
          </h3>
          {next ? (
            <>
              <div
                className="nv-rhythm-bar"
                role="progressbar"
                aria-label="Tempo até a próxima ida"
                aria-valuenow={Math.round(next.progress * 100)}
              >
                <i style={{ width: `${next.progress * 100}%` }} />
              </div>
              <p className="nv-rhythm-ends">
                <span>última às {acreTimeLabel(next.last)}</span>
                <span>costuma levar {gapText(next.typical)}</span>
              </p>
            </>
          ) : (
            <p>
              Aparece quando houver registros recentes e pelo menos 5 intervalos em {DAYS} dias.
            </p>
          )}
        </article>

        <article>
          <h3>
            <GlassWater size={15} aria-hidden="true" /> Água até o fim do dia
            {plan && <b>faltam {plan.remainingMl.toLocaleString("pt-BR")} ml</b>}
          </h3>
          {plan ? (
            <>
              <div className="nv-rhythm-cups" role="group" aria-label="Copos sugeridos">
                {cups.map((t, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={cup === i}
                    onClick={() => setCup(cup === i ? null : i)}
                    aria-label={`Copo ${i + 1}, às ${acreTimeLabel(t)}`}
                  >
                    <i aria-hidden="true" />
                    {acreTimeLabel(t)}
                  </button>
                ))}
              </div>
              <p>
                {cupAt
                  ? `Copo ${cup! + 1} de ${plan.cups}: ${plan.cupMl} ml às ${acreTimeLabel(cupAt)}.`
                  : `${plan.cups} copos de ${plan.cupMl} ml, um a cada ${plan.everyMin} min, até ${plan.stopAt}.`}
              </p>
            </>
          ) : (
            <p>
              Sem copos pendentes: a meta foi atingida, já é tarde ou ainda não há meta de água.
            </p>
          )}
        </article>

        <article className="nv-rhythm-today">
          <h3>
            Hoje<b>{dots.length === 1 ? "1 ida" : `${dots.length} idas`}</b>
          </h3>
          <ol>
            {dots.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  aria-pressed={sel.hour === Math.floor(hourAt(t.t))}
                  onClick={() => setPicked(Math.floor(hourAt(t.t)))}
                >
                  <b>{acreTimeLabel(t.t)}</b> {t.ml ? `${t.ml} ml` : VOLUME_LABEL[t.log.volume]}
                </button>
              </li>
            ))}
            <li>
              <button type="button" onClick={onNew} data-new="true">
                Registrar
              </button>
            </li>
          </ol>
        </article>

        <p className="nv-rhythm-note">
          <Info size={12} aria-hidden="true" /> {MEDICAL_NOTE}
        </p>
      </div>
    </section>
  );
}
